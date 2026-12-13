/**
 * MTynu64: the Tynu's own synthesizer in the style of the Roland LA machines (MT-32). It uses
 * no ROM and no recorded audio. A patch has up to four partials, heard in two pairs; each pair is summed ("mix") or
 * ring-modulated ("ring"). Each partial is either an oscillator with its own filter, amplitude envelope, vibrato and
 * tremolo, or a short generated attack ("attack": a hammer, breath, pluck…). Attacks are computed by the code below,
 * the same on every host, in place of the PCM attacks an LA machine reads from its ROM. A "noise" partial is white
 * noise (laNoise) through the same filter and envelope: wind, sea, rain, breath and other effects.
 *
 * Times are seconds. Envelopes are points [seconds, value] from the note start, joined by straight lines; the last
 * value holds until the note ends, then the partial fades over its release. Unlike the other waves, an LA note
 * rings past its end for that release, as on the original machines.
 */
export type LaWave = "square" | "pulse" | "triangle" | "sawtooth" | "sine" | "noise" | "attack";
export declare const LA_WAVES: readonly LaWave[];
/** Generated attacks; "drum" plays the LA drum kit piece nearest the note (LA_DRUM_NOTES). */
export type LaAttack = "hammer" | "breath" | "mallet" | "pop" | "click" | "timp" | "hit" | "pluck" | "drum";
export declare const LA_ATTACKS: readonly LaAttack[];
export type LaPair = "mix" | "ring";
/** One envelope point: seconds from the note start, value. */
export type LaPoint = [number, number];
export interface LaPartial {
    wave: LaWave;
    /** wave "attack": which generated attack plays (tuned to the note, except "drum"). */
    attack?: LaAttack;
    /** pulse: duty cycle. */
    duty?: number;
    /** Frequency multiple of the note (inharmonic bells: 2.76, 3.5…), then coarse semitones and fine cents. */
    ratio?: number;
    coarse?: number;
    fine?: number;
    /** Partial level 0–1 (times the note velocity). */
    level: number;
    /**
     * The partial's filter (time-variant filter). The cutoff is `octaves` above the note, or a fixed `hz` (formants);
     * `envelope` adds octaves over time ([seconds, octaves] points, -8..8).
     */
    filter?: {
        type?: "lowpass" | "highpass" | "bandpass";
        octaves?: number;
        hz?: number;
        resonance: number;
        envelope?: LaPoint[];
    };
    /** Amplitude envelope ([seconds, level 0–1] points) and release seconds. Without it the partial holds at its level. */
    amp?: {
        envelope: LaPoint[];
        release: number;
    };
    /** depth in semitones, reached 0.4 s after delay. */
    vibrato?: {
        rate: number;
        depth: number;
        delay?: number;
    };
    /** Amplitude tremolo: depth 0–1. */
    tremolo?: {
        rate: number;
        depth: number;
    };
}
export interface LaPatch {
    /** How partials 1+2 and 3+4 combine: summed (default) or ring-modulated. */
    pairs?: [LaPair, LaPair];
    /** Gain of a ring-modulated pair (default 2). */
    ringGain?: number;
    partials: LaPartial[];
}
export declare const LA_LIMITS: {
    readonly partials: 4;
    readonly points: 8;
    readonly time: {
        readonly min: 0;
        readonly max: 10;
    };
    readonly level: {
        readonly min: 0;
        readonly max: 1;
    };
    readonly duty: {
        readonly min: 0.05;
        readonly max: 0.95;
    };
    readonly ratio: {
        readonly min: 0.25;
        readonly max: 16;
    };
    readonly coarse: {
        readonly min: -48;
        readonly max: 48;
    };
    readonly fine: {
        readonly min: -100;
        readonly max: 100;
    };
    readonly octaves: {
        readonly min: -8;
        readonly max: 8;
    };
    readonly hz: {
        readonly min: 20;
        readonly max: 20000;
    };
    readonly resonance: {
        readonly min: 0.1;
        readonly max: 30;
    };
    readonly release: {
        readonly min: 0;
        readonly max: 5;
    };
    readonly vibratoRate: {
        readonly min: 0;
        readonly max: 20;
    };
    readonly vibratoDepth: {
        readonly min: 0;
        readonly max: 2;
    };
    readonly vibratoDelay: {
        readonly min: 0;
        readonly max: 5;
    };
    readonly tremoloRate: {
        readonly min: 0;
        readonly max: 20;
    };
    readonly tremoloDepth: {
        readonly min: 0;
        readonly max: 1;
    };
    readonly ringGain: {
        readonly min: 0;
        readonly max: 8;
    };
};
/** Notes of the LA drum kit (attack "drum"): the whole General MIDI drum map, 35 to 81. */
export declare const LA_DRUM_NOTES: readonly number[];
/**
 * The machine's output stage, put after every song that plays LA voices: two gentle lowpasses (the old DAC filter)
 * and a soft saturation stepped to an 11-bit converter. It is part of the MTynu64 sound the user approved by ear.
 */
export declare const LA_CHARACTER: {
    readonly cutoff: 13500;
    readonly resonance: 0.6;
    readonly bits: 11;
    readonly drive: 1.15;
};
/** Problems of an LA patch, each prefixed with label (empty when valid). */
export declare function validateLaPatch(value: unknown, label?: string): string[];
/** Value of an envelope at `time` (seconds from the note start): linear between points, held after the last. */
export declare function laEnvelopeAt(points: readonly LaPoint[], time: number): number;
/** Sources a note of the patch starts (oscillators, attack players, vibrato and tremolo LFOs): its cost against the voice limit. */
export declare const laSources: (patch: LaPatch) => number;
/** The longest release of the patch's partials: how long a note rings past its end. */
export declare const laRelease: (patch: LaPatch) => number;
/** White noise for "noise" partials: two seconds at `rate`, looped; the same on every host (seeded). */
export declare function laNoise(rate: number): Float32Array;
/** The drum kit piece a note plays: its own, or the nearest one. */
export declare const laDrumNote: (midi: number) => number;
/**
 * Renders a generated attack for a note (or, for "drum", the kit piece nearest the note) at `rate` samples per second,
 * normalized to a 0.9 peak. Pure and deterministic: hosts cache it by kind, note and rate.
 */
export declare function renderLaAttack(kind: LaAttack, midi: number, rate: number): Float32Array;
/** One piece of the LA drum kit (a note of LA_DRUM_NOTES), generated: kicks, rim, snares, clap, hi-hats, toms, cymbals, and the Latin and orchestral percussion of the drum map. */
export declare function renderLaDrum(note: number, rate: number): Float32Array;
/** The output stage's transfer curve (LA_CHARACTER): soft saturation stepped to `bits`. */
export declare function laCharacterCurve(bits?: number, size?: number): Float32Array;
