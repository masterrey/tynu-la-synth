// How the TVA falls toward level 0: dB every 50 ms during a decay segment to 0 and during a release (numbers only).
import { play, db, RATE } from "./probe.mjs";
const at = (x, t) => { let s = 0; const a = Math.floor(t * RATE); for (let i = 0; i < 320; i++) s += (x[a + i] ?? 0) ** 2; return db(Math.sqrt(s / 320)); };
for (const T of [60, 70, 80]) { const x = play({ partials: [{ wf: 0, co: 100, et: [0, 0, 0, T, 0], el: [100, 100, 100, 0] }] }, { hold: 3, tail: 0.02 });
  const p = at(x, 0.01); console.log(`decay T${T}:`, Array.from({ length: 30 }, (_, i) => (at(x, 0.02 + i * 0.1) - p).toFixed(0)).join(" ")); }
for (const T of [50, 60, 70]) { const x = play({ partials: [{ wf: 0, co: 100, et: [0, 0, 0, 0, T], el: [100, 100, 100, 100] }] }, { hold: 0.2, tail: 2 });
  const p = at(x, 0.1); console.log(`release T${T}:`, Array.from({ length: 30 }, (_, i) => (at(x, 0.2 + i * 0.05) - p).toFixed(0)).join(" ")); }
