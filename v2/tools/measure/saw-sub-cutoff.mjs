// The saw's octave drop (PW 100) at key 60 with coarse tuning raising the pitch: level of f/2 vs f (dB). Numbers only.
import { play, RATE } from "./probe.mjs";
function amp(x, f) { let r = 0, m = 0; const a = Math.floor(0.2 * RATE), n = Math.floor(0.4 * RATE); for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), ph = 2 * Math.PI * f * i / RATE; r += x[a + i] * w * Math.cos(ph); m += x[a + i] * w * Math.sin(ph); } return Math.hypot(r, m); }
for (const co of [70, 60, 56, 54, 50, 45, 40]) for (const pc of [36, 60]) { const f = 261.63 * 2 ** ((pc - 36) / 12), x = play({ partials: [{ wf: 1, pw: 100, pwvs: 7, pc, co, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100] }] }, { hold: 0.8, tail: 0.02 });
  console.log(`cutoff ${co} coarse ${pc} (${f.toFixed(0)} Hz): f/2 vs f ${(20 * Math.log10(amp(x, f / 2) / amp(x, f))).toFixed(1)} dB`); }
