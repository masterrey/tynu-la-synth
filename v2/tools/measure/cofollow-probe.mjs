// Does the cutoff follow the partial's coarse pitch? Same key, coarse 24/36/48, centroid in harmonics.
import { play, freq, harmonic, db } from "./probe.mjs";
for (const kf of [11, 0]) for (const pc of [24, 36, 48]) for (const note of [48, 60]) {
  const x = play({ partials: [{ wf: 1, co: 50, pc, kf }] }, { note, hold: 1, tail: 0.1 }), f = freq(x);
  const h = Array.from({ length: 10 }, (_, k) => db(harmonic(x, f, k + 1))), top = Math.max(...h);
  console.log(`kf${kf} pc${pc} note${note} f${f.toFixed(0)} |`, h.map(v => (v - top).toFixed(0).padStart(4)).join(""));
}
