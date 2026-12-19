// The hit of the drum waves at C4 (numbers only): energy in the pcm-bands octave bands (dB re the total) in two short
// windows, 0-8 ms and 8-16 ms, and the windows' level against the 20 ms point -> pcm-attack.json. pcm-bands.json starts
// at 20 ms with a 128 ms window and misses the stick.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
import { EDGES } from "./pcm-bands-edges.mjs";
const WAVES = [54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 69], out = {};
for (const w of WAVES) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.3, tail: 0.02 }); out[w] = { t: [0.004, 0.012], bands: [], db: [] };
  const lv = (a, n) => { let q = 0; for (let i = 0; i < n; i++) q += (x[a + i] ?? 0) ** 2; return 10 * Math.log10(q / n + 1e-14); }, ref = lv(Math.floor(0.02 * RATE), 256);
  for (const at of [0, 0.008]) { const a = Math.floor(at * RATE), L = 256, N = 2048, e = new Array(EDGES.length - 1).fill(0); let tot = 0;
    for (let k = 1; k < N / 2; k++) { let re = 0, im = 0; for (let i = 0; i < L; i++) { const v = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / L)); re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); }
      const f = k * RATE / N, p = re * re + im * im; tot += p; for (let b = 0; b < e.length; b++) if (f >= EDGES[b] && f < EDGES[b + 1]) e[b] += p; }
    out[w].bands.push(e.map(v => +(10 * Math.log10(v / tot + 1e-12)).toFixed(1))); out[w].db.push(+(lv(a, 256) - ref).toFixed(1)); }
  console.log(w, JSON.stringify(out[w].bands), out[w].db.join("/")); }
fs.writeFileSync(new URL("./pcm-attack.json", import.meta.url), JSON.stringify(out));
