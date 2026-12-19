// Modes of the metal and skin drum waves at C4 (numbers only): for each wave the strongest spectral lines as
// [ratio to 261.63 Hz, level dB re the strongest, decay dB/s] -> pcm-modes.json. A cymbal is many inharmonic lines, each
// with its own decay; 24 peaks at three times (pcm-peaks) were too few to ring like metal.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } }
const survey = JSON.parse(fs.readFileSync(new URL("./pcm-survey.json", import.meta.url), "utf8"));
const TAIL = [54];
const WAVES = (process.argv[2] ?? "54,55,56,57,58,59,60,61,62,63,64,65,69").split(",").map(Number), M = +(process.argv[3] ?? 96), N = 32768, out = {};
const amp = (x, a, L, f) => { let re = 0, im = 0, ws = 0; for (let i = 0; i < L; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / L), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * f * i / RATE); im -= v * Math.sin(2 * Math.PI * f * i / RATE); ws += w; } return 2 * Math.hypot(re, im) / ws; };
for (const w of WAVES) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.7, tail: 0.02 }), life = survey[w].life;
  const from = life ? 0.008 : 0.05, len = life ? Math.max(0.05, Math.min(0.26, life)) : 0.26, a = Math.floor(from * RATE), L = Math.floor(len * RATE);
  const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < L; i++) re[i] = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / L)); fft(re, im);
  const m = new Float64Array(N / 2); for (let k = 0; k < N / 2; k++) m[k] = Math.hypot(re[k], im[k]);
  const pk = []; for (let k = 20; k < N / 2 - 2; k++) if (m[k] > m[k - 1] && m[k] >= m[k + 1] && m[k] > m[k - 2] && m[k] > m[k + 2]) { const d = (m[k + 1] - m[k - 1]) / (2 * (2 * m[k] - m[k - 1] - m[k + 1])); pk.push([(k + d) * RATE / N, m[k]]); }
  pk.sort((p, q) => q[1] - p[1]); const top = pk[0][1], keep = pk.filter(p => p[1] > top * 10 ** (-48 / 20)).slice(0, M).sort((p, q) => p[0] - q[0]);
  const half = Math.floor(L / 2);
  out[w] = keep.map(([f, v]) => { const a1 = amp(x, a, half, f), a2 = amp(x, a + half, half, f), dec = life ? Math.max(0, Math.min(400, -20 * Math.log10((a2 + 1e-12) / (a1 + 1e-12)) / (half / RATE))) : 0;
    return [+(f / 261.63).toFixed(4), +(20 * Math.log10(v / top)).toFixed(1), +dec.toFixed(0)]; });
  if (TAIL.includes(w)) { // a tail that outlives the body (the kick's rumble): its lines from 0.2-0.5 s, 30 dB under the body, no decay
    const ta = Math.floor(0.2 * RATE), tl = Math.floor(0.3 * RATE), r2 = new Float64Array(N), i2 = new Float64Array(N); for (let i = 0; i < tl; i++) r2[i] = (x[ta + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / tl)); fft(r2, i2);
    const t = []; for (let k = 30; k < N / 2 - 2; k++) { const a0 = Math.hypot(r2[k], i2[k]), l = Math.hypot(r2[k - 1], i2[k - 1]), r = Math.hypot(r2[k + 1], i2[k + 1]); if (a0 > l && a0 >= r && k * RATE / N >= 30) t.push([k * RATE / N, a0]); }
    t.sort((p, q) => q[1] - p[1]); const tt = t[0][1];
    out[w] = out[w].filter(m => m[0] * 261.63 >= 30).map(m => [m[0], m[1], Math.max(60, m[2])]).concat(t.filter(p => p[1] > tt * 0.1).slice(0, 10).map(([f, v]) => [+(f / 261.63).toFixed(4), +(20 * Math.log10(v / tt) - 30).toFixed(1), 0])).sort((p, q) => p[0] - q[0]); }
  console.log(w, "life", life, "modes", out[w].length, "span", (keep[0][0]).toFixed(0), "-", keep.at(-1)[0].toFixed(0), "Hz, weakest", Math.min(...out[w].map(v => v[1])), "median decay", out[w].map(v => v[2]).sort((p, q) => p - q)[out[w].length >> 1]); }
fs.writeFileSync(new URL("./pcm-modes.json", import.meta.url), JSON.stringify(out));
