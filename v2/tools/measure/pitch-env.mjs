// Pitch envelope and LFO, measured on a near-sine partial (square, cutoff 40): numbers only.
import { play, RATE } from "./probe.mjs";
// frequency by zero crossings with linear interpolation over a window
export function freqAt(x, t, win = 0.03) { const a = Math.floor(t * RATE), n = Math.floor(win * RATE); const z = []; for (let i = a + 1; i < a + n; i++) if (x[i - 1] < 0 && x[i] >= 0) z.push(i - 1 + x[i - 1] / (x[i - 1] - x[i])); return z.length > 2 ? RATE * (z.length - 1) / (z[z.length - 1] - z[0]) : 0; }
const semis = f => 12 * Math.log2(f / 261.63);
const base = { wf: 0, co: 40, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100] };
const MAIN = (process.argv[1] ?? "").replace(/\\/g, "/").endsWith("pitch-env.mjs");
if (MAIN && (!process.env.ONLY || process.env.ONLY === "depth")) {
  console.log("static pitch offset (semitones) by depth (rows) and level L (cols 0 25 40 60 75 100)");
  for (const d of [1, 3, 5, 7, 8, 9, 10]) console.log(`d${d}`, [0, 25, 40, 60, 75, 100].map(L => semis(freqAt(play({ partials: [{ ...base, ped: d, pel: [L, L, L, L, L] }] }, { hold: 0.5, tail: 0.02 }), 0.25)).toFixed(2)).join(" "));
}
if (MAIN && (!process.env.ONLY || process.env.ONLY === "time")) {
  console.log("pitch env from L0=100 to L1=50 (d5): semitones every 20 ms, T = 20 40 60");
  for (const T of [20, 40, 60]) { const x = play({ partials: [{ ...base, ped: 5, pel: [100, 50, 50, 50, 50], pet: [T, 0, 0, 0] }] }, { hold: 1.5, tail: 0.02 });
    console.log(`T${T}`, Array.from({ length: 25 }, (_, i) => semis(freqAt(x, 0.01 + i * 0.05, 0.02)).toFixed(1)).join(" ")); }
}
if (MAIN && process.env.ONLY === "velo") {
  console.log("static offset (semitones) for L=100, d5, by velocity sensitivity (rows) and velocity (cols 30 64 100 127)");
  for (const vs of [0, 1, 2, 3]) console.log(`vs${vs}`, [30, 64, 100, 127].map(v => semis(freqAt(play({ partials: [{ ...base, ped: 5, pevs: vs, pel: [100, 100, 100, 100, 100] }] }, { velocity: v, hold: 0.5, tail: 0.02 }), 0.25)).toFixed(2)).join(" "));
  console.log("time keyfollow: L0=100 -> L1=50 at T60, d5: time to reach half (s) by tkf (rows) and note (cols 48 60 72)");
  for (const tk of [0, 2, 4]) console.log(`tkf${tk}`, [48, 60, 72].map(note => { const x = play({ partials: [{ ...base, ped: 5, petkf: tk, pel: [100, 50, 50, 50, 50], pet: [60, 0, 0, 0] }] }, { note, hold: 1.5, tail: 0.02 }), f0 = 261.63 * 2 ** ((note - 60) / 12); for (let i = 0; i < 70; i++) { const st = 12 * Math.log2(freqAt(x, 0.01 + i * 0.02, 0.02) / f0); if (st < 0.78) return (0.01 + i * 0.02).toFixed(2); } return ">1.4"; }).join(" "));
}
if (MAIN && (!process.env.ONLY || process.env.ONLY === "lfo")) {
  console.log("LFO: rate (Hz) and depth (semitones peak) by rate r and depth d");
  for (const r of [30, 50, 60, 65, 70, 90]) for (const d of [10, 30, 60]) { const x = play({ partials: [{ ...base, lfor: r, lfod: d }] }, { hold: 2, tail: 0.02 });
    const s = Array.from({ length: 360 }, (_, i) => semis(freqAt(x, 0.2 + i * 0.005, 0.012))); const m = s.reduce((a, b) => a + b) / s.length; let cross = 0; for (let i = 1; i < s.length; i++) if (s[i - 1] < m && s[i] >= m) cross++;
    console.log(`r${r} d${d}: rate ${(cross / 1.8).toFixed(2)} Hz, depth ±${((Math.max(...s) - Math.min(...s)) / 2).toFixed(2)}`); }
}
