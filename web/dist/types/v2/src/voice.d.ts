import { type Timbre } from "./timbre.ts";
/** Calibration knobs (spike): cutoff offset in units and the saw's spectral slope. */
/** The MT-32 vibrato is a triangle (measured: linear ramps). It starts at 0 and takes the first half cycle to reach the
 *  top, then swings full height: the vibrato seems to fade in over the first ~0.1 s (Bassoon, Sax 2: "diferença no pitch"). */
export declare function lfoTri(p: number): number;
export declare const TUNE: {
    fast: number;
    hFloor: number;
    partLevel: number;
    lfoGate: number;
    lfoTri: number;
    kfPitch: number;
    holdFull: number;
    peHold: number;
    noSusIgnoresOff: number;
    shelfDb: number;
    shelfHz: number;
    hCap: number;
    hTop: number;
    absLevel: number;
    tvaNewPcm: number;
    resHi: number;
    subCutOn: number;
    lfoK: number;
    peVeloOn: number;
    tvaOld: number;
    peDepthR6: number;
    subK: number;
    cutoffShift: number;
    sawExp: number;
    squareExp: number;
    ringMixK: number;
    ringK: number;
};
/**
 * Seconds of one envelope segment per time value. It barely depends on the size of the jump (measured: at 50 a
 * 10-unit step takes 0.19 s, a 100-unit one 0.28 s), and rising and falling share it. Release has its own scale.
 */
export declare const TIME: [number, number][];
export declare const RELEASE: [number, number][];
/** The TVA level parameter 0-100 to dB (measured). */
export declare const LEVEL_DB: [number, number][];
export declare function timbreLevelDb(t: Timbre): number;
/** Renders one note of a timbre (mono, pairs combined by their structures). */
/**
 * One playing note of a timbre, rendered block by block: the live form of renderNote. Call render() as often as needed,
 * release() when the key goes up (a timbre without sustain ignores it and plays its envelope to the end, as measured),
 * and drop the voice once `done`. `bend` is the pitch bend in semitones, read every 32 samples (the same grid as
 * renderNote's `bend` callback).
 */
export declare class NoteVoice {
    readonly rate: number;
    bend: number;
    private bendAt;
    /** The panpot (0–14, 14 left) for stereo rendering: the part's, or the rhythm key's. */
    pan: number;
    private voices;
    private pg;
    private level;
    private mix12;
    private mix34;
    private b0;
    private b1;
    private b2;
    private a1;
    private a2;
    private x1;
    private x2;
    private y1;
    private y2;
    private r1;
    private r2;
    private q1;
    private q2;
    private n;
    private applied;
    private released;
    private quiet;
    private noSus;
    constructor(t: Timbre, note: number, vel: number, rate?: number, bendAt?: (seconds: number) => number);
    /** Key up. A timbre without sustain ignores it (measured: an open hi-hat is the same held 0.05 s or 1.5 s). */
    release(): void;
    /** True once the key is up and the output has stayed under −80 dB for 50 ms: the voice can be dropped. Bells and loops
     *  keep a long tail on purpose (WaterBells and Soundtrack take 7–8 s to reach −90 dB), so the floor is the mix's, not silence. */
    get done(): boolean;
    /** Seconds since the note started. */
    get time(): number;
    /** Writes `len` samples into out from `start` (it overwrites; mixing is the caller's). With `outR`, the note is stereo:
     *  out is the left side, outR the right, placed by `pan` on the MT-32's 8 places (mix.ts). A pair in a "stereo"
     *  structure spreads apart: its first partial 5 panpots to the right of the note, its second 5 to the left (measured on
     *  the MT-32 at the middle: Str Sect 1, Brs Sect 1, Fantasy, Str Sect 2 have sides only 0.14–0.55 alike and lean left
     *  up to 4 dB; a ring or mixed pair is one sound, in one place; ±5 fits them best). Without `outR` the output is the
     *  mono sum, sample for sample as before. */
    render(out: Float32Array, start?: number, len?: number, outR?: Float32Array): void;
}
/**
 * One note of a timbre: held for `hold` seconds, then released for `tail`. `bend` gives the pitch bend in semitones at a
 * time from the note's start (measured, tools/measure/bend.mjs: range × wheel, immediate, the same at any keyfollow).
 * The offline form of NoteVoice, sample for sample.
 */
/** renderNote in stereo: [left, right], at panpot `pan`, the pairs of "stereo" structures spread apart (NoteVoice.render). */
export declare function renderNoteStereo(t: Timbre, note: number, vel: number, hold: number, tail: number, rate?: number, bend?: (seconds: number) => number, pan?: number): [Float32Array, Float32Array];
export declare function renderNote(t: Timbre, note: number, vel: number, hold: number, tail: number, rate?: number, bend?: (seconds: number) => number): Float32Array;
