// Ring modulation on the reference: two soft partials a fifth apart (C4, G4), measure components.
import { play, harmonic, db } from "./probe.mjs";
const fA = 261.63, fB = 261.63 * 2 ** (7 / 12);
const comps = { A: fA, B: fB, "B-A": fB - fA, "A+B": fA + fB, "2A": 2 * fA, "3A": 3 * fA, "2B": 2 * fB, "3B": 3 * fB, "B+2A": fB + 2 * fA, "2B-A": 2*fB - fA };
const pa = { wf: 0, co: 40 }, pb = { wf: 0, co: 40, pc: 43 };
const run = (label, t) => { const x = play(t, { note: 60, hold: 1, tail: 0.1 }); console.log(label.padEnd(18), Object.entries(comps).map(([k, f]) => `${k} ${db(harmonic(x, f, 1)).toFixed(0)}`).join(" | ")); };
run("A alone", { s12: 0, mute: 1, partials: [pa, pb] });
run("B alone", { s12: 0, mute: 2, partials: [pa, pb] });
for (const s of [0, 1, 9, 7]) run(`struct ${s}`, { s12: s, mute: 3, partials: [pa, pb] });
// level dependence: B at lower TVA level
run("s1, B lv 70", { s12: 1, mute: 3, partials: [pa, { ...pb, lv: 70 }] });
run("s1, A lv 70", { s12: 1, mute: 3, partials: [{ ...pa, lv: 70 }, pb] });
run("s9, B lv 70", { s12: 9, mute: 3, partials: [pa, { ...pb, lv: 70 }] });
