// SPDX-License-Identifier: Apache-2.0
/**
 * The MT-32 timbre format, read and written byte for byte: what games send by SysEx (docs/ESTUDO.md §3).
 * The layout follows the MT-32 owner's manual; this is our own code.
 */

export interface WG { coarse: number; fine: number; keyfollow: number; bender: number; waveform: number; pcmWave: number; pulseWidth: number; pulseVelo: number }
export interface PitchEnv { depth: number; velo: number; timeKeyfollow: number; time: [number, number, number, number]; level: [number, number, number, number, number] }
export interface LFO { rate: number; depth: number; modSens: number }
export interface TVF { cutoff: number; resonance: number; keyfollow: number; biasPoint: number; biasLevel: number; envDepth: number; envVelo: number; envDepthKeyfollow: number; envTimeKeyfollow: number; time: [number, number, number, number, number]; level: [number, number, number, number] }
export interface TVA { level: number; velo: number; biasPoint1: number; biasLevel1: number; biasPoint2: number; biasLevel2: number; envTimeKeyfollow: number; envTimeVelo: number; time: [number, number, number, number, number]; level4: [number, number, number, number] }
export interface PartialParams { wg: WG; pitchEnv: PitchEnv; lfo: LFO; tvf: TVF; tva: TVA }
export interface Timbre { name: string; structure12: number; structure34: number; partialMask: number; noSustain: boolean; partials: [PartialParams, PartialParams, PartialParams, PartialParams] }

export const TIMBRE_BYTES = 246, PARTIAL_BYTES = 58;

/** Highest value of each byte of a partial (owner's manual parameter ranges). */
const PARTIAL_MAX = [96, 100, 16, 1, 1, 127, 100, 14, 10, 3, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 30, 14, 127, 14, 100, 100, 4, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 127, 12, 127, 12, 4, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100];
/** Structures 1-13: which partial of a pair is PCM (bit 1 = first, bit 0 = second) and how the pair combines. */
export const STRUCTURE_PCM = [0, 0, 2, 2, 1, 3, 3, 0, 3, 0, 2, 1, 3];
export const STRUCTURE_MIX: readonly ("mix" | "ringMix" | "ring" | "stereo")[] = ["mix", "ringMix", "mix", "ringMix", "ringMix", "mix", "ringMix", "stereo", "stereo", "ring", "ring", "ring", "ring"];

function parsePartial(b: ArrayLike<number>, o: number): PartialParams {
  const v = (i: number) => Math.min(b[o + i]! & 0x7f, PARTIAL_MAX[i]!);
  return {
    wg: { coarse: v(0), fine: v(1), keyfollow: v(2), bender: v(3), waveform: v(4), pcmWave: v(5), pulseWidth: v(6), pulseVelo: v(7) },
    pitchEnv: { depth: v(8), velo: v(9), timeKeyfollow: v(10), time: [v(11), v(12), v(13), v(14)], level: [v(15), v(16), v(17), v(18), v(19)] },
    lfo: { rate: v(20), depth: v(21), modSens: v(22) },
    tvf: { cutoff: v(23), resonance: v(24), keyfollow: v(25), biasPoint: v(26), biasLevel: v(27), envDepth: v(28), envVelo: v(29), envDepthKeyfollow: v(30), envTimeKeyfollow: v(31), time: [v(32), v(33), v(34), v(35), v(36)], level: [v(37), v(38), v(39), v(40)] },
    tva: { level: v(41), velo: v(42), biasPoint1: v(43), biasLevel1: v(44), biasPoint2: v(45), biasLevel2: v(46), envTimeKeyfollow: v(47), envTimeVelo: v(48), time: [v(49), v(50), v(51), v(52), v(53)], level4: [v(54), v(55), v(56), v(57)] },
  };
}

function partialBytes(p: PartialParams): number[] {
  const { wg, pitchEnv: pe, lfo, tvf, tva } = p;
  return [wg.coarse, wg.fine, wg.keyfollow, wg.bender, wg.waveform, wg.pcmWave, wg.pulseWidth, wg.pulseVelo,
    pe.depth, pe.velo, pe.timeKeyfollow, ...pe.time, ...pe.level, lfo.rate, lfo.depth, lfo.modSens,
    tvf.cutoff, tvf.resonance, tvf.keyfollow, tvf.biasPoint, tvf.biasLevel, tvf.envDepth, tvf.envVelo, tvf.envDepthKeyfollow, tvf.envTimeKeyfollow, ...tvf.time, ...tvf.level,
    tva.level, tva.velo, tva.biasPoint1, tva.biasLevel1, tva.biasPoint2, tva.biasLevel2, tva.envTimeKeyfollow, tva.envTimeVelo, ...tva.time, ...tva.level4];
}

/** Reads a 246-byte timbre (values past a parameter's range are clamped, as a sound module would). */
export function parseTimbre(b: ArrayLike<number>): Timbre {
  if (b.length < TIMBRE_BYTES) throw new Error(`a timbre is ${TIMBRE_BYTES} bytes, got ${b.length}`);
  let name = ""; for (let i = 0; i < 10; i++) name += String.fromCharCode(b[i]! & 0x7f);
  return {
    name: name.trimEnd(), structure12: Math.min(b[10]! & 0x7f, 12), structure34: Math.min(b[11]! & 0x7f, 12), partialMask: b[12]! & 0x0f, noSustain: (b[13]! & 1) === 1,
    partials: [0, 1, 2, 3].map(i => parsePartial(b, 14 + i * PARTIAL_BYTES)) as Timbre["partials"],
  };
}

export function timbreBytes(t: Timbre): number[] {
  const name = [...t.name.padEnd(10).slice(0, 10)].map(c => c.charCodeAt(0) & 0x7f);
  return [...name, t.structure12, t.structure34, t.partialMask, t.noSustain ? 1 : 0, ...t.partials.flatMap(partialBytes)];
}

/** A plain partial to start a design from: a held square at the note's pitch, no modulation, nothing biased. */
export function basicPartial(): PartialParams {
  return {
    wg: { coarse: 36, fine: 50, keyfollow: 11, bender: 1, waveform: 0, pcmWave: 0, pulseWidth: 0, pulseVelo: 7 },
    pitchEnv: { depth: 0, velo: 0, timeKeyfollow: 0, time: [0, 0, 0, 0], level: [50, 50, 50, 50, 50] },
    lfo: { rate: 0, depth: 0, modSens: 0 },
    tvf: { cutoff: 100, resonance: 0, keyfollow: 11, biasPoint: 64, biasLevel: 7, envDepth: 0, envVelo: 0, envDepthKeyfollow: 0, envTimeKeyfollow: 0, time: [0, 0, 0, 0, 0], level: [100, 100, 100, 100] },
    tva: { level: 100, velo: 50, biasPoint1: 64, biasLevel1: 12, biasPoint2: 64, biasLevel2: 12, envTimeKeyfollow: 0, envTimeVelo: 0, time: [0, 0, 0, 0, 0], level4: [100, 100, 100, 100] },
  };
}
