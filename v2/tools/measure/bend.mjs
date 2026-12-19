// Pitch bend on the reference (numbers only): semitones for a bend value, by bender range, the partial's bender switch
// and pitch keyfollow; and how fast a step in bend reaches the new pitch.
import { synth, render } from "./proto.mjs";
import { dt1, timbreBytes, RATE } from "./probe.mjs";
function peak(x, at, N = 4096) { const a = Math.floor(at * RATE); let best = 0, bk = 0; const m = [];
  for (let k = 2; k < 600; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = x[a + i] * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } m[k] = Math.hypot(re, im); if (m[k] > best) { best = m[k]; bk = k; } }
  const d = (m[bk + 1] - m[bk - 1]) / (2 * (2 * m[bk] - m[bk - 1] - m[bk + 1])); return (bk + d) * RATE / N; }
function run({ range = 12, pbe = 1, pkf = 11, bend = 8192, step = false }) {
  const s = synth(RATE), sx = b => s.playSysex(new Uint8Array(b));
  sx(dt1(0x040000, timbreBytes({ partials: [{ wf: 0, co: 40, pbe, pkf, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100] }] }))); sx(dt1(0x100003, [0])); sx(dt1(0x030004, [range]));
  render(s, 0.05); if (!step) s.playMsg(0xe0 | ((bend & 127) << 8) | ((bend >> 7) << 16));
  s.noteOn(0, 60, 100); const a = render(s, 0.3); if (step) s.playMsg(0xe0 | ((bend & 127) << 8) | ((bend >> 7) << 16)); const b = render(s, 0.6);
  const st = new Float32Array(a.length + b.length); st.set(a); st.set(b, a.length); const m = new Float32Array(st.length / 2); for (let i = 0; i < m.length; i++) m[i] = (st[2 * i] + st[2 * i + 1]) / 2; return m;
}
const f0 = peak(run({}), 0.15), st = (x, at = 0.15) => (12 * Math.log2(peak(x, at) / f0)).toFixed(2);
for (const range of [12, 2, 24]) console.log(`range ${range}: +max ${st(run({ range, bend: 16383 }))}  -max ${st(run({ range, bend: 0 }))}  quarter ${st(run({ range, bend: 8192 + 2048 }))}`);
console.log(`bender switch off: ${st(run({ pbe: 0, bend: 16383 }))}`);
for (const pkf of [0, 5, 9, 13]) { const g = peak(run({ pkf }), 0.15); console.log(`keyfollow ${pkf}: +max ${(12 * Math.log2(peak(run({ pkf, bend: 16383, range: 2 }), 0.15) / g)).toFixed(2)} (range 2)`); }
const x = run({ bend: 16383, range: 2, step: true }); console.log("step to +2 at 0.3 s:", [0.25, 0.3, 0.31, 0.32, 0.34, 0.4, 0.6].map(t => `${t}: ${st(x, t)}`).join("  "));
