// Fit duty per PW at neutral PWVS (7): harmonic amplitudes vs |sin(pi k d)|/k^p.
import { play, freq, harmonic } from "./probe.mjs";
const K = 16;
for (const pw of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
  const x = play({ partials: [{ wf: 0, pw, pwvs: 7 }] }, { note: 48, hold: 1, tail: 0.1 }), f = freq(x);
  const h = Array.from({ length: K }, (_, k) => harmonic(x, f, k + 1));
  let best = [1e9];
  for (let d = 0.02; d <= 0.5001; d += 0.0025) for (let p = 0.8; p <= 1.6; p += 0.05) {
    const m = Array.from({ length: K }, (_, k) => Math.abs(Math.sin(Math.PI * (k + 1) * d)) / (k + 1) ** p);
    let num = 0, den = 0; for (let k = 0; k < K; k++) { num += m[k] * h[k]; den += m[k] * m[k]; } const g = num / den;
    let e = 0; for (let k = 0; k < K; k++) e += (Math.log((h[k] + 1e-4) / (g * m[k] + 1e-4))) ** 2;
    if (e < best[0]) best = [e, d, p];
  }
  console.log(`pw${pw} duty ${best[1].toFixed(4)} slope ${best[2].toFixed(2)} err ${best[0].toFixed(1)}`);
}
