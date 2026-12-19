import { play, rmsCurve, db, harmonic, RATE } from "./probe.mjs";
import fs from "node:fs";
const base = { co: 100, kf: 11 }, out = JSON.parse(fs.readFileSync("calib.json"));
// Instantaneous pitch (semitones vs C4) from interpolated zero crossings.
function pitchTrack(x, from, to) { const pts = []; let last = -1; for (let i = Math.floor(from * RATE) + 1; i < to * RATE; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - 1 + x[i - 1] / (x[i - 1] - x[i]); if (last >= 0) pts.push([t / RATE, 12 * Math.log2(RATE / (t - last) / 261.63)]); last = t; } return pts; }
// LFO: smooth the pitch track, count cycles of the vibrato with hysteresis.
out.lfo = {};
for (const [r, d] of [[10, 50], [30, 50], [50, 50], [70, 50], [90, 50], [100, 50], [50, 10], [50, 25], [50, 100]]) {
  const x = play({ partials: [{ ...base, lfor: r, lfod: d }] }, { hold: 4, tail: 0.05 }), p = pitchTrack(x, 1, 4);
  const sm = p.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(p.length, i + 3); let s = 0; for (let j = a; j < b; j++) s += p[j][1]; return [p[i][0], s / (b - a)]; });
  const v = sm.map(q => q[1]), mx = Math.max(...v), mn = Math.min(...v), mid = (mx + mn) / 2, h = (mx - mn) / 4; let up = false, n = 0, t0 = -1, t1 = -1;
  for (const [t, s] of sm) { if (!up && s > mid + h) { up = true; n++; if (t0 < 0) t0 = t; t1 = t; } else if (up && s < mid - h) up = false; }
  out.lfo[`r${r} d${d}`] = { hz: n > 1 ? +((n - 1) / (t1 - t0)).toFixed(2) : 0, semitones: +((mx - mn) / 2).toFixed(3) };
}
// TVA bias: bias point above C4 (64 + 60 - 33 = 91) at level 0 and 6; notes C4, C5, C6.
out.tvaBias = {};
for (const bl1 of [0, 3, 6, 9]) out.tvaBias[bl1] = [60, 72, 84].map(note => { const x = play({ partials: [{ ...base, bp1: 91, bl1 }] }, { note, hold: 0.5, tail: 0.05 }); const r = rmsCurve(x, 640); return +db(r.slice(8, 20).reduce((a, b) => a + b) / 12).toFixed(1); });
// TVF envelope time: co 30, ed 100, attack et[0]=T to level 100: time until h2 reaches -6 dB of its final level.
out.tvfAttack = {};
for (const T of [30, 50, 70]) {
  const hold = 3, x = play({ partials: [{ ...base, wf: 1, co: 30, ed: 100, fet: [T, 0, 0, 0, 0], fel: [100, 100, 100, 100] }] }, { hold, tail: 0.05 });
  const steps = []; for (let s = 0.0; s < hold - 0.1; s += 0.02) steps.push(db(harmonic(x, 261.63, 2, s, 0.02)));
  const fin = steps[steps.length - 1]; out.tvfAttack[T] = +(steps.findIndex(v => v >= fin - 6) * 0.02).toFixed(3);
}
// Pitch envelope time: depth 5 (±1.56 st), from level 100 to 50 in t[0]=T: time to fall to +0.2 st.
out.pitchEnvTime = {};
for (const T of [30, 50, 70]) {
  const x = play({ partials: [{ ...base, ped: 5, pet: [T, 0, 0, 0], pel: [100, 50, 50, 50, 50] }] }, { hold: 3, tail: 0.05 }), p = pitchTrack(x, 0.06, 3);
  const i = p.findIndex(q => q[1] < 0.2); out.pitchEnvTime[T] = i < 0 ? -1 : +(p[i][0] - 0.05).toFixed(3);
}
fs.writeFileSync("calib.json", JSON.stringify(out, null, 1));
for (const k of ["lfo", "tvaBias", "tvfAttack", "pitchEnvTime"]) console.log(k, JSON.stringify(out[k]));
