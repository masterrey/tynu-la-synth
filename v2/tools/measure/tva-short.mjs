// Short TVA falls to level 0: dB every 10 ms (numbers only), to set the depth of the zero for short times.
import { play, db, RATE } from "./probe.mjs";
const at = (x, t) => { let s = 0; const a = Math.floor(t * RATE); for (let i = 0; i < 160; i++) s += (x[a + i] ?? 0) ** 2; return db(Math.sqrt(s / 160)); };
for (const T of [30, 40, 46, 50, 55]) { const x = play({ partials: [{ wf: 0, co: 100, et: [0, T, 0, 0, 0], el: [100, 0, 0, 0] }] }, { hold: 0.6, tail: 0.02 });
  const p = at(x, 0.0); console.log(`T${T}:`, Array.from({ length: 30 }, (_, i) => (at(x, i * 0.01) - p).toFixed(0)).join(" ")); }
