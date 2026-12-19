# Black-box measurements (local only)

These scripts measure a local MT-32 reference (the old prototype in `Documentos/mt32-synth`, a Munt port) **from the outside**: they send SysEx with test timbres, render notes and record numbers in `calib.json`. They need that local folder; nothing from it is copied here, and no audio from it is kept.

- `probe.mjs`: test timbres and SysEx (DT1), with level and pitch measurements.
- `calib.mjs`, `calib2.mjs`, `calib3.mjs`: envelope times, levels, velocity, cutoff, resonance, pitch envelope, LFO and bias.
- `usage.mjs`: counts which features the factory timbres use (prints counts only).
- `scan.mjs`: lists the MT-32 SysEx in a MIDI file, by memory region.
- `compare.ts`: renders timbres on the reference and on our voice and measures the held envelope, release, level and brightness. With `OUT=…/tools/compare/local` it also writes the A/B WAVs and `manifest.json` for the comparison page.

## The PCM ruler (local only)

The `pcm-*.mjs` scripts measure each PCM wave of the reference and write `pcm-*.json` here. Those numbers describe Roland's own samples, so they are **not** in git (PLANO-MTYNU64-II P0): the JSONs are ignored, and the tables built from them live in `src/local/pcm-ruler.ts` (with `src/local/pcm-frames.ts`), also ignored. `pcm.ts` holds only the generator and empty tables; the ruler fills them with `installPcmRuler()` when it is loaded:

- `compare.ts` and `pcm-breath.ts` load it themselves when it exists;
- any other script: `node --experimental-strip-types --import ./v2/src/local/pcm-ruler.ts script.ts`.

Without the ruler every PCM wave plays a neutral stand-in. With it, the sound is the approved one, bit for bit (tag `mtynu64-ii-igual-2026-12-15`, local).

## Comparison page

```
OUT=../compare/local node --experimental-strip-types tools/measure/compare.ts list.json
cd tools/compare && python -m http.server 8811
```

Open http://127.0.0.1:8811. `local/` stays out of git: it has audio from the reference.
