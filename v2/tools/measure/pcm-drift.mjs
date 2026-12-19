// Pitch drift inside the pitched drum waves at C4 (numbers only): frequency of the strongest peak over time, in
// semitones against its mean over 0.08-0.3 s (where pcm-peaks measures) -> pcm-drift.json. A drum skin falls in pitch.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
const WAVES = [54, 55, 56, 57, 65], T = [0.005, 0.015, 0.03, 0.05, 0.08, 0.12, 0.18, 0.25, 0.35], N = 16384, out = {};
function spec(x, a, L) { const m = new Float64Array(1200); for (let k = 2; k < 1200; k++) { let re = 0, im = 0; for (let i = 0; i < L; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / L), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } m[k] = Math.hypot(re, im); } return m; }
for (const w of WAVES) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.5, tail: 0.02 });
  const ref = spec(x, Math.floor(0.08 * RATE), Math.floor(0.22 * RATE)); let bk = 2; for (let k = 2; k < 1200; k++) if (ref[k] > ref[bk]) bk = k; const f0 = bk * RATE / N;
  const f = T.map(t => { const m = spec(x, Math.floor(t * RATE), 640); let b = 0, best = 0; for (let k = Math.floor(bk / 1.5); k < bk * 1.5; k++) if (m[k] > best) { best = m[k]; b = k; } const d = (m[b + 1] - m[b - 1]) / (2 * (2 * m[b] - m[b - 1] - m[b + 1]) || 1); return +(12 * Math.log2((b + d) * RATE / N / f0)).toFixed(2); });
  out[w] = { t: T, semis: f, f0: +f0.toFixed(1) }; console.log(w, "f0", f0.toFixed(1), f.join(" ")); }
fs.writeFileSync(new URL("./pcm-drift.json", import.meta.url), JSON.stringify(out));
