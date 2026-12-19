// The same fall (100 -> 0) in each TVA segment: dB every 50 ms (numbers only).
import { play, db, RATE } from "./probe.mjs";
const at = (x, t) => { let s = 0; const a = Math.floor(t * RATE); for (let i = 0; i < 320; i++) s += (x[a + i] ?? 0) ** 2; return db(Math.sqrt(s / 320)); };
for (const T of [50, 60]) for (const seg of [1, 2, 3]) { const et = [0, 0, 0, 0, 0], el = [100, 100, 100, 100]; et[seg] = T; for (let i = seg; i < 4; i++) el[i] = 0; if (seg < 3) el[3] = 0;
  const x = play({ partials: [{ wf: 0, co: 100, et, el }] }, { hold: 1.2, tail: 0.02 }), p = at(x, 0.002);
  console.log(`T${T} seg${seg}:`, Array.from({ length: 20 }, (_, i) => (at(x, 0.01 + i * 0.05) - p).toFixed(0)).join(" ")); }
// a fall to 50 (not 0), and a rise, in segment 1 and segment 3
for (const [from, to] of [[100, 50], [30, 100]]) for (const seg of [1, 3]) { const et = [0, 0, 0, 0, 0], el = [from, from, from, from]; et[seg] = 60; for (let i = seg; i < 4; i++) el[i] = to;
  const x = play({ partials: [{ wf: 0, co: 100, et, el }] }, { hold: 1.2, tail: 0.02 }), p = at(x, 1.1);
  console.log(`${from}->${to} T60 seg${seg}:`, Array.from({ length: 16 }, (_, i) => (at(x, 0.01 + i * 0.05) - p).toFixed(0)).join(" ")); }
