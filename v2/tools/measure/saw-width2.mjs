import { play, harmonic, db } from "./probe.mjs";
for (const note of [48, 60, 66, 72, 78, 84]) { const f = 261.63 * 2 ** ((note - 60) / 12); const x = play({ partials: [{ wf: 1, pw: 80, pwvs: 7, co: 100 }] }, { note, hold: 1, tail: 0.05 });
  const h = [1, 2, 3, 4].map(j => db(harmonic(x, f / 2, j, 0.3, 0.6))); console.log(`note${note} f/2 ${(h[0] - h[1]).toFixed(1)} dB re f, 3f/2 ${(h[2] - h[1]).toFixed(1)}`); }
