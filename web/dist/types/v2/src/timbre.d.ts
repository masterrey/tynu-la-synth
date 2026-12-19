/**
 * The MT-32 timbre format, read and written byte for byte: what games send by SysEx (docs/ESTUDO.md §3).
 * The layout follows the MT-32 owner's manual; this is our own code.
 */
export interface WG {
    coarse: number;
    fine: number;
    keyfollow: number;
    bender: number;
    waveform: number;
    pcmWave: number;
    pulseWidth: number;
    pulseVelo: number;
}
export interface PitchEnv {
    depth: number;
    velo: number;
    timeKeyfollow: number;
    time: [number, number, number, number];
    level: [number, number, number, number, number];
}
export interface LFO {
    rate: number;
    depth: number;
    modSens: number;
}
export interface TVF {
    cutoff: number;
    resonance: number;
    keyfollow: number;
    biasPoint: number;
    biasLevel: number;
    envDepth: number;
    envVelo: number;
    envDepthKeyfollow: number;
    envTimeKeyfollow: number;
    time: [number, number, number, number, number];
    level: [number, number, number, number];
}
export interface TVA {
    level: number;
    velo: number;
    biasPoint1: number;
    biasLevel1: number;
    biasPoint2: number;
    biasLevel2: number;
    envTimeKeyfollow: number;
    envTimeVelo: number;
    time: [number, number, number, number, number];
    level4: [number, number, number, number];
}
export interface PartialParams {
    wg: WG;
    pitchEnv: PitchEnv;
    lfo: LFO;
    tvf: TVF;
    tva: TVA;
}
export interface Timbre {
    name: string;
    structure12: number;
    structure34: number;
    partialMask: number;
    noSustain: boolean;
    partials: [PartialParams, PartialParams, PartialParams, PartialParams];
}
export declare const TIMBRE_BYTES = 246, PARTIAL_BYTES = 58;
/** Structures 1-13: which partial of a pair is PCM (bit 1 = first, bit 0 = second) and how the pair combines. */
export declare const STRUCTURE_PCM: number[];
export declare const STRUCTURE_MIX: readonly ("mix" | "ringMix" | "ring" | "stereo")[];
/** Reads a 246-byte timbre (values past a parameter's range are clamped, as a sound module would). */
export declare function parseTimbre(b: ArrayLike<number>): Timbre;
export declare function timbreBytes(t: Timbre): number[];
/** A plain partial to start a design from: a held square at the note's pitch, no modulation, nothing biased. */
export declare function basicPartial(): PartialParams;
