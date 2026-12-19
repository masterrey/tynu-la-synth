// TVA time keyfollow and velocity: decay rate (dB/s, first 20 dB of a fall to 0, T80) per note and per setting (numbers only).
import { play, db, RATE } from "./probe.mjs";
const at = (x, t) => { let s = 0; const a = Math.floor(t * RATE); for (let i = 0; i < 320; i++) s += (x[a + i] ?? 0) ** 2; return db(Math.sqrt(s / 320)); };
const rate = x => { const p = at(x, 0.01); for (let i = 1; i < 300; i++) if (at(x, i * 0.01) < p - 20) return +(20 / (i * 0.01)).toFixed(1); return 0; };
if (!process.env.VONLY) for (const kf of [0, 1, 2, 3, 4]) console.log(`etkf ${kf}:`, [36, 48, 60, 72, 84].map(note => rate(play({ partials: [{ wf: 0, co: 100, etkf: kf, et: [0, 0, 0, 80, 0], el: [100, 100, 100, 0] }] }, { note, hold: 3, tail: 0.02 }))).join(" "));
for (const vs of [0, 2, 4]) console.log(`etvs ${vs}:`, [30, 64, 100, 127].map(vel => rate(play({ partials: [{ wf: 0, co: 100, etvs: vs, et: [0, 0, 0, 80, 0], el: [100, 100, 100, 0] }] }, { velocity: vel, hold: 3, tail: 0.02 }))).join(" "));
// Attack: time to reach the top (T40) by velocity.
const top = x => { const e = []; for (let i = 0; i < 400; i++) e.push(at(x, i * 0.001)); const p = Math.max(...e); return e.findIndex(v => v > p - 1); };
for (const vs of [0, 2, 4]) console.log(`attack etvs ${vs} (ms):`, [30, 64, 100, 127].map(vel => top(play({ partials: [{ wf: 0, co: 100, etvs: vs, et: [40, 0, 0, 0, 0], el: [100, 100, 100, 100] }] }, { velocity: vel, hold: 0.5, tail: 0.02 }))).join(" "));
