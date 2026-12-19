import { play, freq, harmonic, db } from "./probe.mjs";
for (const pw of [0, 50, 70, 90]) for (const co of [100]) {
  const x = play({ partials: [{ wf: 1, pw, pwvs: 7, co }] }, { note: 48, hold: 1, tail: 0.1 }), f = freq(x);
  const h = Array.from({ length: 16 }, (_, k) => db(harmonic(x, f, k + 1))), top = Math.max(...h);
  console.log(`saw pw${pw} |`, h.map(v => (v - top).toFixed(0).padStart(4)).join(""));
}
