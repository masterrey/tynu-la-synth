import { play, freq, harmonic, db } from "./probe.mjs";
for (const [pw, pwvs, vel] of [[70,7,100],[70,7,127],[70,7,40],[100,14,127],[0,14,127],[50,3,127]]) {
  const x = play({ partials: [{ wf: 0, pw, pwvs }] }, { note: 60, velocity: vel, hold: 1, tail: 0.1 }), f = freq(x);
  const h = Array.from({ length: 12 }, (_, k) => db(harmonic(x, f, k + 1))), top = Math.max(...h);
  console.log(`pw${pw} pwvs${pwvs} vel${vel} |`, h.map(v => (v - top).toFixed(0).padStart(4)).join(""));
}
