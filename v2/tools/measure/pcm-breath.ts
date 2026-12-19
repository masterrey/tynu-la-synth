// Breath of the wind waves (numbers only): per wave alone at C4, the band power the reference has beyond ours, re the
// reference's frame total, at BREATH_T. Run with the current BREATH table in pcm.ts: each run adds the residual
// (or takes back the excess) and writes pcm-breath.json; then paste it into pcm.ts. LOWEST=4: only bands from 3 kHz
// (the plucked waves 36 and 38, where the lower bands are harmonics and a level mismatch is not noise). Usage: node --experimental-strip-types pcm-breath.ts 26 27 48
import fs from "node:fs";
import { play, timbreBytes, RATE } from "./probe.mjs";
import { renderNote } from "../../src/voice.ts"; import { BREATH, BREATH_T } from "../../src/pcm.ts"; import { parseTimbre } from "../../src/timbre.ts";
import { EDGES } from "./pcm-bands-edges.mjs";
await import(new URL("../../src/local/pcm-ruler.ts", import.meta.url).href).catch(() => console.warn("Sem a régua local (src/local/pcm-ruler.ts): as ondas PCM tocam o substituto neutro."));
const LOWEST = +(process.env.LOWEST ?? 0), L = 256, N = 2048, file = new URL("./pcm-breath.json", import.meta.url), out: Record<number, number[][]> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
function bands(x: Float32Array, at: number) { const e = new Array(7).fill(0); let tot = 0;
  for (const off of at < 0.01 ? [0] : [-0.002, 0, 0.002]) { const a = Math.round((at + off) * RATE - L / 2);
    for (let k = 1; k < N / 2; k++) { let re = 0, im = 0; for (let i = 0; i < L; i++) { const v = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / L)); re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); }
      const f = k * RATE / N, p = re * re + im * im; tot += p; for (let b = 0; b < 7; b++) if (f >= EDGES[b] && f < EDGES[b + 1]) e[b] += p; } } return { e, tot }; }
const onset = (x: Float32Array) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > m * 0.05) return i; return 0; };
for (const w of process.argv.slice(2).map(Number)) { const tm = { s12: 2, mute: 1, partials: [{ pcm: w }] }, old = BREATH[w];
  const A0 = play(tm, { hold: 0.5, tail: 0.02 }), B0 = renderNote(parseTimbre(timbreBytes(tm)), 60, 100, 0.5, 0.02, RATE), A = A0.slice(onset(A0)), B = B0.slice(onset(B0));
  out[w] = BREATH_T.map((t, j) => { const a = bands(A, t), b = bands(B, t);
    return a.e.map((v, i) => { if (i < LOWEST) return -60; const prev = old ? 10 ** (old[j][i] / 10) : 0, s = Math.max(0, prev + 0.7 * (v - b.e[i]) / a.tot); return +(10 * Math.log10(s + 1e-6)).toFixed(1); }); });
  console.log(w, JSON.stringify(out[w])); }
fs.writeFileSync(file, JSON.stringify(out));
