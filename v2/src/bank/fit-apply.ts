// SPDX-License-Identifier: Apache-2.0
/** The parameters the spectrum fit may move on our timbres (tools/bank/fit-bank.ts), and how a fit is applied. */
import type { PartialParams, Timbre } from "../timbre.ts";

interface Field { name: string; min: number; max: number; scale: number; synthOnly?: boolean; get(p: PartialParams): number; set(p: PartialParams, v: number): void }
const f = (name: string, min: number, max: number, get: Field["get"], set: Field["set"], synthOnly = false, scale = 1): Field => ({ name, min, max, scale, synthOnly, get, set });
/** By index (fit.ts stores the index): level, envelope times and levels, release; then the filter (synth partials only). */
export const FIELDS: Field[] = [
  f("level", 0, 100, p => p.tva.level, (p, v) => { p.tva.level = v; }),
  f("attack", 0, 100, p => p.tva.time[0], (p, v) => { p.tva.time[0] = v; }),
  f("t2", 0, 100, p => p.tva.time[1], (p, v) => { p.tva.time[1] = v; }),
  f("t3", 0, 100, p => p.tva.time[2], (p, v) => { p.tva.time[2] = v; }),
  f("t4", 0, 100, p => p.tva.time[3], (p, v) => { p.tva.time[3] = v; }),
  f("l2", 0, 100, p => p.tva.level4[1], (p, v) => { p.tva.level4[1] = v; }),
  f("l3", 0, 100, p => p.tva.level4[2], (p, v) => { p.tva.level4[2] = v; }),
  f("sustain", 0, 100, p => p.tva.level4[3], (p, v) => { p.tva.level4[3] = v; }),
  f("release", 0, 100, p => p.tva.time[4], (p, v) => { p.tva.time[4] = v; }),
  f("cutoff", 0, 100, p => p.tvf.cutoff, (p, v) => { p.tvf.cutoff = v; }, true),
  f("resonance", 0, 30, p => p.tvf.resonance, (p, v) => { p.tvf.resonance = v; }, true, 0.33),
  f("filterEnv", 0, 100, p => p.tvf.envDepth, (p, v) => { p.tvf.envDepth = v; }, true),
  f("filterDecay", 0, 100, p => p.tvf.time[1], (p, v) => { p.tvf.time[1] = v; }, true),
  f("filterSustain", 0, 100, p => p.tvf.level[3], (p, v) => { p.tvf.level[3] = v; }, true),
  /** Coarse pitch, in octave steps only (the fit tries the partial an octave or two away). */
  f("coarse", 0, 96, p => p.wg.coarse, (p, v) => { p.wg.coarse = v; }, false, 12),
];
const clone = (p: PartialParams): PartialParams => ({ wg: { ...p.wg }, pitchEnv: { ...p.pitchEnv, time: [...p.pitchEnv.time], level: [...p.pitchEnv.level] } as PartialParams["pitchEnv"], lfo: { ...p.lfo },
  tvf: { ...p.tvf, time: [...p.tvf.time], level: [...p.tvf.level] } as PartialParams["tvf"], tva: { ...p.tva, time: [...p.tva.time], level4: [...p.tva.level4] } as PartialParams["tva"] });
/** The timbre with a fit's values: [partial, field index, value]. */
export function applyFit(t: Timbre, fx: readonly (readonly [number, number, number])[]): Timbre {
  const partials = t.partials.map(clone) as Timbre["partials"];
  for (const [p, i, v] of fx) FIELDS[i].set(partials[p], Math.round(Math.max(FIELDS[i].min, Math.min(FIELDS[i].max, v))));
  return { ...t, partials };
}
