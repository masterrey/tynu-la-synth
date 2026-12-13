# Tynu LA Synth · MTynu64

**An open synthesizer in the spirit of the late-80s LA sound modules**, the machines behind a generation of PC adventure and RPG soundtracks. It has partials in pairs, time-variant filters, ring modulation and short generated attacks (hammers, breaths, plucks, mallets). It uses **no ROM and no recorded samples**: every sound is computed live.

The same engine runs in three places, and they sound the same:

| | Where | Use it for |
|---|---|---|
| **Web** | [`web/`](web/) · TypeScript + Web Audio | games and music in the browser, the [live demo](https://masterrey.github.io/tynu-la-synth/) |
| **C++** | [`core/`](core/) · one header, C++17, no dependencies | your own synth, tracker, game engine or emulator front-end |
| **Plugin** | [`plugin/`](plugin/) · VST3 and CLAP ([DPF](https://github.com/DISTRHO/DPF)) | any DAW: Reaper, Bitwig, FL Studio, Ableton Live, Cubase… |

It ships with **27 timbres and a 15-piece drum kit**, in [`data/patches.json`](data/patches.json):
- **Leads:** brass, guitar, trumpet, sax, flute, calliope and square lead.
- **Pads:** strings, fantasia, choir, warm pad and glass.
- **Basses:** synth bass, slap and fretless.
- **Keys and mallets:** bell, piano, harp, organ, harpsichord, clavinet, vibraphone, kalimba, steel drum, timpani and pizzicato.
- **Effects:** orchestra hit.

MTynu64 is the "LA" sound family of the [Tynu](https://tynuengine.com) game engine. It is released here so musicians and developers can use it anywhere.

**Listen:** [`demo/amber-road.wav`](demo/amber-road.wav). It is "Amber Road", an original 50-second piece rendered by the C++ core from [`demo/amber-road.mid`](demo/amber-road.mid).

**Songs:** the [live demo](https://masterrey.github.io/tynu-la-synth/) plays 11 General MIDI files, all in [`demo/songs/`](demo/songs/):
- **Originals** (free to use like the rest of the repository): Amber Road, Lantern Town (a village waltz), Crystal Caves (a dungeon), Harbor Dawn (calypso), Neon Chase (action) and Rainy Library (a jazz ballad).
- **Public-domain classics, in original arrangements:** Bach's Prelude in C (BWV 846), Pachelbel's Canon in D, Beethoven's Ode to Joy, Grieg's In the Hall of the Mountain King and Greensleeves.

The demo also plays **your own MIDI files**: open one, drop it on the page, paste a link, or link to the page with `?midi=<url>`. The file is read in the browser and never uploaded. A link only works if its site allows cross-origin requests.

They are made by [`tools/make-songs.mjs`](tools/make-songs.mjs), which has a small note notation (`"F#4:1.5 E4:.5"`) for writing more.

## Use it

### In a web page

```js
import { LaSynth } from "./web/dist/synth.js";
const bank = await (await fetch("data/patches.json")).json();
const synth = new LaSynth(bank);           // its own AudioContext, or pass one
synth.select("mt-strings");                // a timbre id, or "drums-mt"
synth.noteOn(60, 0.8);                     // velocity 0-1
setTimeout(() => synth.noteOff(60), 1000);
```

`LaSynth` also has `sustain()`, `bend()` (semitones), `reverbSend`, `reverbSeconds` and `panic()`.

To play a MIDI file:

```js
import { MidiPlayer, parseMidi } from "./web/dist/midi.js";
const player = new MidiPlayer(bank, new AudioContext());
const song = parseMidi(await (await fetch("demo/songs/greensleeves.mid")).arrayBuffer());
await player.play(song);                   // player.play(song, 30) starts 30 s in; player.stop()
```

`parseMidi` reads format 0, 1 and 2 files with tempo changes. `MidiPlayer` gives each channel its own `LaSynth`, maps General MIDI programs with `gmTimbre()`, and plays channel 10 on the kit. It also handles volume, expression, pan, sustain, pitch bend and its range (RPN 0), and all-notes-off. The patch format and its validator are in [`web/src/la.ts`](web/src/la.ts) (`validateLaPatch`).

### In C++

```cpp
#include "core/patches.hpp"
auto synth = mtynu64::makeSynth(48000);
synth.setProgram(0);                 // 0..26, or mtynu64::kDrumProgram
synth.noteOn(60, 100);               // MIDI velocity
synth.render(left, right, frames);   // float buffers
synth.noteOff(60);
```

`Synth` takes MIDI-style input:
- notes and velocity;
- sustain (`setSustain`) and pitch bend (`setPitchBend`, ±`bendRange`);
- `reverbAmount`, `setReverbSeconds`, `volume`, and `character` (the output stage).

It has 32 voices and is not thread-safe: call it from your audio thread.

[`tools/render-midi.cpp`](tools/render-midi.cpp) renders any Standard MIDI File to WAV:
- Each channel's General MIDI program picks the closest MTynu64 timbre.
- Channel 10 plays the drum kit.

```
build\render-midi.exe song.mid song.wav [--gain 0.7] [--program N]
```

### As a VST3 / CLAP instrument

![The plugin window: display, the 28 programs by family, knobs, the LA output stage switch and a keyboard](docs/plugin.png)

**Download** the Windows build (VST3 and CLAP, 64-bit) from [Releases](https://github.com/masterrey/tynu-la-synth/releases), or build it with Visual Studio 2022 or later:

```
git clone --recursive https://github.com/masterrey/tynu-la-synth
cd tynu-la-synth
scripts\build-windows.cmd
```

Copy `build\vst3\Tynu LA Synth.vst3` to `C:\Program Files\Common Files\VST3`, or `build\clap\Tynu LA Synth.clap` to `C:\Program Files\Common Files\CLAP`.

**Programs:** the 27 timbres plus the drum kit. MIDI channel 10 always plays the kit, so a General MIDI file plays as written.

**The window:**
- The display shows the program and what you are changing; hovering a button previews its name.
- Click a timbre button, or use the mouse wheel over the grid, to change the program. The colours are the families.
- Drag a knob up or down (Shift for fine steps), use the wheel, or Ctrl+click it to reset.
- Click the keyboard to play; lower on a key is louder.
- It follows the screen's scale factor (tested at 100% and 140%).

**Parameters:**
- Timbre
- Volume
- Reverb (percent of the timbre's own send)
- Reverb time
- LA output stage (on/off)
- Bend range

The build script also checks both plugins:
- `tests/vst3-factory.cpp` loads the VST3 and lists its class.
- `tests/clap-host.cpp` is a minimal CLAP host that plays several programs and fails on silence, clipping or bad values.
- `tests/clap-gui.cpp` opens the window the way a host does, clicks a timbre, drags a knob and flips the switch, and fails if the parameters do not follow. It also saves a screenshot.

The window uses DPF's DGL with NanoVG on OpenGL. The Windows SDK has no `GL/glext.h`, so [`plugin/gl/GL/glext.h`](plugin/gl/GL/glext.h) declares the few OpenGL 2-3 names DGL needs.

DPF also builds LV2 and supports macOS and Linux. So far only the Windows build is set up and tested; a CMake build for the other systems is a welcome contribution.

## How it sounds the same everywhere

- **Attacks and drums** are generated by the same code in TypeScript and C++, with the same seeded random generator. They are bit-identical: `tests/check-attacks.mjs` checks every one.
- **Voices.** The C++ core follows the Web Audio formulas (BiquadFilterNode, automation ramps, wave normalization, equal-power panning). [`tests/compare.html`](tests/compare.html) renders every timbre in the browser and compares it with the C++ output. The loudness difference is under 0.05 dB on average for all 28 programs.
- **Output stage.** The "machine" output stage is the same in both: two gentle lowpasses at 13.5 kHz and soft saturation stepped to 11 bits.
- **Reverb.** The one intended difference: the browser uses convolution with a decaying-noise impulse, and C++ uses a Freeverb-style network.

## Patch format

A timbre is up to 4 partials heard in two pairs (1+2 and 3+4). Each pair is summed (`mix`) or ring-modulated (`ring`). Each partial is one of:
- an oscillator (`square`, `pulse`, `triangle`, `sawtooth`, `sine`), with:
  - `ratio`, `coarse` and `fine` tuning;
  - its own `filter` (lowpass, highpass or bandpass), with a cutoff in octaves above the note or in Hz, and an envelope;
  - an amplitude envelope (`amp`: points `[seconds, level]` and a `release`);
  - `vibrato` and `tremolo`;
- a generated `attack`: `hammer`, `breath`, `mallet`, `pop`, `click`, `timp`, `hit`, `pluck` or `drum`.

To change or add timbres:
1. Edit `data/patches.json`.
2. Run `node tools/gen-patches.mjs` to regenerate `core/patches.hpp`.

## License and credit

[Apache License 2.0](LICENSE). Use it in free or commercial products, modify it and redistribute it.

**Credit is required for software.** If you distribute this code or software built from it (a plugin, an app, a game, an emulator), section 4(d) of the license asks you to carry the attribution in [`NOTICE`](NOTICE): **"Powered by Tynu"**. Put it in your credits, about screen, documentation or wherever third-party notices appear.

**Music is yours.** Sounds and songs you make with the synthesizer need no credit. It is always welcome, though.

## Not affiliated

This project is not affiliated with or endorsed by Roland Corporation. "MT-32" and "LA synthesis" are mentioned only to describe the style. MTynu64 contains no Roland ROM, firmware or samples. Its timbres were designed by ear, and it was never trained on, sampled from or derived from emulator output.

## Thanks

- [DPF](https://github.com/DISTRHO/DPF) by Filipe Coelho (ISC) for the plugin formats.
- The reverb design follows Jezar's public-domain Freeverb.
- The [Tynu](https://tynuengine.com) game engine, where MTynu64 was born.
