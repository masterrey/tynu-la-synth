// Does a long wave's level pattern speed up with pitch? Wave level every 50 ms at coarse 36 and 67 (numbers only).
import { play, db, RATE } from "./probe.mjs";
const w = +(process.argv[2] ?? 105);
for (const [pc, pkf] of [[36, 11], [48, 11], [67, 5], [67, 11]]) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w, pc, pkf }] }, { hold: 3, tail: 0.02 }), W = 1600;
  const e = Array.from({ length: 60 }, (_, i) => { let q = 0; for (let j = 0; j < W; j++) q += x[i * W + j] ** 2; return db(Math.sqrt(q / W)); }), top = Math.max(...e);
  console.log(`pc${pc} pkf${pkf}:`, e.map(v => Math.max(-60, v - top).toFixed(0)).join(" ")); }
