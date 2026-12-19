// One-shot waves (gone before 2 s): level every 10 ms over the first 1.2 s at C4, dB re the wave's top -> pcm-shortenv.json.
// The survey has 6 points; between 0.2 and 0.5 s it cannot show where a wave ends. Numbers only.
import fs from "node:fs";
import { play, db, RATE } from "./probe.mjs";
const s = JSON.parse(fs.readFileSync(new URL("./pcm-survey.json", import.meta.url))), out = {};
for (let w = 0; w < 128; w++) { if (!(s[w].life > 0 && s[w].life < 1.9)) continue;
  const x = play({ s12: 2, mute: 1, partials: [{ pcm: w }] }, { hold: 1.2, tail: 0.02 }), W = RATE / 100;
  out[w] = Array.from({ length: 120 }, (_, i) => { let q = 0; for (let j = 0; j < W; j++) q += x[i * W + j] ** 2; return Math.round(Math.max(-60, db(Math.sqrt(q / W)) - s[w].top)); }); }
fs.writeFileSync(new URL("./pcm-shortenv.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "waves; 23:", out[23].slice(0, 40).join(" "));
