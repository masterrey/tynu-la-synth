// Long waves (still sounding at 2 s): level every 10 ms over 6 s at C4 (dB re the wave's top), and where the level
// pattern repeats (loop start and length, by autocorrelation of the last 4 s) -> pcm-loopenv.json. Numbers only.
import fs from "node:fs";
import { play, db, RATE } from "./probe.mjs";
const s = JSON.parse(fs.readFileSync(new URL("./pcm-survey.json", import.meta.url))), out = {};
for (let w = 0; w < 128; w++) { if (!(s[w].life >= 1.9)) continue;
  const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 6, tail: 0.02 }), W = RATE / 100;
  const e = Array.from({ length: 600 }, (_, i) => { let q = 0; for (let j = 0; j < W; j++) q += x[i * W + j] ** 2; return db(Math.sqrt(q / W)) - s[w].top; });
  // best repeat period over the last 4 s (between 0.1 and 2 s)
  const tailE = e.slice(200), m = tailE.reduce((a, b) => a + b) / tailE.length; let best = [0, -1];
  for (let p = 10; p <= 200; p++) { let c = 0, n = 0, va = 0, vb = 0; for (let i = 0; i + p < tailE.length; i++) { const a = tailE[i] - m, b = tailE[i + p] - m; c += a * b; va += a * a; vb += b * b; n++; } const r = c / Math.sqrt(va * vb + 1e-9); if (r > best[1]) best = [p, r]; }
  out[w] = { env: e.map(v => +Math.max(-60, v).toFixed(1)), period: best[0] / 100, corr: +best[1].toFixed(2) };
  console.log(w, "repeat", out[w].period, "s corr", out[w].corr, "spread", (Math.max(...tailE) - Math.min(...tailE)).toFixed(1), "dB"); }
fs.writeFileSync(new URL("./pcm-loopenv.json", import.meta.url), JSON.stringify(out));
