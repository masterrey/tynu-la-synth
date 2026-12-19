// Cutoff tracking: estimate the cutoff (in harmonics, via the -20 dB point of a saw) over a key x coarse grid.
import { play, freq, harmonic, db } from "./probe.mjs";
function cutoffH(x) { const f = freq(x); const h = Array.from({ length: 40 }, (_, k) => db(harmonic(x, f, k + 1)) + 20 * Math.log10((k + 1) ** 1.1)); const top = h[0]; let k = 1; while (k < 40 && h[k] > top - 12) k++; return k; }
for (const kf of [0, 3, 7, 11, 14]) { const row = [];
  for (const [note, pc] of [[48, 36], [60, 36], [72, 36], [60, 24], [60, 48], [48, 48], [72, 24]]) row.push(`n${note}p${pc}:${cutoffH(play({ partials: [{ wf: 1, co: 75, pc, kf }] }, { note, hold: 0.8, tail: 0.05 }))}`);
  console.log(`kf${kf}`, row.join(" ")); }
