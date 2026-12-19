// Square through the TVF: odd-harmonic levels (dB re h1 of a pure square) per cutoff. Numbers only.
import { play, freq, harmonic, db } from "./probe.mjs";
const G = (x, n) => -10 * Math.log10(1 + 2 ** (2 * n * x)), ks = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
for (const note of [60, 48]) for (const co of [50, 55, 60, 70, 80, 90, 100]) {
  const x = play({ partials: [{ wf: 0, kf: 11, co }] }, { note, hold: 1, tail: 0.05 }), f = freq(x);
  const h = ks.map(k => db(harmonic(x, f, k, 0.4, 0.5))), F = h.map((v, i) => v - h[0] + 20 * Math.log10(ks[i]) + (co >= 55 ? 0 : 0));
  let bc = [1e9, 0]; for (let c = -2; c <= 6; c += 0.01) { let e = 0; ks.forEach((k, i) => { e += (Math.max(G(Math.log2(k) - c, 3.25) - G(-c, 3.25), -60) - Math.max(F[i], -60)) ** 2; }); if (e < bc[0]) bc = [e, c]; }
  console.log(`note${note} co${co} c=${bc[1].toFixed(2)} err ${Math.sqrt(bc[0] / ks.length).toFixed(1)} h1 ${h[0].toFixed(1)} |`, F.map(v => v.toFixed(0).padStart(4)).join(""));
}
