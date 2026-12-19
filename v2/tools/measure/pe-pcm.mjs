// Pitch-envelope depth on a PCM partial vs a synth partial: static offset (semitones) with all levels at L, from the
// strongest spectral peak (numbers only).
import { play, RATE } from "./probe.mjs";
function peak(x, at = 0.2, N = 8192) { const a = Math.floor(at * RATE); let best = 0, bk = 0; const m = [];
  for (let k = 2; k < 1200; k++) { let re = 0, im = 0; for (let i = 0; i < N; i += 1) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = x[a + i] * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } m[k] = Math.hypot(re, im); if (m[k] > best) { best = m[k]; bk = k; } }
  const d = (m[bk + 1] - m[bk - 1]) / (2 * (2 * m[bk] - m[bk - 1] - m[bk + 1])); return (bk + d) * RATE / N; }
const semis = (f, f0) => 12 * Math.log2(f / f0), w = +(process.argv[2] ?? 41);
for (const [label, base, s12] of [["synth", { wf: 0, co: 40 }, 0], [`pcm ${w}`, { pcm: w }, 2]]) {
  const t = (d, L) => ({ s12, mute: 1, partials: [{ ...base, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100], ped: d, pel: [L, L, L, L, L] }] });
  const f0 = peak(play(t(0, 50), { hold: 0.6, tail: 0.02 }));
  console.log(label.padEnd(7), [[6, 0], [6, 25], [6, 75], [8, 25], [3, 0], [10, 40]].map(([d, L]) => `d${d} L${L}: ${semis(peak(play(t(d, L), { hold: 0.6, tail: 0.02 })), f0).toFixed(2)}`).join("  "));
}
