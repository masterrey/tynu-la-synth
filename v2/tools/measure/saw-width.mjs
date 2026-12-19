// Saw with pulse width: components at multiples of f/2 (the saw's octave drop). Numbers only.
import { play, harmonic, db } from "./probe.mjs";
const f = 261.63;
for (const pw of [50, 55, 60, 65, 70, 80, 90, 100]) { const x = play({ partials: [{ wf: 1, pw, pwvs: 7, co: 100 }] }, { note: 60, hold: 1, tail: 0.05 });
  const h = Array.from({ length: 16 }, (_, k) => db(harmonic(x, f / 2, k + 1, 0.3, 0.6))), top = Math.max(...h);
  console.log(`pw${pw} | f/2 multiples:`, h.map(v => (v - top).toFixed(0).padStart(4)).join("")); }
