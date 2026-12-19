// Pitch of each PCM wave played at C4: lowest spectral peak within 20 dB of the strongest, as a ratio to 261.63 Hz.
import fs from "node:fs";
import { play, RATE } from "./probe.mjs";
function low(x, at) { const N = 8192, a = Math.floor(at * RATE), mag = []; for (let k = 4; k < 700; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * k * i / N); im += v * Math.sin(2 * Math.PI * k * i / N); } mag.push(Math.hypot(re, im)); }
  const top = Math.max(...mag); if (top < 1e-3) return 0; const i = mag.findIndex((m, j) => m > top * 0.1 && m >= (mag[j - 1] ?? 0) && m >= (mag[j + 1] ?? 0)); return (i + 4) * RATE / N; }
const s = JSON.parse(fs.readFileSync(new URL("./pcm-survey.json", import.meta.url))), out = {};
for (let w = 0; w < 128; w++) { const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 0.5, tail: 0.05 }); const f = low(x, 0.02); out[w] = f ? +(f / 261.63).toFixed(3) : 0; if (f) console.log(w, f.toFixed(1), out[w], "per", s[w].per.join("/")); }
fs.writeFileSync(new URL("./pcm-pitch.json", import.meta.url), JSON.stringify(out));
