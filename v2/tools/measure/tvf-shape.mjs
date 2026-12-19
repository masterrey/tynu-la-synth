// TVF shape on the reference: saw at C4, harmonic levels (dB, relative to the open filter) for each cutoff, and the
// equivalent cutoff for each envelope depth / velocity sensitivity. Numbers only -> tvf-shape.json.
import fs from "node:fs";
import { play, freq, harmonic, db } from "./probe.mjs";
const K = 40, prof = p => { const x = play({ partials: [{ wf: 1, kf: 11, ...p }] }, { note: 60, hold: 1, tail: 0.05 }), f = freq(x); return Array.from({ length: K }, (_, k) => db(harmonic(x, f, k + 1, 0.4, 0.5))); };
const open = prof({ co: 100 }), rel = p => prof(p).map((v, k) => +(v - open[k]).toFixed(1));
const out = { open: open.map(v => +v.toFixed(1)), co: {}, ed: {}, evs: {}, re: {} };
for (let co = 0; co <= 100; co += 5) { out.co[co] = rel({ co }); console.log("co", co, out.co[co].slice(0, 16).join(" ")); }
for (const ed of [10, 25, 50, 75, 100]) for (const co of [20, 50]) { out.ed[`${co}/${ed}`] = rel({ co, ed, fel: [100, 100, 100, 100] }); }
for (const vel of [40, 100, 127]) for (const evs of [0, 50, 100]) { const x = play({ partials: [{ wf: 1, kf: 11, co: 20, ed: 60, evs, fel: [100, 100, 100, 100] }] }, { note: 60, velocity: vel, hold: 1, tail: 0.05 }), f = freq(x); out.evs[`${vel}/${evs}`] = Array.from({ length: K }, (_, k) => +(db(harmonic(x, f, k + 1, 0.4, 0.5)) - open[k]).toFixed(1)); }
for (const re of [0, 10, 20, 30]) out.re[re] = rel({ co: 60, re });
fs.writeFileSync(new URL("./tvf-shape.json", import.meta.url), JSON.stringify(out));
