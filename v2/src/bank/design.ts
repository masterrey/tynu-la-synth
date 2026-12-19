// SPDX-License-Identifier: Apache-2.0
/**
 * Designing timbres in plain units (seconds, semitones, envelope levels) and writing them as the 246-byte format.
 * The conversions invert the engine's own measured curves (voice.ts: TIME, RELEASE, LEVEL_DB), so a design says how
 * it should sound and the bytes follow. Our bank (bank.ts) is written with it; nothing here comes from a factory timbre.
 */
import { basicPartial, timbreBytes, STRUCTURE_PCM, type PartialParams, type Timbre } from "../timbre.ts";
import { TIME, RELEASE, LEVEL_DB } from "../voice.ts";

const inv = (table: [number, number][], secs: number) => {
  if (secs <= table[0][1]) return table[0][0];
  for (let i = 1; i < table.length; i++) if (secs <= table[i][1]) { const [u0, s0] = table[i - 1], [u1, s1] = table[i]; return Math.round(u0 + (u1 - u0) * Math.log(secs / s0) / Math.log(s1 / s0)); }
  return table[table.length - 1][0];
};
/** Seconds of an envelope segment to its time value (0–100). */
export const segTime = (secs: number) => inv(TIME, secs);
/** Seconds of a release to its time value (0–100). */
export const relTime = (secs: number) => inv(RELEASE, secs);

/** An envelope: up to 4 [seconds, level 0–100] points from silence (or from `start`), the last held while the key is down
 *  (a level of 0 there fades the note out while held), and the release in seconds. */
export interface Env { pts: [number, number][]; rel: number }
const four = (pts: [number, number][]): [number, number][] => { const p = pts.slice(0, 4); while (p.length < 4) p.push([0, p[p.length - 1]?.[1] ?? 100]); return p; };

export interface PartialSpec {
  /** "saw", "square", or a PCM wave number (the pack's sample for it). */
  wave: "saw" | "square" | number;
  /** Pitch: semitones and cents from the note; `kf` the keyfollow index (11 = follows the keys, 0-14). */
  semis?: number; cents?: number; kf?: number; bender?: boolean;
  /** Pulse width 0–100 on a square (0 = square, 100 narrowest), and how much velocity narrows it (0–14). */
  pw?: number; pwVelo?: number;
  /** TVA: level 0–100, velocity sensitivity 50 none .. 100 full, envelope; `bias` lowers the level away from a key. */
  level?: number; velo?: number; amp?: Env; timeKf?: number; bias?: { key: number; above: boolean; amount: number };
  /** TVF (synth partials only): cutoff 0–100, resonance 0–30, keyfollow index (0–14), envelope depth 0–100 and shape. */
  cutoff?: number; res?: number; tkf?: number; fenv?: Env & { depth: number; velo?: number };
  /** Pitch envelope: depth 0–10, levels 0–100 around 50, from `start`. */
  pitch?: { depth: number; start: number; pts: [number, number][]; rel?: number };
  /** Vibrato: LFO rate 0–100 and depth 0–100 (it waits for the pitch envelope's first three times). */
  vib?: { rate: number; depth: number };
}

export function partial(s: PartialSpec): PartialParams {
  const p = basicPartial(), pcm = typeof s.wave === "number";
  p.wg.coarse = 36 + (s.semis ?? 0); p.wg.fine = 50 + Math.round(s.cents ?? 0); p.wg.keyfollow = s.kf ?? 11; p.wg.bender = s.bender === false ? 0 : 1;
  if (pcm) p.wg.pcmWave = s.wave as number; else { p.wg.waveform = s.wave === "saw" ? 1 : 0; p.wg.pulseWidth = s.pw ?? 0; p.wg.pulseVelo = s.pwVelo ?? 7; }
  p.tva.level = s.level ?? 100; p.tva.velo = s.velo ?? 70;
  const amp = s.amp ?? { pts: [[0.003, 100]], rel: 0.2 }, a = four(amp.pts);
  p.tva.time = [...a.map(([t]) => segTime(t)), relTime(amp.rel)] as PartialParams["tva"]["time"]; p.tva.level4 = a.map(([, l]) => l) as PartialParams["tva"]["level4"];
  p.tva.envTimeKeyfollow = s.timeKf ?? 0;
  if (s.bias) { p.tva.biasPoint1 = (s.bias.above ? 64 : 0) + Math.max(0, Math.min(63, s.bias.key - 33)); p.tva.biasLevel1 = Math.max(0, Math.min(12, 12 - s.bias.amount)); }
  if (!pcm) {
    p.tvf.cutoff = s.cutoff ?? 100; p.tvf.resonance = s.res ?? 0; p.tvf.keyfollow = s.tkf ?? 11;
    if (s.fenv) { const f = four(s.fenv.pts); p.tvf.envDepth = s.fenv.depth; p.tvf.envVelo = s.fenv.velo ?? 0;
      p.tvf.time = [...f.map(([t]) => segTime(t)), relTime(s.fenv.rel)] as PartialParams["tvf"]["time"]; p.tvf.level = f.map(([, l]) => l) as PartialParams["tvf"]["level"]; }
  }
  if (s.pitch) { const q = s.pitch.pts.slice(0, 3); while (q.length < 3) q.push([0, q[q.length - 1]?.[1] ?? 50]);
    p.pitchEnv.depth = s.pitch.depth; p.pitchEnv.time = [...q.map(([t]) => segTime(t)), segTime(s.pitch.rel ?? 0.1)] as PartialParams["pitchEnv"]["time"];
    p.pitchEnv.level = [s.pitch.start, ...q.map(([, l]) => l), 50] as PartialParams["pitchEnv"]["level"]; }
  if (s.vib) { p.lfo.rate = s.vib.rate; p.lfo.depth = s.vib.depth; }
  return p;
}

/** Structures (0-based, as in the bytes) by what the pair is: [first partial, second partial] and how they combine. */
export const S = { synth: 0, synthRing: 1, pcmSynth: 2, pcmSynthRing: 3, synthPcm: 4, pcmPcm: 5, pcmPcmRing: 6, synthStereo: 7, pcmStereo: 8 } as const;

/** A timbre: two pairs (structure and up to two partials each; null leaves a partial off). */
export function timbre(name: string, pair12: [number, PartialSpec | null, PartialSpec | null], pair34: [number, PartialSpec | null, PartialSpec | null] = [S.synth, null, null], noSustain = false): Timbre {
  const specs = [pair12[1], pair12[2], pair34[1], pair34[2]];
  specs.forEach((sp, i) => { const st = i < 2 ? pair12[0] : pair34[0], pcm = ((STRUCTURE_PCM[st] >> (1 - (i & 1))) & 1) === 1;
    if (sp && pcm !== (typeof sp.wave === "number")) throw new Error(`${name}: partial ${i + 1} is ${typeof sp.wave === "number" ? "PCM" : "synth"} but structure ${st + 1} wants ${pcm ? "PCM" : "synth"}`); });
  return { name, structure12: pair12[0], structure34: pair34[0], noSustain, partialMask: specs.reduce((m, s, i) => m | (s ? 1 << i : 0), 0),
    partials: specs.map(s => s ? partial(s) : basicPartial()) as Timbre["partials"] };
}
export const bytesOf = (t: Timbre) => timbreBytes(t);

/** The timbre `db` louder or softer: every partial's TVA level moves along the measured level curve (at most 100, so a
 *  timbre already at full level cannot go up; the shortfall is returned with it). */
export function withLevel(t: Timbre, db: number): { t: Timbre; short: number } {
  const toDb = (l: number) => { if (l <= 10) return -46.3 + 20 * Math.log10(Math.max(l, 0.01) / 10); for (let i = 1; i < LEVEL_DB.length; i++) if (l <= LEVEL_DB[i][0]) { const [a, x] = LEVEL_DB[i - 1], [b, y] = LEVEL_DB[i]; return x + (y - x) * (l - a) / (b - a); } return 0; };
  const toLevel = (d: number) => { if (d >= 0) return 100; if (d <= -46.3) return Math.max(1, Math.round(10 * 10 ** ((d + 46.3) / 20))); for (let i = 1; i < LEVEL_DB.length; i++) if (d <= LEVEL_DB[i][1]) { const [a, x] = LEVEL_DB[i - 1], [b, y] = LEVEL_DB[i]; return Math.round(a + (b - a) * (d - x) / (y - x)); } return 100; };
  let short = 0;
  const partials = t.partials.map((p, i) => { if (!((t.partialMask >> i) & 1)) return p; const want = toDb(p.tva.level) + db; short = Math.max(short, want); return { ...p, tva: { ...p.tva, level: toLevel(want) } }; }) as Timbre["partials"];
  return { t: { ...t, partials }, short: Math.max(0, short) };
}

/** The timbre with its first pair played twice, the copy `cents` higher: about 6 dB louder and a little wider, for a
 *  sound whose role is louder than one pair reaches (only when the second pair is free). */
export function doubled(t: Timbre, cents = 4): Timbre {
  if (t.partialMask & 0b1100) return t;
  const copy = (i: number) => ({ ...t.partials[i], wg: { ...t.partials[i].wg, fine: Math.min(100, t.partials[i].wg.fine + cents) } });
  return { ...t, structure34: t.structure12, partialMask: t.partialMask | (t.partialMask << 2), partials: [t.partials[0], t.partials[1], copy(0), copy(1)] };
}
