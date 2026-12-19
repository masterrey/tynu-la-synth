// The strongest spectral peaks of each PCM wave at C4: frequency as a ratio of 261.63 Hz and level (dB re the strongest),
// at 0.02, 0.1 and 0.4 s -> pcm-peaks.json. Numbers only: it lets a stand-in put its partials where the wave has them,
// harmonic or not (Glasses, bells), instead of buzzing between them.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } }
const N = 8192, MAXP = 24, TIMES = [0.02, 0.1, 0.4];
function spec(x, at) { const re = new Float64Array(N), im = new Float64Array(N), a = Math.floor(at * RATE); let e = 0; for (let i = 0; i < N; i++) { const v = x[a + i] ?? 0; e += v * v; re[i] = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); } fft(re, im);
  return e < 1e-9 ? null : Array.from({ length: N / 2 }, (_, k) => 10 * Math.log10(re[k] ** 2 + im[k] ** 2 + 1e-20)); }
const out = {};
for (let w = 0; w < 128; w++) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.6, tail: 0.02 }), S = TIMES.map(t => spec(x, t)), s0 = S.find(Boolean);
  if (!s0) { out[w] = null; continue; }
  // Peaks of the first measured spectrum (parabolic interpolation), strongest first, at least 3 bins apart.
  const cand = []; for (let k = 2; k < N / 2 - 1; k++) if (s0[k] > s0[k - 1] && s0[k] >= s0[k + 1]) { const d = 0.5 * (s0[k - 1] - s0[k + 1]) / (s0[k - 1] - 2 * s0[k] + s0[k + 1]); cand.push([k + d, s0[k]]); }
  cand.sort((a, b) => b[1] - a[1]); const pk = []; for (const c of cand) { if (pk.length >= MAXP || c[1] < cand[0][1] - 60) break; if (pk.every(p => Math.abs(p[0] - c[0]) > 3)) pk.push(c); }
  pk.sort((a, b) => a[0] - b[0]);
  out[w] = { r: pk.map(([k]) => +(k * RATE / N / 261.63).toFixed(4)), db: S.map(s => s ? pk.map(([k]) => { const i = Math.round(k); return +Math.max(s[i - 1], s[i], s[i + 1]).toFixed(1); }) : null) };
  const top = Math.max(...out[w].db.flatMap(v => v ?? [])); out[w].db = out[w].db.map(v => v && v.map(d => +(d - top).toFixed(1))); }
fs.writeFileSync(new URL("./pcm-peaks.json", import.meta.url), JSON.stringify(out));
for (const w of [49, 50, 34, 44, 33]) console.log(w, JSON.stringify(out[w]?.r.slice(0, 10)), JSON.stringify(out[w]?.db[0]?.slice(0, 10)));
