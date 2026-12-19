// Pulse width and waveform on the reference: harmonic profile per PW (filter open, sustain at full level).
import { play, freq, harmonic, db } from "./probe.mjs";
for (const wf of [0, 1]) for (const pw of [0, 20, 36, 50, 70, 90, 100]) for (const co of [100, 70]) {
  const x = play({ partials: [{ wf, pw, co }] }, { note: 60, hold: 1, tail: 0.1 }), f = freq(x);
  const h = Array.from({ length: 12 }, (_, k) => db(harmonic(x, f, k + 1))), top = Math.max(...h);
  console.log(`wf${wf} pw${String(pw).padStart(3)} co${co} f${f.toFixed(1)} |`, h.map(v => (v - top).toFixed(0).padStart(4)).join(""));
}
