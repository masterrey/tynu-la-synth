// Surveys all 128 PCM numbers from the outside (one PCM partial at C4, filter open, flat TVA) and writes the numbers
// to pcm-survey.json: level, envelope, loop, brightness over time, pitch and how tonal it is. No audio is kept.
import fs from "node:fs";
import { play, rmsCurve, db, RATE } from "./probe.mjs";
function centroid(x, at, N = 1024) { const a = Math.floor(at * RATE); let num = 0, den = 0; for (let k = 1; k < N / 2; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } const m = Math.hypot(re, im); num += m * k * RATE / N; den += m; } return den ? num / den : 0; }
/** Best normalized autocorrelation (1 = perfectly periodic) and the pitch it implies. */
function periodicity(x, at) { const a = Math.floor(at * RATE), N = 2048; let best = 0, bl = 0; for (let lag = 20; lag < 1000; lag++) { let s = 0, e1 = 0, e2 = 0; for (let i = 0; i < N; i++) { const p = x[a + i] ?? 0, q = x[a + i + lag] ?? 0; s += p * q; e1 += p * p; e2 += q * q; } const c = s / Math.sqrt(e1 * e2 + 1e-12); if (c > best) { best = c; bl = lag; } } return [best, bl ? RATE / bl : 0]; }
const out = {};
for (let w = 0; w < 128; w++) {
  const x = play({ s12: 2, mute: 1, partials: [{ pcm: w, co: 100, kf: 11 }] }, { hold: 2, tail: 0.05 });
  const r = rmsCurve(x, 320).map(db), top = Math.max(...r), ti = r.indexOf(top), at = s => +(r[Math.min(r.length - 1, Math.floor(s * RATE / 320))] - top).toFixed(1);
  const life = r.findIndex((v, i) => i > ti && v < top - 40);
  const live = s => at(s) > -40;
  const [per02, f02] = live(0.05) ? periodicity(x, 0.05) : [0, 0], [per05, f05] = live(0.5) ? periodicity(x, 0.5) : [0, 0];
  out[w] = { top: +top.toFixed(1), peak: +(ti * 0.01).toFixed(2), life: life < 0 ? 0 : +(life * 0.01).toFixed(2), lv: [0.05, 0.1, 0.2, 0.5, 1, 1.9].map(at),
    c: [0.01, 0.1, 0.3, 1].map(s => live(s) ? Math.round(centroid(x, s)) : 0), per: [+per02.toFixed(2), +per05.toFixed(2)], f: [+f02.toFixed(1), +f05.toFixed(1)] };
  console.log(w, JSON.stringify(out[w]));
}
fs.writeFileSync(new URL("./pcm-survey.json", import.meta.url), JSON.stringify(out, null, 0).replace(/},"/g, '},\n"'));
