// Spectral envelope of each PCM wave at C4: energy (dB re the total) in octave bands, at 0.02, 0.1 and 0.4 s -> pcm-bands.json.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } }
export const EDGES = [0, 375, 750, 1500, 3000, 6000, 12000, 16000];
const out = {};
for (let w = 0; w < 128; w++) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.6, tail: 0.02 }); out[w] = [];
  for (const at of [0.02, 0.1, 0.4]) { const N = 4096, re = new Float64Array(N), im = new Float64Array(N), a = Math.floor(at * RATE); for (let i = 0; i < N; i++) re[i] = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im);
    const e = new Array(EDGES.length - 1).fill(0); let tot = 0; for (let k = 1; k < N / 2; k++) { const f = k * RATE / N, p = re[k] ** 2 + im[k] ** 2; tot += p; for (let b = 0; b < e.length; b++) if (f >= EDGES[b] && f < EDGES[b + 1]) e[b] += p; }
    out[w].push(tot > 1e-9 ? e.map(v => +(10 * Math.log10(v / tot + 1e-12)).toFixed(1)) : null); } }
fs.writeFileSync(new URL("./pcm-bands.json", import.meta.url), JSON.stringify(out));
for (const w of [34, 50, 39, 43, 53]) console.log(w, JSON.stringify(out[w]));
