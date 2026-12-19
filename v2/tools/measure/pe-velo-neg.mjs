// Pitch-envelope velocity on the lower side (L below 50): static offset in semitones by velocity (numbers only).
import { play } from "./probe.mjs";
import { freqAt } from "./pitch-env.mjs";
const base = { wf: 0, co: 40, pc: 60, et: [0, 0, 0, 0, 0], el: [100, 100, 100, 100] }, semis = f => 12 * Math.log2(f / 1046.5);
for (const L of [0, 25, 75, 100]) for (const vs of [0, 3]) console.log(`L${L} vs${vs}`, [30, 64, 100, 127].map(v => semis(freqAt(play({ partials: [{ ...base, ped: 5, pevs: vs, pel: [L, L, L, L, L] }] }, { velocity: v, hold: 0.5, tail: 0.02 }), 0.25)).toFixed(2)).join(" "));
