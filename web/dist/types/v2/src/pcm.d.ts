/** Per wave: level (dB), peak time (s), time to fall 40 dB (s, 0 = loops), level at 0.05/0.1/0.2/0.5/1/1.9 s (dB re peak),
 *  spectral centroid at C4 at 0.01/0.1/0.3/1 s (Hz, 0 = already silent), periodicity at 0.05 and 0.5 s (1 = pure tone). */
export declare let PCM_FRAMES: Record<number, {
    loop: [number, number] | null;
    f: number[][];
}>;
export declare let PCM_SURVEY: readonly (readonly number[])[];
export declare const setPcmLevel: (v: number) => void;
/** Tonal waves whose pitch at C4 is a clean octave away from the note (tools/measure/pcm-pitch.mjs): octaves. */
export declare let PCM_OCTAVE: Record<number, number>;
/** First 50 ms of each wave: level (dB re its top) in 5 ms windows (tools/measure/pcm-attack.mjs). */
export declare let PCM_ATTACK: readonly (readonly number[])[];
/** Spectral envelope of each wave at C4: energy (dB re total) in the bands EDGES, at 0.02, 0.1 and 0.4 s (tools/measure/pcm-bands.mjs).
 *  Many waves are formant-shaped (a peak, then a dip): a plain slope gave them a buzz on top (Tube Bell). */
export declare let PCM_BANDS: readonly ((readonly number[]) | null)[][];
/** The strongest peaks of each wave at C4 (tools/measure/pcm-peaks.mjs): [frequency ratios to 261.63 Hz, levels in dB at
 *  0.02, 0.1 and 0.4 s]. A tonal stand-in plays exactly these partials, harmonic or not: octave bands spread energy
 *  between the harmonics and that beat against the note (the "bee" on Glasses, Elec Org 1 and others). */
export declare let PCM_PEAKS: readonly ([readonly number[], readonly ((readonly number[]) | null)[]] | null)[];
/** Long waves (still sounding at 2 s): level every 10 ms over 6 s at C4 (dB re the wave's top, whole dB) and the period
 *  its level pattern repeats with (tools/measure/pcm-loopenv.mjs). Many are rhythmic loops: played high they make the
 *  "pipipi" of Ice Rain. */
export declare let PCM_LOOPENV: readonly ([number, readonly number[]] | null)[];
/** One-shot waves: level every 10 ms over the first 1.2 s at C4 (dB re the wave's top; tools/measure/pcm-shortenv.mjs).
 *  The survey's 6 points cannot show where a wave ends between 0.2 and 0.5 s (Orche Hit's trumpet wave held too long). */
export declare let PCM_SHORTENV: readonly (readonly number[] | null)[];
/** Switches for comparing model changes. */
/** Tone share set by ear and band energy, where the periodicity measure misjudges a drum (ESTUDO §9.12). */
export declare let WAVE_TONAL: Record<number, number>;
/** Drum waves whose tone is their measured peaks (PCM_PEAKS), not a harmonic series at the key: that series buzzed like
 *  a bee at the played pitch (266 Hz on the ride and the hi-hat, ESTUDO §9.13). */
export declare let DRUM_PEAKS: ReadonlySet<number>;
/** The hit of the drum waves (tools/measure/pcm-attack.mjs; DRUM_HIT): octave-band energy (dB re total, pcm-bands edges) at 0-8 and
 *  8-16 ms. pcm-bands starts at 20 ms with a 128 ms window and misses the stick; during the first 20 ms the noise takes
 *  these bands and the tone fades in. */
/** A drum skin falls in pitch (tools/measure/pcm-drift.mjs, wave 57 the toms; the others too noisy to read):
 *  semitones against the pitch PCM_PEAKS was measured at, over wave time. */
/** Modes of the drum waves still open (tools/measure/pcm-modes.mjs): [ratio to 261.63 Hz, level dB, decay dB/s] per
 *  line. A cymbal is many inharmonic lines, each with its own decay (ESTUDO §9.14). */
export declare let DRUM_MODES: Record<number, number[][]>;
/** A body that is one sliding line (the electronic snare: 253 -> 157 Hz in 80 ms, DRUM_DRIFT) instead of fixed modes,
 *  which smear the slide into several false pitches. Ratio to 261.63 Hz of the line where the slide ends. */
export declare let SLIDE_BODY: Record<number, number>;
/** Waves whose noise filters start already full (the hit). Only pieces still open. */
export declare let WARM_WAVES: ReadonlySet<number>;
/** Trim of the noise bands, dB: the 12 dB/octave band filters leak the snare's 3-6 kHz upward into the top octave. */
export declare let BAND_TRIM: Record<number, number[]>;
/** Wave 67 is both bongos. The High Bongo (coarse 43) was approved by ear with the harmonic stand-in tone, whose 2nd
 *  harmonic happens to fall on the wave's main line; at the Low Bongo's pitch (coarse 36) the stand-in puts a false
 *  262 Hz under the real 508 and 309 Hz. So the measured peaks are used only at that pitch, and the High Bongo stays.
 *  Wave 20 at coarse 53 is Taiko Rim's wood (461, 590, 980, 1285, 2125 Hz): as band noise its pitch was off; the peaks
 *  only there, 1.5 dB down, so AcouPiano1 and Celesta 1 (approved, coarse 49 and 61) keep the noise model. */
export declare let PEAKS_AT_COARSE: Record<number, number>;
export declare let COARSE_TONAL: Record<number, number>;
export declare let COARSE_DB: Record<number, number>;
/** Stick noise by pitch (coarse) of the same wave: the low and mid toms hissed at the attack, the high tom is right. */
export declare let HIT_COARSE: Record<number, Record<number, number>>;
/** Time constant of the stick noise, seconds. */
export declare let HIT_TAU: Record<number, number>;
/** Highest mode kept (Hz at C4): above it the wave is noise (snare wires, skin rattle), not lines that ring like metal. */
export declare let MODE_MAX: Record<number, number>;
/** Tone share of a modal wave after the hit (fitted by fine spectrum and bands). */
export declare let MODAL_TONAL: Record<number, number>;
/** Share of the body (the tone) already sounding at the hit, by wave; the rest of the tone comes in over hitRamp. */
export declare let HIT_BODY: Record<number, number>;
/** Level of the stick noise at the hit of a modal wave (linear, against the body at 1). */
export declare let HIT_NOISE: Record<number, number>;
export declare let DRUM_DRIFT: Record<number, number[][]>;
export declare let DRUM_HIT: Record<number, number[][]>;
export declare const TUNE_PCM: {
    frames: number;
    breath: number;
    drumAlias: number;
    modal: number;
    drumAttack: number;
    hitRamp: number;
    drumTilt: number;
    air: number;
    airMax: number;
    tonalMax: number;
    loopLong: number;
    loopEnv: number;
    attackTilt: number;
    shortEnv: number;
};
export declare let SHORTENV_WAVES: ReadonlySet<number>;
/** Waves whose strike gets the measured 10 ms brightness. Only waves no timbre rated "igual" uses: on Timpani, Pizzicato
 *  and Sitar the same tilt moved sounds that were approved by ear. 33 = Xylophone's mallet. */
export declare let TILT_WAVES: ReadonlySet<number>;
/** How many dB each wave sat above the reference in absolute level, median over the factory partials that use it
 *  (songs/abs-part, 129 PCM partials; drum waves 54-83 from the kit A/B, songs/drums); waves not measured take the mean, 1.7. Applied in voice.ts (TUNE.absLevel). */
export declare let PCM_ABS_DB: Record<number, number>;
/** Waves 0-11 are the same samples as the drum kit's 54-65 (same ROM address and length; only the pitch flag differs),
 *  used by the melodic drum timbres (Deep Snare, Cymbal, MelodicTom, Taiko, Elec Perc). They take the drum model too. */
/** Breath of the wind waves (Flute 26, Panpipes 27, Shakuhachi 48): noise the peaks model misses, mostly above 3 kHz and
 *  strongest in the first 50 ms. Per band (pcm-bands edges), power in dB re the wave's level, at BREATH_T (wave time, s);
 *  measured as what the reference has beyond ours in each band (tools/measure/pcm-breath.ts). */
export declare const BREATH_T: number[];
export declare let BREATH: Record<number, number[][]>;
export declare const drumAlias: (wave: number) => number;
export declare const pcmLevelFix: (wave: number) => number;
/** Level trims (dB) by ear and A/B, only on waves no "igual" timbre uses. 47: Orche Hit's string hit sat 3 dB under its
 *  saw and the other hits, which made it sound like sax instead of violin. */
export declare let WAVE_TRIM: Record<number, number>;
/** Less periodic waves that still have fixed partials the ear hears as notes (only waves no "igual" timbre uses).
 *  47: Orche Hit's string hit, partials at 0.26/0.51/0.70× (70, 134, 182 Hz at C4); as band noise it sounded off-key.
 */
export declare let PEAK_WAVES: ReadonlySet<number>;
export declare const PEAK_EXTRA: Set<number>;
/**
 * The measured ruler (the wave tables taken from the local reference) stays out of the repository: v2/src/local/pcm-ruler.ts
 * calls this when it exists, on this machine only. Without it every wave plays the neutral stand-in (PLANO-MTYNU64-II P0).
 */
export interface PcmRuler {
    PCM_FRAMES?: typeof PCM_FRAMES;
    PCM_SURVEY?: typeof PCM_SURVEY;
    PCM_OCTAVE?: typeof PCM_OCTAVE;
    PCM_ATTACK?: typeof PCM_ATTACK;
    PCM_BANDS?: typeof PCM_BANDS;
    PCM_PEAKS?: typeof PCM_PEAKS;
    PCM_LOOPENV?: typeof PCM_LOOPENV;
    PCM_SHORTENV?: typeof PCM_SHORTENV;
    WAVE_TONAL?: typeof WAVE_TONAL;
    DRUM_PEAKS?: typeof DRUM_PEAKS;
    DRUM_MODES?: typeof DRUM_MODES;
    SLIDE_BODY?: typeof SLIDE_BODY;
    WARM_WAVES?: typeof WARM_WAVES;
    BAND_TRIM?: typeof BAND_TRIM;
    PEAKS_AT_COARSE?: typeof PEAKS_AT_COARSE;
    COARSE_TONAL?: typeof COARSE_TONAL;
    COARSE_DB?: typeof COARSE_DB;
    HIT_COARSE?: typeof HIT_COARSE;
    HIT_TAU?: typeof HIT_TAU;
    MODE_MAX?: typeof MODE_MAX;
    MODAL_TONAL?: typeof MODAL_TONAL;
    HIT_BODY?: typeof HIT_BODY;
    HIT_NOISE?: typeof HIT_NOISE;
    DRUM_DRIFT?: typeof DRUM_DRIFT;
    DRUM_HIT?: typeof DRUM_HIT;
    SHORTENV_WAVES?: typeof SHORTENV_WAVES;
    TILT_WAVES?: typeof TILT_WAVES;
    PCM_ABS_DB?: typeof PCM_ABS_DB;
    BREATH?: typeof BREATH;
    WAVE_TRIM?: typeof WAVE_TRIM;
    PEAK_WAVES?: typeof PEAK_WAVES;
}
export declare function installPcmRuler(d: PcmRuler): void;
/** A generator for one note: next(freq) gives one sample. */
/** A wave from the sample pack (pcm-pack.ts): mono floats, loop [loopStart, loopEnd) (no loop when loopEnd <= loopStart),
 *  and the pitch it sounds at when played at its own rate. */
export interface PcmSample {
    data: Float32Array;
    rate: number;
    loopStart: number;
    loopEnd: number;
    rootHz: number;
}
/** The pack's waves by number; empty until installPcmSamples (a wave without a sample plays the built-in stand-in). */
export declare let PCM_SAMPLES: Record<number, PcmSample>;
export declare function installPcmSamples(s: Record<number, PcmSample>): void;
/** What a PCM partial asks of its wave: one sample at a frequency (the key's, before the wave's own register). */
export interface PcmPlayer {
    next(freq: number): number;
}
/** The wave a PCM partial plays: the pack's sample when there is one (or a sound made live, once a pack is installed),
 *  else the built-in stand-in (or the local ruler). */
export declare function makePcmVoice(wave: number, rate: number, coarse?: number): PcmPlayer;
export declare class PcmVoice implements PcmPlayer {
    private rate;
    private n;
    private wt;
    private phase;
    private seed;
    private lp1;
    private lp2;
    private hg;
    private hgA;
    private hgB;
    private dbA;
    private hmax;
    private gain;
    private loops;
    private peak;
    private envT;
    private envV;
    private cT;
    private cV;
    private tonal;
    private tonalNow;
    private cg;
    private hitK;
    private noiseNow;
    private drift;
    private modes;
    private driftF;
    private att;
    private bands;
    private slope;
    private dbNow;
    constructor(wave: number, rate: number, coarse?: number);
    /** Band density at wave time t: the measured hit (0.004, 0.012 s) leads into pcm-bands from 0.02 s. */
    /** Frame index (fractional) at wave time t, wrapped into the loop. */
    private frameAt;
    private frameVal;
    private density;
    private density0;
    /** One sample of the band noise (before its level is held). */
    private bandNoise;
    private rand;
    private envDb;
    next(freq: number): number;
    private lpc;
    private octave;
    private dbCur;
    private fm;
    private fA;
    private fB;
    private fHz;
    private fPh;
    private br;
    private bf;
    private bw;
    private bs;
    private bTone;
    private npow;
    private nb;
    private le;
    private tilt;
    private wave;
    private air;
    private airMix;
    private se;
    private nf;
    private nw;
    private nl;
    private nbp;
    private nl2;
    private nbp2;
    private eg;
    private es;
    private pk;
    private pc;
    private ps;
    private pa;
    private pA;
    private pB;
}
