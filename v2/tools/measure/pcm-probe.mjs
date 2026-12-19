// Characterizes PCM waves from the outside (one PCM partial, flat TVA): envelope, length, loop, pitch, brightness.
// Prints numbers only; no audio is kept.
import { play, rmsCurve, db, RATE } from "./probe.mjs";
const waves = process.argv.slice(2).map(Number);
function centroid(x, at, N = 1024) { const a = Math.floor(at * RATE); let num = 0, den = 0; for (let k = 1; k < N / 2; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } const m = Math.hypot(re, im); num += m * k * RATE / N; den += m; } return den ? num / den : 0; }
function pitch(x, at) { const a = Math.floor(at * RATE), N = 2048; let best = 0, bl = 0; for (let lag = 40; lag < 800; lag++) { let s = 0, e = 0; for (let i = 0; i < N; i++) { s += x[a + i] * x[a + i + lag]; e += x[a + i + lag] ** 2; } const c = s / Math.sqrt(e + 1e-12); if (c > best) { best = c; bl = lag; } } return bl ? RATE / bl : 0; }
for (const w of waves) {
  // structure index 2: first partial PCM, mixed; only partial 1 on.
  const x = play({ s12: 2, mute: 1, partials: [{ pcm: w, co: 100, kf: 11 }] }, { hold: 2, tail: 0.05 });
  const r = rmsCurve(x, 640).map(db), top = Math.max(...r), ti = r.indexOf(top);
  const life = r.findIndex((v, i) => i > ti && v < top - 40); const at = (s) => r[Math.floor(s * RATE / 640)] - top;
  console.log(`pcm ${w}: peak at ${(ti * 0.02).toFixed(2)} s · −40 dB after ${life < 0 ? "never (loops)" : (life * 0.02).toFixed(2) + " s"} · level at 0.1/0.5/1.5 s ${[0.1, 0.5, 1.5].map(s => at(s).toFixed(0)).join("/")} dB · centroid 0.02/0.3 s ${[0.02, 0.3].map(s => centroid(x, s).toFixed(0)).join("/")} Hz · pitch ${pitch(x, 0.1).toFixed(1)} Hz`);
}
