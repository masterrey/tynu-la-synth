import { play, rmsCurve, db, harmonic, freq, RATE } from "./probe.mjs";
import fs from "node:fs";
const base = { co: 100, kf: 11 }, out = JSON.parse(fs.readFileSync("calib.json"));
const reach = (r, from, target, step) => { for (let i = from; i < r.length; i++) if (r[i] <= target) return +((i - from) * step / RATE).toFixed(4); return -1; };
// Decay: 100 -> 0 in et[1] after an instant attack. Time to fall 20 dB.
out.decay = {};
for (const T of [10, 30, 50, 60, 70, 80, 90]) {
  const hold = T >= 80 ? 14 : 5, x = play({ partials: [{ ...base, et: [0, T, 0, 0, 0], el: [100, 0, 0, 0] }] }, { hold, tail: 0.05 });
  const r = rmsCurve(x, 64), top = Math.max(...r.slice(0, 20)); out.decay[T] = reach(r, r.indexOf(top), top / 10, 64);
}
// Release: held at 100, release et[4]. Time to fall 20 dB after note off.
out.release = {};
for (const T of [0, 10, 30, 50, 60, 70, 80, 90]) {
  const x = play({ partials: [{ ...base, et: [0, 0, 0, 0, T] }] }, { hold: 0.5, tail: T >= 80 ? 14 : 5 });
  const r = rmsCurve(x, 64), off = Math.floor(0.5 * RATE / 64), top = r[off - 2]; out.release[T] = reach(r, off, top / 10, 64);
}
// TVF envelope: co 50, depth ed, env levels 100 held: how much brighter (h2, h4 relative to h1).
out.tvfEnvDepth = {};
for (const ed of [0, 25, 50, 75, 100]) {
  const x = play({ partials: [{ ...base, wf: 1, co: 50, ed, fet: [0, 0, 0, 0, 0], fel: [100, 100, 100, 100] }] }, { hold: 0.8, tail: 0.05 }), f = 261.63;
  out.tvfEnvDepth[ed] = [1, 2, 4, 8].map(k => +db(harmonic(x, f, k, 0.2, 0.5)).toFixed(1));
}
// Resonance at co 70: harmonic levels.
out.resonance = {};
for (const re of [0, 10, 20, 30]) {
  const x = play({ partials: [{ ...base, wf: 1, co: 70, re }] }, { hold: 0.8, tail: 0.05 });
  out.resonance[re] = [1, 2, 3, 4, 6, 8].map(k => +db(harmonic(x, 261.63, k, 0.2, 0.5)).toFixed(1));
}
// Pitch envelope: depth d (0-10), level l[0] (0-100, 50 = none) held for a long time: pitch in semitones.
out.pitchEnv = {};
for (const d of [1, 3, 5, 10]) for (const l of [100, 75, 0]) {
  const x = play({ partials: [{ ...base, ped: d, pet: [100, 100, 100, 100], pel: [l, l, l, l, l] }] }, { hold: 0.8, tail: 0.05 });
  const f = freq(x, 0.2, 0.7); out.pitchEnv[`d${d} l${l}`] = +(12 * Math.log2(f / 261.63)).toFixed(2);
}
// LFO: rate r, depth d; measure vibrato rate (Hz) and depth (semitones) from zero-crossing periods.
out.lfo = {};
for (const [r, d] of [[20, 50], [50, 50], [80, 50], [100, 50], [50, 25], [50, 100]]) {
  const x = play({ partials: [{ ...base, lfor: r, lfod: d }] }, { hold: 3, tail: 0.05 }), per = []; let last = -1;
  for (let i = RATE; i < 3 * RATE; i++) if (x[i - 1] < 0 && x[i] >= 0) { if (last >= 0) per.push(RATE / (i - last)); last = i; }
  const st = per.map(f => 12 * Math.log2(f / 261.63)), mx = Math.max(...st), mn = Math.min(...st);
  let cross = 0; const mid = (mx + mn) / 2; for (let i = 1; i < st.length; i++) if (st[i - 1] < mid && st[i] >= mid) cross++;
  out.lfo[`r${r} d${d}`] = { hz: +(cross / 2).toFixed(2), semitones: +((mx - mn) / 2).toFixed(3) };
}
fs.writeFileSync("calib.json", JSON.stringify(out, null, 1));
for (const k of ["decay", "release", "tvfEnvDepth", "resonance", "pitchEnv", "lfo"]) console.log(k, JSON.stringify(out[k]));
