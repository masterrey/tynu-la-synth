// The rhythm-loop waves (120-127: phrases of different hits): every 10 ms at C4, the level (dB re the wave's top), the
// share of the frame in its 4 strongest spectral peaks, those peaks (frequency as a ratio to 261.63 Hz, level dB re the
// strongest), and the rest in the pcm-bands octave bands (dB re the rest). A sinusoidal model: the hits ring at
// 5.4 and 9.3 kHz (wave 123), where one fundamental per frame fell on subharmonics.
// A wave still sounding at 6 s repeats: frames from 2 s for one period. -> pcm-frames.json. Numbers only.
// Usage: node pcm-frames.mjs 120 121 123 125
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
import { EDGES } from "./pcm-bands-edges.mjs";
const file = new URL("./pcm-frames.json", import.meta.url), out = {}, H = RATE / 100, L = 1024, N = 4096, W = 4; // W: bins each side that belong to a peak (Hann main lobe)
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } }
for (const w of process.argv.slice(2).map(Number)) {
  const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 6, tail: 0.02 }); let on = 0, m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); while (Math.abs(x[on]) < m * 0.02) on++;
  const fr = []; for (let i = 0; i < 600; i++) { const c = on + i * H + H / 2, a = c - L / 2, re = new Float64Array(N), im = new Float64Array(N); let e = 0;
    for (let j = 0; j < L; j++) { const v = x[a + j] ?? 0; e += v * v; re[j] = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * (j + 0.5) / L)); } fft(re, im);
    const p = Array.from({ length: N / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2), tot = p.reduce((q, v) => q + v, 0) || 1e-20, used = new Uint8Array(N / 2), pk = [];
    for (let n = 0; n < 4; n++) { let bk = -1; for (let k = 2; k < N / 2 - 1; k++) if (!used[k] && p[k] >= p[k - 1] && p[k] >= p[k + 1] && (bk < 0 || p[k] > p[bk])) bk = k; if (bk < 0) break;
      const y0 = Math.sqrt(p[bk - 1]), y1 = Math.sqrt(p[bk]), y2 = Math.sqrt(p[bk + 1]), d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1); let pe = 0;
      for (let k = Math.max(1, bk - W); k <= Math.min(N / 2 - 1, bk + W); k++) { if (!used[k]) pe += p[k]; used[k] = 1; } pk.push([(bk + d) * RATE / N / 261.63, pe]); }
    const pe = pk.reduce((q, v) => q + v[1], 0), b = new Array(7).fill(0); let rest = 0; for (let k = 1; k < N / 2; k++) { if (used[k]) continue; const f = k * RATE / N; rest += p[k]; for (let q = 0; q < 7; q++) if (f >= EDGES[q] && f < EDGES[q + 1]) b[q] += p[k]; }
    const strong = Math.max(...pk.map(v => v[1]), 1e-20); while (pk.length < 4) pk.push([1, 0]);
    fr.push([10 * Math.log10(e / L + 1e-14), pe / tot, ...pk.flatMap(v => [v[0], 10 * Math.log10(v[1] / strong + 1e-9)]), ...b.map(v => 10 * Math.log10(v / (rest || 1e-20) + 1e-9))]); }
  const top = Math.max(...fr.map(f => f[0])); fr.forEach(f => f[0] -= top);
  let end = 600; while (end > 1 && fr[end - 1][0] < -60) end--; let loop = null, keep = end;
  if (end >= 595) { const e = fr.slice(200).map(f => f[0]), mm = e.reduce((p, q) => p + q) / e.length; let bp = [0, -1];
    for (let p = 10; p <= 300; p++) { let c = 0, va = 0, vb = 0; for (let i = 0; i + p < e.length; i++) { const a = e[i] - mm, b = e[i + p] - mm; c += a * b; va += a * a; vb += b * b; } const r = c / Math.sqrt(va * vb + 1e-9); if (r > bp[1]) bp = [p, r]; }
    loop = [200, bp[0]]; keep = 200 + bp[0]; console.log(w, "loops every", bp[0] / 100, "s corr", bp[1].toFixed(2)); }
  out[w] = { loop, f: fr.slice(0, keep).map(f => [+Math.max(-60, f[0]).toFixed(1), +f[1].toFixed(2), ...f.slice(2, 10).map((v, i) => i % 2 ? +Math.max(-60, v).toFixed(0) : +v.toFixed(4)), ...f.slice(10).map(v => +Math.max(-60, v).toFixed(0))]) };
  console.log(w, "frames", out[w].f.length, "end", end); }
fs.writeFileSync(file, JSON.stringify(out));
