// Saw octave drop vs width and pitch: f/2 level re f (dB). Numbers only.
import { play, harmonic, db } from "./probe.mjs";
const notes = [48, 54, 60, 66, 72, 78, 84];
console.log("pw  \\ Hz " + notes.map(n => (261.63 * 2 ** ((n - 60) / 12)).toFixed(0).padStart(7)).join(""));
for (const pw of [55, 60, 65, 70, 80, 90, 100]) { const row = [];
  for (const note of notes) { const f = 261.63 * 2 ** ((note - 60) / 12), x = play({ partials: [{ wf: 1, pw, pwvs: 7, co: 100 }] }, { note, hold: 0.8, tail: 0.05 }); row.push((db(harmonic(x, f / 2, 1, 0.3, 0.4)) - db(harmonic(x, f, 1, 0.3, 0.4))).toFixed(1).padStart(7)); }
  console.log(`pw${pw}     ` + row.join("")); }
