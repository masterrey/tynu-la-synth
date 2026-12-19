# Tynu LA Synth · MTynu64 II

**An open synthesizer in the spirit of the late-80s LA sound modules**, the machines behind a generation of PC adventure and RPG soundtracks. Version 2 runs **MTynu64 II**: timbres in the MT-32's own 246-byte format (four partials in pairs, structures 1-13, ring modulation, time-variant filters and amplifiers), played by an additive engine with the filter built into the harmonics. Short PCM attacks and loops come from the free [GeneralUser GS](https://schristiancollins.com/generaluser.php) bank. It uses **no Roland ROM, sample or factory timbre**.

| | Where | Engine |
|---|---|---|
| **Plugin** | [`plugin/`](plugin/) · VST3, CLAP and a Windows standalone ([DPF](https://github.com/DISTRHO/DPF)) | II |
| **C++** | [`core/`](core/) · headers only, C++17, no dependencies | II |
| **Web** | [`web/`](web/) · an AudioWorklet, the [live demo](https://masterrey.github.io/tynu-la-synth/) | II |
| **TypeScript** | [`v2/src/`](v2/src/) · the reference the C++ follows bit for bit | II |

**128 programs and a drum kit.** The bank ([`v2/src/bank/bank.ts`](v2/src/bank/bank.ts)) follows the MT-32's program layout: pianos, organs, synths, strings, guitars, basses, winds, brass, mallets, percussion and effects. MIDI channel 10 always plays the 47-piece kit (the whole General MIDI drum map, keys 35 to 81). Program changes are read as MT-32 numbers, or through a General MIDI map (our own choice of the nearest program).

**MT-32 music plays as written:** the program numbers, the 8 pan places, the rhythm setup and the reverb SysEx (Room, Hall, Plate, Tap delay) are followed. Custom tones that a game uploads by SysEx are not reproduced.

MTynu64 is the "LA" sound family of the [Tynu](https://tynuengine.com) game engine. It is released here so musicians and developers can use it anywhere.

**Listen:** [`demo/amber-road.wav`](demo/amber-road.wav). It is "Amber Road", an original 50-second piece rendered by `render-midi` from [`demo/amber-road.mid`](demo/amber-road.mid).

**Songs:** the [live demo](https://masterrey.github.io/tynu-la-synth/) plays 12 MIDI files, all in [`demo/songs/`](demo/songs/):
- **Originals** (free to use like the rest of the repository): Amber Road, Castle Gate (a fanfare written for an MT-32, with MT-32 program numbers and display SysEx), Lantern Town (a village waltz), Crystal Caves (a dungeon), Harbor Dawn (calypso), Neon Chase (action) and Rainy Library (a jazz ballad).
- **Public-domain classics, in original arrangements:** Bach's Prelude in C (BWV 846), Pachelbel's Canon in D, Beethoven's Ode to Joy, Grieg's In the Hall of the Mountain King and Greensleeves.

The demo also plays **your own MIDI files**: open one, drop it on the page, paste a link, or link to the page with `?midi=<url>` (add `&mode=mt32` or `&mode=gm` to force the program map; the page's "Programs" menu does the same). The file is read in the browser and never uploaded. A link only works if its site allows cross-origin requests.

They are made by [`tools/make-songs.mjs`](tools/make-songs.mjs), which has a small note notation (`"F#4:1.5 E4:.5"`) for writing more.

## Use it

### In a web page

```js
import { TynuSynth, MidiPlayer, parseMidi } from "./web/dist/mtynu64.js";
const synth = await TynuSynth.create();    // after a click: a 32 kHz AudioContext, the worklet and the sample pack
synth.programChange(0, 48);                // channel, MT-32 program number (or synth.setProgram for ours, always)
synth.noteOn(0, 60, 100);                  // channel, key, velocity 1-127; channel 10 (index 9) is the kit
setTimeout(() => synth.noteOff(0, 60), 1000);
```

`TynuSynth` runs MTynu64 II in an AudioWorklet ([`web/src/worklet.ts`](web/src/worklet.ts)), on the same `Synth` as the C++ core ([`v2/src/synth.ts`](v2/src/synth.ts)). It takes any MIDI message with `midi()`, SysEx included, and has `controlChange()`, `pitchBend()`, `panic()`, `volume`, `setReverb(mode, time, level)`, `retro` and `gmPrograms`. `TynuSynth.create(context, { worklet, pack })` takes your own context (any rate: the worklet resamples) and other places for `web/dist/worklet.js` and `v2/pack/mtynu64-pcm.bin`. The page loads about 40 KB of script (gzipped) and the 0.9 MB sample pack.

To play a MIDI file:

```js
const player = new MidiPlayer(synth);
const song = parseMidi(await (await fetch("demo/songs/greensleeves.mid")).arrayBuffer());
player.mode = "auto";                      // "gm", "mt32", or "auto": MT-32 numbering when the file sends MT-32 SysEx
await player.play(song);                   // player.play(song, 30) starts 30 s in; player.stop()
```

`parseMidi` reads format 0, 1 and 2 files with tempo changes and keeps their SysEx. The worklet plays every event at its sample, so the song keeps time even when the page is busy. `npm run build` makes `web/dist/` (TypeScript and esbuild).

### In C++

```cpp
#include "core/mtynu64.hpp"
mtynu64::installPcmPack(bytes, size);        // once: v2/pack/mtynu64-pcm.bin
mtynu64::Synth synth(48000);                 // output rate; the engine runs at 32 kHz inside
synth.programChange(0, 48);                  // channel, MT-32 program number
synth.noteOn(0, 60, 100);                    // channel, key, velocity
synth.render(left, right, frames);           // float buffers, adds nothing: it writes them
synth.noteOff(0, 60);
synth.midi(bytes, size);                     // or feed raw MIDI messages, SysEx included
```

`Synth` has 16 channels (10 is the kit) and 32 voices:
- volume, expression, pan (MT-32 sense: 127 is left), sustain, pitch bend and its range (RPN 0), all sound/notes off and reset all controllers;
- `gmPrograms` reads program changes through the General MIDI map;
- `setReverb(mode, time, level)` (also by SysEx) and `setRetro(true)`, an optional "machine" output stage (two lowpasses at 13.5 kHz and 11-bit steps).

It is not thread-safe: call it from your audio thread. `mtynu64::renderNote()` renders one note of a timbre, and `mtynu64::parseTimbre()` reads any 246-byte timbre.

[`tools/render-midi.cpp`](tools/render-midi.cpp) renders a Standard MIDI File to WAV, with the sample pack built in. It reads program changes as MT-32 numbers when the file sends MT-32 SysEx and through the General MIDI map otherwise; `--mt32` and `--gm` force one.

```
build\render-midi.exe song.mid song.wav [--rate 48000] [--gain 1] [--program N] [--mt32 | --gm] [--retro]
```

### As a VST3 / CLAP instrument

![The plugin window: the 128 programs by family, knobs, reverb mode, the retro switch, the MIDI program switch and a keyboard](docs/plugin.png)

**Download** the Windows build (VST3, CLAP and a standalone app, 64-bit) from [Releases](https://github.com/masterrey/tynu-la-synth/releases), or build it with Visual Studio 2022 or later and Node.js (Node only for the parity check):

```
git clone --recursive https://github.com/masterrey/tynu-la-synth
cd tynu-la-synth
scripts\build-windows.cmd
```

Copy `build\vst3\Tynu LA Synth.vst3` to `C:\Program Files\Common Files\VST3`, or `build\clap\Tynu LA Synth.clap` to `C:\Program Files\Common Files\CLAP`. The sample pack is built into the plugin.

**No DAW?** `Tynu LA Synth.exe` (in the zip, or `build\standalone\`) is the same synth and window as a program: it plays through Windows' default audio output and listens to MIDI keyboards. Click the on-screen keyboard to play.

**Version 2 is a new engine.** The plugin keeps its IDs, so hosts see it as an update, but projects saved with version 1.x will not sound the same: the programs and parameters changed.

**The window:**
- Click a program, or use the mouse wheel over the grid. The colours are the families; hovering a button previews its name.
- Drag a knob up or down (Shift for fine steps), use the wheel, or Ctrl+click it to reset.
- Click the keyboard to play; lower on a key is louder.
- It follows the screen's scale factor (tested at 100% and 140%).

**Parameters:** Program (for every channel but 10), Volume, Reverb mode, Reverb time, Reverb level, Retro output, Bend range, and MIDI programs (MT-32 or General MIDI). A song's reverb SysEx changes the reverb too.

The build script checks everything it builds:
- [`tests/dump-voices.cpp`](tests/dump-voices.cpp) and [`tests/check-voices.ts`](tests/check-voices.ts) render the same notes in C++ and TypeScript and compare them (see below).
- `tests/vst3-factory.cpp` loads the VST3 and lists its class.
- `tests/clap-host.cpp` is a minimal CLAP host that plays several programs, then the demo song, and fails on silence, clipping or bad values.
- `tests/clap-gui.cpp` opens the window the way a host does, clicks a program, drags a knob and flips the switches, and fails if the parameters do not follow. It also saves a screenshot.

The window uses DPF's DGL with NanoVG on OpenGL. The Windows SDK has no `GL/glext.h`, so [`plugin/gl/GL/glext.h`](plugin/gl/GL/glext.h) declares the few OpenGL 2-3 names DGL needs.

DPF also builds LV2 and supports macOS and Linux. So far only the Windows build is set up and tested; a CMake build for the other systems is a welcome contribution.

## C++ and TypeScript play the same

The C++ engine is a line-by-line port of [`v2/src`](v2/src): the same order of operations, the same rounding and the same seeded random numbers. `tests/check-voices.ts` compares 693 renders (every program at three keys and three velocities, every kit key, a bent note, the four reverb modes and the output stage, 17 minutes of audio). The largest difference is under 1e-8.

## Timbre format

A timbre is the MT-32's 246-byte layout: a common block (name, structures of the two partial pairs, mute bits) and four partials, each with its wave generator (square, saw or a PCM wave), pitch envelope, filter (TVF), amplifier (TVA) and LFO. The bank is written in TypeScript in [`v2/src/bank/`](v2/src/bank/). To change it:
1. Edit the bank and run its tests (`node --experimental-strip-types --test v2/tests/*.test.ts`).
2. `node --experimental-strip-types v2/tools/bank/export-bank.ts` writes `v2/src/bank-data.ts`.
3. `node --experimental-strip-types v2/tools/export-cpp.ts` writes [`core/mtynu64-data.hpp`](core/mtynu64-data.hpp).

## License and credit

[Apache License 2.0](LICENSE). Use it in free or commercial products, modify it and redistribute it.

**Credit is required for software.** If you distribute this code or software built from it (a plugin, an app, a game, an emulator), section 4(d) of the license asks you to carry the attribution in [`NOTICE`](NOTICE): **"Powered by Tynu"**. Put it in your credits, about screen, documentation or wherever third-party notices appear.

**Samples.** The PCM waves are from [GeneralUser GS](https://schristiancollins.com/generaluser.php) by S. Christian Collins, under its own license ([`v2/pack/GeneralUser-GS-LICENSE.txt`](v2/pack/GeneralUser-GS-LICENSE.txt)), which allows use in software and music, free or commercial.

**Music is yours.** Sounds and songs you make with the synthesizer need no credit. It is always welcome, though.

## Not affiliated

This project is not affiliated with or endorsed by Roland Corporation. "MT-32" and "LA synthesis" are mentioned only to describe the style. MTynu64 contains no Roland ROM, firmware, samples or factory timbres. Its timbres were designed by ear and tuned with measurements, and no emulator output was ever sampled or shipped.

## Thanks

- [DPF](https://github.com/DISTRHO/DPF) by Filipe Coelho (ISC) for the plugin formats.
- S. Christian Collins for GeneralUser GS.
- The [Tynu](https://tynuengine.com) game engine, where MTynu64 was born.
