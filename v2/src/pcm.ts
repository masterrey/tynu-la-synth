// SPDX-License-Identifier: Apache-2.0
/**
 * The PCM waves: the pack's samples (pcm-pack.ts, pcm-sources.ts), else generated stand-ins. The stand-ins are not sampled: each wave number has a row of numbers
 * measured from the outside (tools/measure/pcm-survey.mjs, ESTUDO §9), and one generator turns them into sound:
 * a harmonic tone and a filtered noise, each following the measured envelope and brightness over time.
 */
import { PCM_SOURCES, PCM_FADE_T, type PcmSource } from "./pcm-sources.ts";

/** Per wave: level (dB), peak time (s), time to fall 40 dB (s, 0 = loops), level at 0.05/0.1/0.2/0.5/1/1.9 s (dB re peak),
 *  spectral centroid at C4 at 0.01/0.1/0.3/1 s (Hz, 0 = already silent), periodicity at 0.05 and 0.5 s (1 = pure tone). */
export let PCM_FRAMES: Record<number, { loop: [number, number] | null; f: number[][] }> = {};
/** Placeholder stand-in until the wave sources of PLANO-MTYNU64-II P2: a plain decaying tone, designed here, not measured. */
const NEUTRAL_SURVEY = [-20, 0.005, 0.6, -4, -8, -14, -26, -40, -60, 2000, 1200, 800, 600, 0.8, 0.8];
const NEUTRAL_ATTACK = [-6, -2, 0, -0.5, -1, -1.5, -2, -2.5, -3, -3.5];
export let PCM_SURVEY: readonly (readonly number[])[] = [NEUTRAL_SURVEY];
let PCM_LEVEL = 0.35;
export const setPcmLevel = (v: number) => { PCM_LEVEL = v; };
/** Tonal waves whose pitch at C4 is a clean octave away from the note (tools/measure/pcm-pitch.mjs): octaves. */
export let PCM_OCTAVE: Record<number, number> = {};
/** First 50 ms of each wave: level (dB re its top) in 5 ms windows (tools/measure/pcm-attack.mjs). */
export let PCM_ATTACK: readonly (readonly number[])[] = [NEUTRAL_ATTACK];
/** Spectral envelope of each wave at C4: energy (dB re total) in the bands EDGES, at 0.02, 0.1 and 0.4 s (tools/measure/pcm-bands.mjs).
 *  Many waves are formant-shaped (a peak, then a dip): a plain slope gave them a buzz on top (Tube Bell). */
export let PCM_BANDS: readonly ((readonly number[]) | null)[][] = [];
/** The strongest peaks of each wave at C4 (tools/measure/pcm-peaks.mjs): [frequency ratios to 261.63 Hz, levels in dB at
 *  0.02, 0.1 and 0.4 s]. A tonal stand-in plays exactly these partials, harmonic or not: octave bands spread energy
 *  between the harmonics and that beat against the note (the "bee" on Glasses, Elec Org 1 and others). */
export let PCM_PEAKS: readonly ([readonly number[], readonly ((readonly number[]) | null)[]] | null)[] = [];
/** Long waves (still sounding at 2 s): level every 10 ms over 6 s at C4 (dB re the wave's top, whole dB) and the period
 *  its level pattern repeats with (tools/measure/pcm-loopenv.mjs). Many are rhythmic loops: played high they make the
 *  "pipipi" of Ice Rain. */
export let PCM_LOOPENV: readonly ([number, readonly number[]] | null)[] = [];
/** One-shot waves: level every 10 ms over the first 1.2 s at C4 (dB re the wave's top; tools/measure/pcm-shortenv.mjs).
 *  The survey's 6 points cannot show where a wave ends between 0.2 and 0.5 s (Orche Hit's trumpet wave held too long). */
export let PCM_SHORTENV: readonly (readonly number[] | null)[] = [];
const BAND_EDGES = [0, 375, 750, 1500, 3000, 6000, 12000, 16000], BAND_T = [0.02, 0.1, 0.4];
/** Log power density per band (dB per Hz) at time t, interpolated between the snapshots; null when not measured. */
function bandDensity(bands: readonly ((readonly number[]) | null)[], t: number) {
  const ok = bands.map((b, i) => [BAND_T[i], b] as const).filter(([, b]) => b); if (!ok.length) return null;
  let a = ok[0], z = ok[ok.length - 1]; for (let i = 0; i + 1 < ok.length; i++) if (t >= ok[i]![0]! && t <= ok[i + 1]![0]!) { a = ok[i]; z = ok[i + 1]; }
  const f = z![0]! > a![0]! ? Math.max(0, Math.min(1, (t - a![0]!) / (z![0]! - a![0]!))) : 0;
  return a![1]!.map((v, i) => { const e = v + f * (z![1]![i]! - v); return e - 10 * Math.log10(BAND_EDGES[i + 1]! - BAND_EDGES[i]!); });
}
const BAND_MID = BAND_EDGES.slice(0, -1).map((e, i) => Math.log2(i ? Math.sqrt(e * BAND_EDGES[i + 1]!) : BAND_EDGES[1]! / 2));
const LV_T = [0.05, 0.1, 0.2, 0.5, 1, 1.9], C_T = [0.01, 0.1, 0.3, 1];

function lerpAt(ts: readonly number[], vs: readonly number[], t: number) {
  if (t <= ts[0]!) return vs[0];
  for (let i = 1; i < ts.length; i++) if (t <= ts[i]!) return vs[i - 1]! + (vs[i]! - vs[i - 1]!) * (t - ts[i - 1]!) / (ts[i]! - ts[i - 1]!);
  return vs[vs.length - 1];
}

/** Harmonic slope p (amplitudes 1/k^p, k ≤ hmax) whose amplitude-weighted centroid is `target` harmonics. */
function slopeFor(target: number, hmax: number) {
  if (hmax < 2 || target <= 1) return 6;
  let lo = -1, hi = 6;
  for (let it = 0; it < 24; it++) { const p = (lo + hi) / 2; let a = 0, b = 0; for (let k = 1; k <= hmax; k++) { const g = k ** -p; a += k * g; b += g; } if (a / b > target) lo = p; else hi = p; }
  return (lo + hi) / 2;
}
/** Two one-pole lowpasses on white noise: coefficient for a given centroid (Hz at 32 kHz), measured. */
const NOISE_CAL: [number, number][] = [[365, 0.02], [781, 0.05], [1278, 0.1], [2432, 0.2], [3538, 0.35], [4647, 0.5], [6049, 0.7], [7320, 0.9], [7694, 0.95]];
function noiseCoef(hz: number) { const t = NOISE_CAL; if (hz <= t[0]![0]) return t[0]![1]; for (let i = 1; i < t.length; i++) if (hz <= t[i]![0]) return t[i - 1]![1] + (t[i]![1] - t[i - 1]![1]) * (hz - t[i - 1]![0]) / (t[i]![0] - t[i - 1]![0]); return 0.95; }

/** Switches for comparing model changes. */
/** Tone share set by ear and band energy, where the periodicity measure misjudges a drum (ESTUDO §9.12). */
export let WAVE_TONAL: Record<number, number> = {};
/** Drum waves whose tone is their measured peaks (PCM_PEAKS), not a harmonic series at the key: that series buzzed like
 *  a bee at the played pitch (266 Hz on the ride and the hi-hat, ESTUDO §9.13). */
export let DRUM_PEAKS: ReadonlySet<number> = new Set<number>();
/** The hit of the drum waves (tools/measure/pcm-attack.mjs; DRUM_HIT): octave-band energy (dB re total, pcm-bands edges) at 0-8 and
 *  8-16 ms. pcm-bands starts at 20 ms with a 128 ms window and misses the stick; during the first 20 ms the noise takes
 *  these bands and the tone fades in. */
/** A drum skin falls in pitch (tools/measure/pcm-drift.mjs, wave 57 the toms; the others too noisy to read):
 *  semitones against the pitch PCM_PEAKS was measured at, over wave time. */
/** Modes of the drum waves still open (tools/measure/pcm-modes.mjs): [ratio to 261.63 Hz, level dB, decay dB/s] per
 *  line. A cymbal is many inharmonic lines, each with its own decay (ESTUDO §9.14). */
export let DRUM_MODES: Record<number, number[][]> = {};
/** A body that is one sliding line (the electronic snare: 253 -> 157 Hz in 80 ms, DRUM_DRIFT) instead of fixed modes,
 *  which smear the slide into several false pitches. Ratio to 261.63 Hz of the line where the slide ends. */
export let SLIDE_BODY: Record<number, number> = {};
/** Waves whose noise filters start already full (the hit). Only pieces still open. */
export let WARM_WAVES: ReadonlySet<number> = new Set<number>();
/** Trim of the noise bands, dB: the 12 dB/octave band filters leak the snare's 3-6 kHz upward into the top octave. */
export let BAND_TRIM: Record<number, number[]> = {};
/** Wave 67 is both bongos. The High Bongo (coarse 43) was approved by ear with the harmonic stand-in tone, whose 2nd
 *  harmonic happens to fall on the wave's main line; at the Low Bongo's pitch (coarse 36) the stand-in puts a false
 *  262 Hz under the real 508 and 309 Hz. So the measured peaks are used only at that pitch, and the High Bongo stays.
 *  Wave 20 at coarse 53 is Taiko Rim's wood (461, 590, 980, 1285, 2125 Hz): as band noise its pitch was off; the peaks
 *  only there, 1.5 dB down, so AcouPiano1 and Celesta 1 (approved, coarse 49 and 61) keep the noise model. */
export let PEAKS_AT_COARSE: Record<number, number> = {};
export let COARSE_TONAL: Record<number, number> = {};
export let COARSE_DB: Record<number, number> = {};
/** Stick noise by pitch (coarse) of the same wave: the low and mid toms hissed at the attack, the high tom is right. */
export let HIT_COARSE: Record<number, Record<number, number>> = {};
/** Time constant of the stick noise, seconds. */
export let HIT_TAU: Record<number, number> = {};
/** Highest mode kept (Hz at C4): above it the wave is noise (snare wires, skin rattle), not lines that ring like metal. */
export let MODE_MAX: Record<number, number> = {};
/** Tone share of a modal wave after the hit (fitted by fine spectrum and bands). */
export let MODAL_TONAL: Record<number, number> = {};
/** Share of the body (the tone) already sounding at the hit, by wave; the rest of the tone comes in over hitRamp. */
export let HIT_BODY: Record<number, number> = {};
/** Level of the stick noise at the hit of a modal wave (linear, against the body at 1). */
export let HIT_NOISE: Record<number, number> = {};
export let DRUM_DRIFT: Record<number, number[][]> = {};
export let DRUM_HIT: Record<number, number[][]> = {};
export const TUNE_PCM = { frames: 1, breath: 1, drumAlias: 1, modal: 1, drumAttack: 1, hitRamp: 0.008, drumTilt: 0.2, air: 1, airMax: 0.02, tonalMax: 1, loopLong: 1, loopEnv: 1, attackTilt: 1, shortEnv: 1 };
export let SHORTENV_WAVES: ReadonlySet<number> = new Set<number>(); // + the drum waves (no "igual" timbre uses them) // only where no "igual" timbre moves: on all waves it moved Timpani and Xylophone
/** Waves whose strike gets the measured 10 ms brightness. Only waves no timbre rated "igual" uses: on Timpani, Pizzicato
 *  and Sitar the same tilt moved sounds that were approved by ear. 33 = Xylophone's mallet. */
export let TILT_WAVES: ReadonlySet<number> = new Set<number>(); // + the drum waves (no "igual" timbre uses them)
/** How many dB each wave sat above the reference in absolute level, median over the factory partials that use it
 *  (songs/abs-part, 129 PCM partials; drum waves 54-83 from the kit A/B, songs/drums); waves not measured take the mean, 1.7. Applied in voice.ts (TUNE.absLevel). */
export let PCM_ABS_DB: Record<number, number> = {};
/** Waves 0-11 are the same samples as the drum kit's 54-65 (same ROM address and length; only the pitch flag differs),
 *  used by the melodic drum timbres (Deep Snare, Cymbal, MelodicTom, Taiko, Elec Perc). They take the drum model too. */
/** Breath of the wind waves (Flute 26, Panpipes 27, Shakuhachi 48): noise the peaks model misses, mostly above 3 kHz and
 *  strongest in the first 50 ms. Per band (pcm-bands edges), power in dB re the wave's level, at BREATH_T (wave time, s);
 *  measured as what the reference has beyond ours in each band (tools/measure/pcm-breath.ts). */
export const BREATH_T = [0.004, 0.012, 0.024, 0.04, 0.06, 0.09, 0.13, 0.2, 0.35];
export let BREATH: Record<number, number[][]> = {};
export const drumAlias = (wave: number) => TUNE_PCM.drumAlias && wave >= 0 && wave < 12 ? wave + 54 : wave;
export const pcmLevelFix = (wave: number) => { const w = drumAlias(wave) & 127, f = PCM_SAMPLES[w] ? PCM_SOURCES[w]?.fix : undefined; return f ?? PCM_ABS_DB[w] ?? 1.7; };
/** Level trims (dB) by ear and A/B, only on waves no "igual" timbre uses. 47: Orche Hit's string hit sat 3 dB under its
 *  saw and the other hits, which made it sound like sax instead of violin. */
export let WAVE_TRIM: Record<number, number> = {}; // 120-125: the frame model's level over 2.4 s against the reference
/** Less periodic waves that still have fixed partials the ear hears as notes (only waves no "igual" timbre uses).
 *  47: Orche Hit's string hit, partials at 0.26/0.51/0.70× (70, 134, 182 Hz at C4); as band noise it sounded off-key.
 */
export let PEAK_WAVES: ReadonlySet<number> = new Set<number>(); export const PEAK_EXTRA = new Set<number>();

/**
 * The measured ruler (the wave tables taken from the local reference) stays out of the repository: v2/src/local/pcm-ruler.ts
 * calls this when it exists, on this machine only. Without it every wave plays the neutral stand-in (PLANO-MTYNU64-II P0).
 */
export interface PcmRuler { PCM_FRAMES?: typeof PCM_FRAMES; PCM_SURVEY?: typeof PCM_SURVEY; PCM_OCTAVE?: typeof PCM_OCTAVE; PCM_ATTACK?: typeof PCM_ATTACK; PCM_BANDS?: typeof PCM_BANDS; PCM_PEAKS?: typeof PCM_PEAKS; PCM_LOOPENV?: typeof PCM_LOOPENV; PCM_SHORTENV?: typeof PCM_SHORTENV; WAVE_TONAL?: typeof WAVE_TONAL; DRUM_PEAKS?: typeof DRUM_PEAKS; DRUM_MODES?: typeof DRUM_MODES; SLIDE_BODY?: typeof SLIDE_BODY; WARM_WAVES?: typeof WARM_WAVES; BAND_TRIM?: typeof BAND_TRIM; PEAKS_AT_COARSE?: typeof PEAKS_AT_COARSE; COARSE_TONAL?: typeof COARSE_TONAL; COARSE_DB?: typeof COARSE_DB; HIT_COARSE?: typeof HIT_COARSE; HIT_TAU?: typeof HIT_TAU; MODE_MAX?: typeof MODE_MAX; MODAL_TONAL?: typeof MODAL_TONAL; HIT_BODY?: typeof HIT_BODY; HIT_NOISE?: typeof HIT_NOISE; DRUM_DRIFT?: typeof DRUM_DRIFT; DRUM_HIT?: typeof DRUM_HIT; SHORTENV_WAVES?: typeof SHORTENV_WAVES; TILT_WAVES?: typeof TILT_WAVES; PCM_ABS_DB?: typeof PCM_ABS_DB; BREATH?: typeof BREATH; WAVE_TRIM?: typeof WAVE_TRIM; PEAK_WAVES?: typeof PEAK_WAVES; }
export function installPcmRuler(d: PcmRuler) { if (d.PCM_FRAMES) PCM_FRAMES = d.PCM_FRAMES; if (d.PCM_SURVEY) PCM_SURVEY = d.PCM_SURVEY; if (d.PCM_OCTAVE) PCM_OCTAVE = d.PCM_OCTAVE; if (d.PCM_ATTACK) PCM_ATTACK = d.PCM_ATTACK; if (d.PCM_BANDS) PCM_BANDS = d.PCM_BANDS; if (d.PCM_PEAKS) PCM_PEAKS = d.PCM_PEAKS; if (d.PCM_LOOPENV) PCM_LOOPENV = d.PCM_LOOPENV; if (d.PCM_SHORTENV) PCM_SHORTENV = d.PCM_SHORTENV; if (d.WAVE_TONAL) WAVE_TONAL = d.WAVE_TONAL; if (d.DRUM_PEAKS) DRUM_PEAKS = d.DRUM_PEAKS; if (d.DRUM_MODES) DRUM_MODES = d.DRUM_MODES; if (d.SLIDE_BODY) SLIDE_BODY = d.SLIDE_BODY; if (d.WARM_WAVES) WARM_WAVES = d.WARM_WAVES; if (d.BAND_TRIM) BAND_TRIM = d.BAND_TRIM; if (d.PEAKS_AT_COARSE) PEAKS_AT_COARSE = d.PEAKS_AT_COARSE; if (d.COARSE_TONAL) COARSE_TONAL = d.COARSE_TONAL; if (d.COARSE_DB) COARSE_DB = d.COARSE_DB; if (d.HIT_COARSE) HIT_COARSE = d.HIT_COARSE; if (d.HIT_TAU) HIT_TAU = d.HIT_TAU; if (d.MODE_MAX) MODE_MAX = d.MODE_MAX; if (d.MODAL_TONAL) MODAL_TONAL = d.MODAL_TONAL; if (d.HIT_BODY) HIT_BODY = d.HIT_BODY; if (d.HIT_NOISE) HIT_NOISE = d.HIT_NOISE; if (d.DRUM_DRIFT) DRUM_DRIFT = d.DRUM_DRIFT; if (d.DRUM_HIT) DRUM_HIT = d.DRUM_HIT; if (d.SHORTENV_WAVES) SHORTENV_WAVES = d.SHORTENV_WAVES; if (d.TILT_WAVES) TILT_WAVES = d.TILT_WAVES; if (d.PCM_ABS_DB) PCM_ABS_DB = d.PCM_ABS_DB; if (d.BREATH) BREATH = d.BREATH; if (d.WAVE_TRIM) WAVE_TRIM = d.WAVE_TRIM; if (d.PEAK_WAVES) PEAK_WAVES = d.PEAK_WAVES; }
/** A generator for one note: next(freq) gives one sample. */
/** A wave from the sample pack (pcm-pack.ts): mono floats, loop [loopStart, loopEnd) (no loop when loopEnd <= loopStart),
 *  and the pitch it sounds at when played at its own rate. */
export interface PcmSample { data: Float32Array; rate: number; loopStart: number; loopEnd: number; rootHz: number }
/** The pack's waves by number; empty until installPcmSamples (a wave without a sample plays the built-in stand-in). */
export let PCM_SAMPLES: Record<number, PcmSample> = {};
let PCM_PACK_ON = false;
export function installPcmSamples(s: Record<number, PcmSample>) { PCM_SAMPLES = s; PCM_PACK_ON = Object.keys(s).length > 0; }

/** What a PCM partial asks of its wave: one sample at a frequency (the key's, before the wave's own register). */
export interface PcmPlayer { next(freq: number): number }

/** Band-limited copies of a sample for playing it faster than its own rate: level L keeps what is under 1/2^L of its
 *  Nyquist (a windowed sinc, read through the loop so the loop stays seamless). Made on first use, kept per sample. */
const MIPS = new WeakMap<PcmSample, Float32Array[]>();
function mipLevel(s: PcmSample, L: number): Float32Array {
  let m = MIPS.get(s); if (!m) MIPS.set(s, m = [s.data]); if (m[L]) return m[L];
  const d = s.data, n = d.length, loop = s.loopEnd > s.loopStart ? s.loopEnd - s.loopStart : 0, fc = 0.45 / 2 ** L, W = 8 * 2 ** L, out = new Float32Array(n);
  const at = (j: number) => { if (loop) while (j >= s.loopEnd) j -= loop; return j < 0 || j >= n ? 0 : d[j]; };
  const h = new Float64Array(2 * W + 1); for (let k = -W; k <= W; k++) { const u = k / W, x = 2 * fc * k; h[k + W] = 2 * fc * (k === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * (0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u)); }
  for (let i = 0; i < n; i++) { let a = 0; for (let k = -W; k <= W; k++) a += h[k + W]! * at(i + k)!; out[i] = a; }
  return m[L] = out;
}

/** A sampled wave, resampled to the note (4-point Hermite): at C4 it plays at its own pitch times the wave's register.
 *  Played faster than its rate, it reads a band-limited copy (blended between two), so bright samples do not alias. */
class SampleVoice implements PcmPlayer {
  private pos = 0; private s: PcmSample; private k: number; private gain: number; private loopLen: number;
  private fade: readonly number[] | undefined; private n = 0; private g = 1; private dt: number; private tw = 0; private oct: number;
  constructor(s: PcmSample, rate: number, src: PcmSource | undefined) {
    this.oct = 2 ** (src?.oct ?? 0); this.s = s; this.k = 2 ** ((src?.oct ?? 0) + (src?.tune ?? 0) / 12) / s.rootHz * s.rate / rate; this.gain = 10 ** (((src?.db ?? 0) + (src?.trim ?? 0)) / 20); this.loopLen = s.loopEnd > s.loopStart ? s.loopEnd - s.loopStart : 0;
    this.fade = src?.fade; this.dt = 1 / rate;
  }
  private read(d: Float32Array, i: number, f: number) { const s = this.s, L = this.loopLen, n = d.length;
    const at = (j: number) => { if (L) { while (j >= s.loopEnd) j -= L; } return j < 0 ? d[0] : j < n ? d[j] : 0; };
    const xm = at(i - 1), x0 = at(i), x1 = at(i + 1), x2 = at(i + 2);
    return ((((0.5 * (x2! - xm!) + 1.5 * (x0! - x1!)) * f + (xm! - 2.5 * x0! + 2 * x1! - 0.5 * x2!)) * f + 0.5 * (x1! - xm!)) * f + x0!); }
  next(freq: number): number {
    const p = this.pos; if (!this.loopLen && p >= this.s.data.length) return 0;
    // `fade` runs in the wave's own time: a higher note goes through the sample faster and fades sooner, as a PCM wave does.
    this.tw += this.dt * freq * this.oct / 261.63; if (this.fade && (this.n++ & 31) === 0) this.g = 10 ** (fadeDb(this.fade, this.tw)! / 20);
    const step = freq * this.k, i = Math.floor(p), f = p - i; let y: number;
    if (step <= 1) y = this.read(this.s.data, i, f);
    else { const o = Math.min(3, Math.log2(step)), L = Math.floor(o), b = o - L, a = this.read(mipLevel(this.s, L), i, f);
      y = b > 0 && L < 3 ? a + b * (this.read(mipLevel(this.s, L + 1), i, f) - a) : a; }
    this.pos = p + step; if (this.loopLen) while (this.pos >= this.s.loopEnd) this.pos -= this.loopLen;
    return y * PCM_LEVEL * this.gain * this.g;
  }
}

/** Stainless Steel's role made live (`gen: "air"`): noise through a highpass into three narrow resonances and a lowpass,
 *  all following the note, with no loop, so there is no seam to hear (a looped noise repeats as a pattern). */
class AirVoice implements PcmPlayer {
  private gain: number; private oct: number; private fade: readonly number[] | undefined; private n = 0; private g = 1; private dt: number; private rate: number;
  private seed = 0x9e3779b9; private h = [0, 0]; private lp = [0, 0]; private bp = [[0, 0], [0, 0], [0, 0]];
  private gh = 0; private gl = 0; private gb = [0, 0, 0];
  constructor(rate: number, src: PcmSource | undefined) {
    this.rate = rate; this.dt = 1 / rate; this.oct = 2 ** (src?.oct ?? 0); this.gain = 10 ** (((src?.db ?? 0) + (src?.trim ?? 0)) / 20); this.fade = src?.fade;
  }
  next(freq: number): number {
    if ((this.n & 31) === 0) { const r = freq * this.oct / 261.63, tg = (f: number) => Math.tan(Math.PI * Math.min(f * r, 0.45 * this.rate) / this.rate);
      this.gh = tg(2200); this.gl = tg(5000); this.gb = [tg(3100), tg(4700), tg(7300)]; if (this.fade) this.g = 10 ** (fadeDb(this.fade, this.n * this.dt)! / 20); }
    this.n++;
    let s = this.seed; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this.seed = s; const x = s / 2 ** 31 - 1;
    const svf = (st: number[], g: number, k: number, v: number) => { const hp = (v - (k + g) * st[0]! - st[1]!) / (1 + k * g + g * g), b = g * hp + st[0]!; st[0] = b + g * hp; const l = g * b + st[1]!; st[1] = l + g * b; return [hp, b, l]; };
    const hp = svf(this.h, this.gh, Math.SQRT2, x)[0]; let y = 0; for (let i = 0; i < 3; i++) y += svf(this.bp[i]!, this.gb[i]!, 1 / 24, hp!)[1]!;
    return svf(this.lp, this.gl, Math.SQRT2, y)[2]! * AIR_NORM * PCM_LEVEL * this.gain * this.g;
  }
}
const AIR_NORM = 1;
/** A wave's level over time (`fade`, dB at PCM_FADE_T). */
function fadeDb(f: readonly number[], t: number) { const T = PCM_FADE_T; if (t <= T[0]) return f[0]; for (let i = 1; i < f.length; i++) if (t < T[i]!) return f[i - 1]! + (f[i]! - f[i - 1]!) * (t - T[i - 1]!) / (T[i]! - T[i - 1]!); return f[f.length - 1]; }

/** A rhythm phrase made live (`gen: "phrase"`): its lines of hits on a grid, each hit the pack's kit wave played from the
 *  start, looping. Time runs with the note, so a higher key plays the loop faster and higher, as a PCM wave would. */
class PhraseVoice implements PcmPlayer {
  private hits: { at: number; wave: number; vel: number; k: number }[] = []; private len: number; private t = 0; private dt: number; private rate: number; private next_ = 0;
  private on = new Map<number, { v: SampleVoice; vel: number; k: number }>(); private gain: number;
  constructor(rate: number, src: PcmSource) {
    const ph = src.phrase!, steps = Math.max(...ph.lines.map(l => l[2].length)); this.rate = rate; this.dt = 1 / rate; this.len = steps * ph.step; this.gain = 10 ** (((src.db ?? 0) + (src.trim ?? 0)) / 20);
    for (const [wave, semis, pat] of ph.lines) for (let i = 0; i < pat.length; i++) if (pat[i] !== ".") this.hits.push({ at: i * ph.step, wave, vel: pat[i] === "x" ? 1 : 0.5, k: 2 ** (semis / 12) });
    this.hits.sort((a, b) => a.at - b.at);
  }
  next(freq: number): number {
    const r = freq / 261.63; this.t += this.dt * r;
    if (this.t >= this.len) { this.t -= this.len; this.next_ = 0; }
    while (this.next_ < this.hits.length && this.hits[this.next_]!.at <= this.t) { const h = this.hits[this.next_++], s = PCM_SAMPLES[h!.wave];
      if (s) this.on.set(h!.wave * 100 + Math.round(h!.k * 10), { v: new SampleVoice(s, this.rate, PCM_SOURCES[h!.wave]), vel: h!.vel, k: h!.k }); } // a new hit chokes the same piece
    let y = 0; for (const o of this.on.values()) y += o.vel * o.v.next(freq * o.k);
    return y * this.gain;
  }
}

/** The wave a PCM partial plays: the pack's sample when there is one (or a sound made live, once a pack is installed),
 *  else the built-in stand-in (or the local ruler). */
export function makePcmVoice(wave: number, rate: number, coarse = -1): PcmPlayer {
  const w = drumAlias(wave) & 127, s = PCM_SAMPLES[w], src = PCM_SOURCES[w];
  if (src?.gen === "air" && PCM_PACK_ON) return new AirVoice(rate, src);
  if (src?.gen === "phrase" && PCM_PACK_ON && src.phrase) return new PhraseVoice(rate, src);
  return s ? new SampleVoice(s, rate, src) : new PcmVoice(wave, rate, coarse);
}

export class PcmVoice implements PcmPlayer {
  private rate: number; private n = 0; private wt = 0; private phase = 0; private seed = 0x2545f491; private lp1 = 0; private lp2 = 0;
  private hg = new Float64Array(33); private hgA = new Float64Array(33); private hgB = new Float64Array(33); private dbA = 0; private hmax = 1; private gain: number; private loops: boolean; private peak: number;
  private envT: number[]; private envV: number[]; private cT: number[]; private cV: number[]; private tonal: number; private tonalNow = 0; private cg = 1; private hitK = 1; private noiseNow = 1; private drift: number[][] | null = null; private modes: number[][] | null = null; private driftF = 1; private att: number[][] | null = null; private bands: readonly ((readonly number[]) | null)[]; private slope = 0; private dbNow = 0;
  constructor(wave: number, rate: number, coarse = -1) {
    wave = drumAlias(wave);
    const r = PCM_SURVEY[wave & 127] ?? PCM_SURVEY[0];
    const [top, peak, life] = r! as unknown as [number, number, number], lv = r!.slice(3, 9), c = r!.slice(9, 13), per = r!.slice(13, 15);
    this.octave = 2 ** (PCM_OCTAVE[wave & 127] ?? 0); this.rate = rate; this.gain = 10 ** ((top + 24 + (WAVE_TRIM[wave & 127] ?? 0)) / 20); this.loops = life === 0 || (!!TUNE_PCM.loopLong && life >= 1.9); this.peak = Math.max(0.002, peak); // still sounding at the end of the 2 s window: it loops
    // Envelope points in dB: the first 50 ms in 5 ms steps, then the survey levels (a late peak goes in its place).
    const att = PCM_ATTACK[wave & 127] ?? PCM_ATTACK[0], pts: [number, number][] = att!.map((v, i) => [0.0025 + i * 0.005, v]);
    LV_T.forEach((t, i) => { if (t > 0.05) pts.push([t, lv[i]!]); }); if (this.peak > 0.05) pts.push([this.peak, 0]); pts.sort((x, y) => x[0] - y[0]);
    pts.unshift([0, pts[0]![1] - 6]);
    this.envT = pts.map(p => p[0]); this.envV = pts.map(p => p[1]);
    const n = this.envT.length; this.slope = n > 2 ? (this.envV[n - 1]! - this.envV[n - 2]!) / (this.envT[n - 1]! - this.envT[n - 2]!) : 0;
    // Brightness over time; a 0 means the wave had already died there, so keep the last value.
    this.cT = []; this.cV = []; C_T.forEach((t, i) => { if (c[i]! > 0) { this.cT.push(t); this.cV.push(c[i]!); } }); if (!this.cV.length) { this.cT = [0]; this.cV = [1000]; }
    this.tilt = TILT_WAVES.has(wave & 127); this.wave = wave;
    this.se = TUNE_PCM.shortEnv && (TUNE_PCM.shortEnv === 2 || SHORTENV_WAVES.has(wave & 127)) ? PCM_SHORTENV[wave & 127] ?? null : null;
    this.le = TUNE_PCM.loopEnv ? PCM_LOOPENV[wave & 127] ?? null : null;
    this.bands = PCM_BANDS[wave & 127] ?? []; this.nb = this.bands.some(Boolean);
    // Only tonal waves: on a noise wave the peaks are chance and would whistle as fixed tones.
    this.pk = Math.max(per[0]!, per[1]!) >= 0.7 || PEAK_WAVES.has(wave & 127) || PEAK_EXTRA.has(wave & 127) || (TUNE_PCM.drumAttack && (DRUM_PEAKS.has(wave & 127) || PEAKS_AT_COARSE[wave & 127] === coarse)) ? PCM_PEAKS[wave & 127] ?? null : null; if (this.pk) { this.pc = new Float64Array(this.pk[0].length).fill(1); this.ps = new Float64Array(this.pk[0].length); }
    // "Air": the peaks stop at the 24 strongest; the reference keeps the wave's measured band energy above them (the
    // brightness of Pizzicato, Marimba, Guitar in songs). Bands from the first edge past the highest peak (C4 Hz).
    this.att = TUNE_PCM.drumAttack ? DRUM_HIT[wave & 127] ?? null : null; this.drift = TUNE_PCM.drumAttack ? DRUM_DRIFT[wave & 127] ?? null : null;
    this.br = TUNE_PCM.breath ? BREATH[wave & 127] ?? null : null;
    // the rhythm-loop waves: a phrase of different hits, followed frame by frame (pitch, tone share, bands, level)
    this.fm = TUNE_PCM.frames ? PCM_FRAMES[wave & 127] ?? null : null;
    if (this.fm) { this.pk = null; this.loops = true; this.octave = 1; this.tilt = false; this.se = null; this.le = null; this.nb = true; }
    this.modes = TUNE_PCM.modal ? DRUM_MODES[wave & 127] ?? null : null;
    const mm = MODE_MAX[wave & 127]; if (this.modes && mm) this.modes = this.modes.filter(m => m[0]! * 261.63 < mm);
    const sb = SLIDE_BODY[wave & 127]; if (this.modes && sb) this.modes = [[sb, 0, 0]];
    if (this.modes) { // modal wave: one oscillator per measured line, phases spread (a hit, not a click train)
      const n = this.modes.length; this.pk = [this.modes.map(m => m[0]), [null, null, null]] as never; this.tilt = false;
      this.pc = new Float64Array(n); this.ps = new Float64Array(n); this.pA = new Float64Array(n); this.pB = new Float64Array(n);
      for (let i = 0; i < n; i++) { const ph = Math.PI * (this.rand() + 1); this.pc[i] = Math.cos(ph); this.ps[i] = Math.sin(ph); }
    }
    this.tonal = (TUNE_PCM.drumAttack || !DRUM_PEAKS.has(wave & 127) ? WAVE_TONAL[wave & 127] : undefined) ?? Math.max(0, Math.min(TUNE_PCM.tonalMax, (Math.max(per[0]!, per[1]!) - 0.3) / 0.6));
    if (this.modes) this.tonal = MODAL_TONAL[wave & 127] ?? this.tonal;
    this.hitK = HIT_COARSE[wave & 127]?.[coarse] ?? 1;
    if (TUNE_PCM.drumAttack && PEAKS_AT_COARSE[wave & 127] === coarse) { this.tonal = COARSE_TONAL[wave & 127] ?? this.tonal; this.cg = 10 ** ((COARSE_DB[wave & 127] ?? 0) / 20); }
    if (this.pk && !this.modes && TUNE_PCM.air && this.tonal >= 1) // fully tonal only: the others already use these filters for their noise
      { const top = Math.max(...this.pk[0]) * 261.63 * this.octave * 1.05; this.air = BAND_EDGES.find(e => e >= top) ?? 0; if (this.air >= 16000) this.air = 0; }
  }
  /** Band density at wave time t: the measured hit (0.004, 0.012 s) leads into pcm-bands from 0.02 s. */
  /** Frame index (fractional) at wave time t, wrapped into the loop. */
  private frameAt(t: number) { const fm = this.fm!, n = fm.f.length; let f = Math.max(0, t * 100 - 0.5); if (fm.loop && f >= n - 1) { const [a, len] = fm.loop; f = a + ((f - a) % len); } return Math.min(n - 1, f); }
  private frameVal(t: number, k: number) { const f = this.frameAt(t), i = Math.floor(f), j = Math.min(this.fm!.f.length - 1, i + 1), u = f - i; return this.fm!.f[i]![k]! + u * (this.fm!.f[j]![k]! - this.fm!.f[i]![k]!); }
  private density(t: number) { if (this.fm) return Array.from({ length: 7 }, (_, b) => this.frameVal(t, 10 + b) - 10 * Math.log10(BAND_EDGES[b + 1]! - BAND_EDGES[b]!));
    const d = this.density0(t), tr = BAND_TRIM[this.wave & 127]; return d && tr ? d.map((v, i) => v + tr[i]!) : d; }
  private density0(t: number) {
    // on a modal wave with its own stick noise the body is the modes: the noise keeps only what is above 375 Hz
    const stick = !!this.modes && HIT_NOISE[this.wave & 127] !== undefined;
    // ... and the stick's own band shape lasts longer (to 60 ms): pcm-bands' 128 ms window is the body's shape, not the stick's
    const end = stick ? 0.06 : 0.02;
    const later = bandDensity(this.bands, t); if (!this.att || t >= end || !later) return later && stick ? later.map((v, i) => i === 0 ? -90 : v) : later;
    const at20 = bandDensity(this.bands, end)!, hit = this.att.map(b => b.map((v, i) => v - 10 * Math.log10(BAND_EDGES[i + 1]! - BAND_EDGES[i]!)));
    const [a, z, f] = t < 0.004 ? [hit[0], hit[0], 0] : t < 0.012 ? [hit[0], hit[1], (t - 0.004) / 0.008] : [hit[1], at20, (t - 0.012) / (end - 0.012)];
    return a!.map((v, i) => stick && i === 0 ? -90 : v + f * (z![i]! - v));
  }
  /** One sample of the band noise (before its level is held). */
  private bandNoise(): number {
    const x = this.rand() * 1.7320508; let noise = 0;
    for (let b = 0; b < 7; b++) { if (!this.nw[b]) continue; // a zero-delay state-variable bandpass (stable up to Nyquist)
      // two in series (12 dB per octave outside the band): one alone leaks too much to make the dips between formants
      const g = this.nf[b], R2 = 0.7071, d = 1 + R2 * g! + g! * g!; // Q 1.41: one octave wide
      let hp = (x - (R2 + g!) * this.nbp[b]! - this.nl[b]!) / d, v1 = g! * hp, bp = v1 + this.nbp[b]!; this.nbp[b] = bp + v1; let v2 = g! * bp; this.nl[b]! += 2 * v2;
      const y = bp * R2; hp = (y - (R2 + g!) * this.nbp2[b]! - this.nl2[b]!) / d; v1 = g! * hp; const bp2 = v1 + this.nbp2[b]!; this.nbp2[b] = bp2 + v1; v2 = g! * bp2; this.nl2[b]! += 2 * v2;
      noise += this.nw[b]! * bp2 * R2; }
    for (let st = 0; st < 4; st++) { const hpSt = st < 2, g = this.eg[hpSt ? 0 : 1]; if (!g) continue; // 2 × 2-pole Butterworth each side
      const i = st * 2, R2 = 1.4142, hp = (noise - (R2 + g) * this.es[i]! - this.es[i + 1]!) / (1 + R2 * g + g * g), v1 = g * hp, bp = v1 + this.es[i]!; this.es[i] = bp + v1;
      const v2 = g * bp, lp = v2 + this.es[i + 1]!; this.es[i + 1] = lp + v2; noise = hpSt ? hp : lp; }
    // Overlapping bands add up unevenly: hold the noise at unit power with its own running RMS (20 ms).
    return noise;
  }
  private rand() { this.seed ^= this.seed << 13; this.seed ^= this.seed >>> 17; this.seed ^= this.seed << 5; return (this.seed >>> 0) / 0x80000000 - 1; }
  private envDb(t: number) {
    if (this.fm) return this.frameVal(t, 0);
    if (this.se && t >= 0.05 && t < 1.19) { const e = this.se, i = Math.floor(t * 100), f = t * 100 - i; return e[i]! + (e[i + 1]! - e[i]!) * f; }
    if (this.le && t >= 0.05) { // the measured 10 ms pattern; past 6 s it repeats its last period (or keeps falling if it died)
      const [period, e] = this.le, end = (e.length - 1) / 100; let u = t;
      if (u > end) { if (e[e.length - 1]! <= -59) return -60 - 20 * (u - end); u = end - period + ((u - end) % period); }
      const i = Math.min(e.length - 2, Math.floor(u * 100)), f = u * 100 - i; return e[i]! + (e[i + 1]! - e[i]!) * f;
    }
    const T = this.envT, V = this.envV, last = T[T.length - 1];
    if (t <= last!) return lerpAt(T, V, t);
    return this.loops ? V[V.length - 1] : V[V.length - 1]! + Math.min(0, this.slope) * (t - last!);
  }
  next(freq: number): number {
    // The wave is resampled: at C5 it plays twice as fast, so its envelope runs on wave time, not clock time (measured).
    const t = this.wt; this.wt += freq / 261.63 / this.rate; freq *= this.octave * this.driftF;
    if ((this.n & 31) === 0) {
      if (this.drift) { const [T, S] = this.drift; let i = 0; while (i < T!.length - 2 && t > T![i + 1]!) i++; const u = Math.max(0, Math.min(1, (t - T![i]!) / (T![i + 1]! - T![i]!))); this.driftF = 2 ** ((S![i]! + u * (S![i + 1]! - S![i]!)) / 12); }
      // New targets each 32 samples; the level and the harmonics ramp to them sample by sample (a step buzzes at 1 kHz).
      this.hgA.set(this.hgB); this.dbA = this.dbNow; this.dbNow = this.envDb(t)!;
      // The wave is resampled, so its brightness moves with the note: keep the measured centroid in harmonics.
      const bright = lerpAt(this.cT, this.cV, t)! * freq / 261.63;
      this.hmax = Math.max(0, Math.min(32, Math.floor(this.rate * 0.45 / freq)));
      // Harmonic k sits at k·261.63·octave Hz in the wave's own spectrum (measured at C4): read its level off the band density.
      const fl = HIT_BODY[this.wave & 127] ?? 0; this.tonalNow = this.att && t < TUNE_PCM.hitRamp ? this.tonal * (fl + (1 - fl) * t / TUNE_PCM.hitRamp) : this.tonal;
      // The stick: on a modal wave the hit noise sits on top of the body and dies away exponentially (it does not cross-fade).
      const hn = this.modes ? HIT_NOISE[this.wave & 127] : undefined; this.noiseNow = hn === undefined ? 1 - this.tonalNow : (1 - this.tonal) + hn * this.hitK * Math.exp(-t / (HIT_TAU[this.wave & 127] ?? 0.008));
      if (this.fm) { // the frame's peaks are oscillators (their pitch moves with the note); the rest is band noise
        const fr = this.fm.f[Math.round(this.frameAt(t))], sh = Math.max(0, Math.min(1, fr![1]!)); this.tonalNow = Math.sqrt(sh); this.noiseNow = Math.sqrt(1 - sh);
        const sc = freq / 261.63; this.fA.set(this.fB); let e = 0;
        for (let i = 0; i < 4; i++) { const hz = fr![2 + 2 * i]! * 261.63 * sc, g = hz < this.rate * 0.45 ? 10 ** (fr![3 + 2 * i]! / 20) : 0; this.fHz[i] = hz; this.fB[i] = g; e += g * g; }
        const nrm = e > 0 ? 1 / Math.sqrt(e / 2) : 0; for (let i = 0; i < 4; i++) this.fB[i]! *= nrm; }
      const dens = this.density(t), native = this.octave * 261.63; let e = 0;
      if (dens) for (let k = 1; k <= this.hmax; k++) { const x = Math.log2(k * native); let j = 0; while (j < BAND_MID.length - 2 && x > BAND_MID[j + 1]!) j++;
        const u = Math.max(0, Math.min(1, (x - BAND_MID[j]!) / (BAND_MID[j + 1]! - BAND_MID[j]!))), d = x < BAND_MID[0]! ? dens[0] : dens[j]! + u * (dens[j + 1]! - dens[j]!);
        this.hgB[k] = 10 ** (d! / 20); e += this.hgB[k]! ** 2; }
      else { const p = slopeFor(bright / freq, this.hmax); for (let k = 1; k <= this.hmax; k++) { this.hgB[k] = 1 / k ** p; e += this.hgB[k]! ** 2; } }
      const norm = e > 0 ? 1 / Math.sqrt(e / 2) : 0; for (let k = 1; k <= this.hmax; k++) this.hgB[k]! *= norm; // unit RMS
      this.lpc = noiseCoef(bright * 32000 / this.rate);
      const airOn = this.air > 0; // a tonal wave: its noise is only the measured energy above its highest peak
      if (this.nb && (this.tonalNow < 1 || this.noiseNow > 0 || airOn)) { // band filters for the noise: centers move with the note (the wave is resampled)
        const dens = this.density(t), sc = freq / this.octave / 261.63;
        if (dens) for (let b = 0; b < 7; b++) { const lo = Math.max(40, BAND_EDGES[b]!) * sc, hi = BAND_EDGES[b + 1]! * sc, fc = Math.sqrt(lo * hi);
          // a 2-pole bandpass of Q 0.71 on unit white noise gives power ≈ (π/2)·fc/Q / (rate/2) · ...; weight to the band's measured share
          const on = fc < this.rate * 0.45, share = 10 ** (dens[b]! / 10) * (BAND_EDGES[b + 1]! - BAND_EDGES[b]!), passed = Math.PI * fc * 0.7071 / this.rate * 2;
          const keep = !airOn || BAND_EDGES[b]! >= this.air; this.nf[b] = on && keep ? Math.tan(Math.PI * fc / this.rate) : 0; this.nw[b] = on && keep ? Math.sqrt(share / passed) : 0; }
        if (dens && airOn) { let hi = 0; for (let b = 0; b < 7; b++) if (BAND_EDGES[b]! >= this.air) hi += 10 ** (dens[b]! / 10) * (BAND_EDGES[b + 1]! - BAND_EDGES[b]!); this.airMix = hi <= TUNE_PCM.airMax ? hi : 0; }
        // The bands alone cannot make a cliff (wave 53 is −61 dB below 375 Hz): steep edges around the bands that carry energy.
        if (dens && !airOn) { const e = dens.map((v, i) => v + 10 * Math.log10(BAND_EDGES[i + 1]! - BAND_EDGES[i]!)), top = Math.max(...e), on = e.map(v => v > top - 30);
          const lo = BAND_EDGES[on.indexOf(true)]! * sc, hi = BAND_EDGES[on.lastIndexOf(true) + 1]! * sc;
          this.eg[0] = lo > 30 ? Math.tan(Math.PI * Math.min(lo, this.rate * 0.45) / this.rate) : 0; this.eg[1] = hi < this.rate * 0.45 ? Math.tan(Math.PI * hi / this.rate) : 0; }
      }
      if (this.br) { // breath bands: centers move with the note like the rest of the resampled wave
        const T = BREATH_T, sc = freq / this.octave / 261.63; let i = 0; while (i < T.length - 2 && t > T[i + 1]!) i++; const u = Math.max(0, Math.min(1, (t - T[i]!) / (T[i + 1]! - T[i]!))); let tot = 0;
        for (let b = 0; b < 7; b++) { const fc = Math.sqrt(Math.max(40, BAND_EDGES[b]!) * BAND_EDGES[b + 1]!) * sc, on = fc < this.rate * 0.45, d = this.br[i]![b]! + u * (this.br[i + 1]![b]! - this.br[i]![b]!), share = on ? 10 ** (d / 10) : 0;
          this.bf[b] = on ? Math.tan(Math.PI * fc / this.rate) : 0; this.bw[b] = on ? Math.sqrt(share / (Math.PI * fc * 0.7071 / this.rate * 0.5)) : 0; tot += share; }
        this.bTone = Math.sqrt(Math.max(0.3, 1 - tot)); }
      if (this.pk) { // peak levels at wave time t, unit RMS; partials past 0.45·rate stay silent
        const [r, lv] = this.pk, base = freq / this.octave; this.pA.set(this.pB); let e = 0;
        if (this.modes) { const tt = Math.max(0, t - 0.008); for (let i = 0; i < r.length; i++) { const m = this.modes[i], g = r[i]! * base < this.rate * 0.45 ? 10 ** ((m![1]! - m![2]! * tt) / 20) : 0; this.pB[i] = g; e += g * g; } } else {
        const ok = lv.map((v, i) => [[0.02, 0.1, 0.4][i], v] as const).filter(([, v]) => v);
        let a = ok[0], z = ok[ok.length - 1]; for (let i = 0; i + 1 < ok.length; i++) if (t >= ok[i]![0]! && t <= ok[i + 1]![0]!) { a = ok[i]; z = ok[i + 1]; }
        const f = z![0]! > a![0]! ? Math.max(0, Math.min(1, (t - a![0]!) / (z![0]! - a![0]!))) : 0;
        for (let i = 0; i < r.length; i++) { const g = r[i]! * base < this.rate * 0.45 ? 10 ** ((a![1]![i]! + f * (z![1]![i]! - a![1]![i]!)) / 20) : 0; this.pB[i] = g; e += g * g; } }
        // The strike: the peaks were measured over 0.25 s and miss the first tens of ms. Until 0.1 s, tilt them toward
        // the wave's measured brightness at 10 ms (survey centroid), fading out by 0.1 s;
        if (TUNE_PCM.attackTilt && this.tilt && t < 0.1 && this.cV.length && this.cT[0]! <= 0.011) {
          const target = this.cV[0]! / 261.63 * ((this.wave & 127) === 33 ? 1 : TUNE_PCM.drumTilt), w = 1 - t / 0.1; let lo = 0, hi = 4;
          const cen = (al: number) => { let n = 0, d = 0; for (let i = 0; i < r.length; i++) { const g = this.pB[i]! * r[i]! ** al; n += g * g * r[i]!; d += g * g; } return d > 0 ? n / d : 0; };
          if (cen(0) < target) { for (let it = 0; it < 24; it++) { const m = (lo + hi) / 2; if (cen(m) < target) lo = m; else hi = m; } const al = lo * w; e = 0; for (let i = 0; i < r.length; i++) { this.pB[i]! *= r[i]! ** al; e += this.pB[i]! ** 2; } }
        }
        const nrm = e > 0 ? 1 / Math.sqrt(e / 2) : 0; for (let i = 0; i < r.length; i++) this.pB[i]! *= nrm;
      }
    }
    { const f = ((this.n & 31) + 1) / 32; for (let k = 1; k <= this.hmax; k++) this.hg[k] = this.hgA[k]! + (this.hgB[k]! - this.hgA[k]!) * f; this.dbCur = this.dbA + (this.dbNow - this.dbA) * f; }
    let tone = 0;
    if (this.fm) { const fr = ((this.n & 31) + 1) / 32; for (let i = 0; i < 4; i++) { this.fPh[i] = (this.fPh[i]! + this.fHz[i]! / this.rate) % 1; tone += (this.fA[i]! + (this.fB[i]! - this.fA[i]!) * fr) * Math.sin(2 * Math.PI * this.fPh[i]!); } }
    else if (this.pk && this.tonalNow > 0) { // each peak is its own oscillator: a rotation by its frequency every sample
      const r = this.pk[0], fr = ((this.n & 31) + 1) / 32, base = 2 * Math.PI * freq / this.octave / this.rate, pc = this.pc!, ps = this.ps!;
      for (let i = 0; i < r.length; i++) { const w = base * r[i]!, c = Math.cos(w), sn = Math.sin(w), x = pc[i]! * c - ps[i]! * sn, y = pc[i]! * sn + ps[i]! * c;
        const m = 1 / Math.sqrt(x * x + y * y); pc[i] = x * m; ps[i] = y * m; tone += (this.pA[i]! + (this.pB[i]! - this.pA[i]!) * fr) * y; }
    } else if (this.tonalNow > 0 && this.hmax > 0) {
      const th = 2 * Math.PI * this.phase, c2 = 2 * Math.cos(th); let s1 = 0, s0 = Math.sin(th);
      for (let k = 1; k <= this.hmax; k++) { tone += this.hg[k]! * s0; const nx = c2 * s0 - s1; s1 = s0; s0 = nx; }
    }
    // A drum hit is already sounding at sample 0: band filters that start empty take ~10 ms to fill, which ate the thump.
    if (this.n === 0 && this.nb && WARM_WAVES.has(this.wave & 127)) for (let k = 0; k < 1500; k++) { const v = this.bandNoise(); this.npow += (v * v - this.npow) * 0.0016; }
    let noise: number;
    if (this.nb) { // noise through one band filter per measured band (the breath of Flute 1 sits at 0.9-1.5 kHz, not low)
      noise = this.bandNoise();
      this.npow += (noise * noise - this.npow) * 0.0016; noise *= 0.9 / Math.sqrt(this.npow + 1e-9);
    } else {
      this.lp1 += this.lpc * (this.rand() - this.lp1); this.lp2 += this.lpc * (this.lp1 - this.lp2);
      noise = 1.6 * this.lp2 / Math.sqrt(this.lpc / 4 + 1e-6); // about the level of the tone
    }
    this.phase = (this.phase + freq / this.rate) % 1; this.n++;
    if (this.air > 0) tone = tone * Math.sqrt(1 - this.airMix) + noise * Math.sqrt(this.airMix);
    let br = 0;
    if (this.br) for (let b = 0; b < 7; b++) { if (!this.bw[b]) continue; let y = this.rand() * 1.7320508; const g = this.bf[b], R2 = 0.7071, d = 1 + R2 * g! + g! * g!;
      for (let st = 0; st < 2; st++) { const i = 4 * b + 2 * st; // two Q 1.41 bandpasses in series: 12 dB per octave outside the band
        const hp = (y - (R2 + g!) * this.bs[i]! - this.bs[i + 1]!) / d, v1 = g! * hp, bp = v1 + this.bs[i]!; this.bs[i] = bp + v1; const v2 = g! * bp; this.bs[i + 1]! += 2 * v2; y = bp * R2; }
      br += this.bw[b]! * y; }
    if (this.br) tone *= this.bTone;
    return this.cg * (this.tonalNow * tone + this.noiseNow * noise + br) * PCM_LEVEL * this.gain * 10 ** (this.dbCur / 20);
  }
  private lpc = 0.3; private octave = 1; private dbCur = 0;
  private fm: { loop: [number, number] | null; f: number[][] } | null = null; private fA = new Float64Array(4); private fB = new Float64Array(4); private fHz = new Float64Array(4); private fPh = new Float64Array(4);
  private br: number[][] | null = null; private bf = new Float64Array(7); private bw = new Float64Array(7); private bs = new Float64Array(28); private bTone = 1;
  private npow = 1; private nb = false; private le: [number, readonly number[]] | null = null; private tilt = false; private wave = 0; private air = 0; private airMix = 0; private se: readonly number[] | null = null; private nf = new Float64Array(7); private nw = new Float64Array(7); private nl = new Float64Array(7); private nbp = new Float64Array(7); private nl2 = new Float64Array(7); private nbp2 = new Float64Array(7); private eg = [0, 0]; private es = new Float64Array(8);
  private pk: [readonly number[], readonly ((readonly number[]) | null)[]] | null = null; private pc: Float64Array | null = null; private ps: Float64Array | null = null;
  private pa = new Float64Array(24); private pA = new Float64Array(24); private pB = new Float64Array(24);
}
