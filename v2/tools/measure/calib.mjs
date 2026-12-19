import { play, rmsCurve, db, harmonic, freq, RATE } from "./probe.mjs";
import fs from "node:fs";
const base = { co: 100, kf: 11, fbl: 7 };
const out = {};
// A) TVA attack time: 0 -> 100 in et[0]; time to reach 90% (in amplitude) of the held level.
out.attack = {};
for (const T of [0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
  const hold = T >= 80 ? 12 : 4;
  const x = play({ partials: [{ ...base, et: [T, 0, 0, 0, 0], el: [100, 100, 100, 100] }] }, { hold, tail: 0.1 });
  const r = rmsCurve(x, 64), top = r[Math.floor(hold * RATE / 64) - 2];
  const i = r.findIndex(v => v >= 0.9 * top);
  out.attack[T] = +(i * 64 / RATE).toFixed(4);
}
// B) TVA level and velocity.
const steady = o => { const x = play({ partials: [{ ...base, ...o.p }] }, { velocity: o.v ?? 127, hold: 0.6, tail: 0.05 }); const r = rmsCurve(x, 640); return db(r.slice(10, 25).reduce((a, b) => a + b) / 15); };
const ref = steady({ p: {} });
out.level = {}; for (const lv of [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0]) out.level[lv] = +(steady({ p: { lv } }) - ref).toFixed(2);
out.velocity = {}; for (const vs of [0, 25, 50, 75, 100]) out.velocity[vs] = Object.fromEntries([127, 100, 64, 32].map(v => [v, +(steady({ p: { vs }, v }) - ref).toFixed(2)]));
// C) TVF cutoff: saw at C4 with full keyfollow; harmonic levels per cutoff value.
out.cutoff = {};
for (const co of [100, 90, 80, 70, 60, 50, 40, 30, 20]) {
  const x = play({ partials: [{ ...base, wf: 1, co }] }, { hold: 0.8, tail: 0.05 }), f = freq(x, 0.2, 0.7) || 261.63;
  out.cutoff[co] = [1, 2, 4, 8, 16].map(k => +db(harmonic(x, f, k, 0.2, 0.5)).toFixed(1));
}
fs.writeFileSync("calib.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
