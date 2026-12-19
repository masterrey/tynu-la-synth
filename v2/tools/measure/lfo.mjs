// LFO rate and depth on a 1046 Hz near-sine: pitch every 4 ms over 2 s; rate from the pitch curve's zero crossings,
// depth as half the 10-90 percentile spread (numbers only).
import { play, RATE } from "./probe.mjs";
import { freqAt } from "./pitch-env.mjs";
const semis = f => 12 * Math.log2(f / 1046.5);
const base = { wf: 0, co: 40, pc: 60, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100] };
const rows = process.argv[2] === "rate" ? [10, 30, 50, 60, 65, 70, 80, 100].map(r => [r, 40]) : [10, 20, 40, 60, 80, 100].map(d => [62, d]);
for (const [r, d] of rows) { const x = play({ partials: [{ ...base, lfor: r, lfod: d }] }, { hold: 2.5, tail: 0.02 });
  const s = Array.from({ length: 500 }, (_, i) => semis(freqAt(x, 0.3 + i * 0.004, 0.008))).filter(Number.isFinite), sorted = [...s].sort((a, b) => a - b);
  const m = sorted[sorted.length >> 1]; let cross = 0, last = -1; for (let i = 1; i < s.length; i++) if (s[i - 1] < m && s[i] >= m && i - last > 3) { cross++; last = i; }
  console.log(`r${r} d${d}: rate ${(cross / 2).toFixed(2)} Hz, depth ±${((sorted[Math.floor(sorted.length * 0.9)] - sorted[Math.floor(sorted.length * 0.1)]) / 2).toFixed(3)} semitones`); }
