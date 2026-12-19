// SPDX-License-Identifier: Apache-2.0
/**
 * SPIKE: one note of an MT-32 timbre, rendered offline from the curves measured in docs/ESTUDO.md §4.
 * Our own model, not a port: envelopes ramp in the 0-100 level scale, levels map to dB by the measured table,
 * the filter is two cascaded lowpasses placed where the measurements put the cutoff. PCM partials are a
 * placeholder burst until F3.
 */
import { panGains, panPlace } from "./mix.ts";
import { STRUCTURE_MIX, STRUCTURE_PCM, type PartialParams, type Timbre } from "./timbre.ts";
import { makePcmVoice, pcmLevelFix, DRUM_PEAKS, drumAlias, type PcmPlayer } from "./pcm.ts";

/** Calibration knobs (spike): cutoff offset in units and the saw's spectral slope. */
/** The MT-32 vibrato is a triangle (measured: linear ramps). It starts at 0 and takes the first half cycle to reach the
 *  top, then swings full height: the vibrato seems to fade in over the first ~0.1 s (Bassoon, Sax 2: "diferença no pitch"). */
export function lfoTri(p: number) { if (p < 0.5) return 2 * p; const q = (p - 0.5) % 1; return q < 0.5 ? 1 - 4 * q : -3 + 4 * q; }
export const TUNE = { fast: 1, hFloor: 1e-3, partLevel: 0, lfoGate: 1, lfoTri: 1, kfPitch: 1, holdFull: 1, peHold: 1, noSusIgnoresOff: 1, shelfDb: 7, shelfHz: 7000, hCap: 64, hTop: 0.81, absLevel: 1, tvaNewPcm: 1, resHi: 1, subCutOn: 1, lfoK: 0.0057, peVeloOn: 1, tvaOld: 1, peDepthR6: 1, subK: 0.45, cutoffShift: 0, sawExp: 1, squareExp: 1, ringMixK: 1.12, ringK: 1.78 };
/** TVF cutoff as log2 of the harmonic number, per filter units (55-122), fitted to the reference for each waveform (ESTUDO §9). */
const CUT_SAW: [number, number][] = [[55, -0.17], [60, 0.18], [65, 0.34], [70, 0.79], [75, 1.12], [80, 1.34], [85, 1.44], [90, 1.84], [95, 2.02], [100, 2.42], [122, 3.18]];
const CUT_SQUARE: [number, number][] = [[55, 1.4], [60, 1.58], [70, 1.98], [80, 2.36], [90, 2.88], [100, 3.62], [122, 4.38]];
const cutoffOct = (u: number, saw: boolean) => {
  const t = saw ? CUT_SAW : CUT_SQUARE; let i = 1; while (i < t.length - 1 && u > t[i]![0]) i++;
  const [u0, c0] = t[i - 1]!, [u1, c1] = t[i]!; return c0 + (c1 - c0) * (u - u0) / (u1 - u0);
};
/** Extra dB for a harmonic at a = frequency / sample rate: the LA32 keeps harmonics almost to Nyquist and folds the
 *  ones above it back, softly (measured on squares at 1-3 kHz, ESTUDO §9.2). The recurrence aliases them by itself. */
const topRolloff = (a: number) => a <= 0.344 ? 0 : a <= 0.5 ? -12 * ((a - 0.344) / 0.147) ** 2 : -14 - 48 * (a - 0.5);
const TVF_ORDER = 3.25; // about 20 dB per octave past the cutoff
/** The filter's gain at x octaves from the cutoff (with its resonance peak), as a table per resonance: linear steps of
 *  1/256 octave from FT_MIN, read with linear interpolation (within 1e-5 of the formula). */
const FT_MIN = -10, FT_STEPS = 256, FT_LAST = 20 * FT_STEPS, FILTER_TABLES = new Map<number, Float64Array>();
function filterTable(res: number) {
  let t = FILTER_TABLES.get(res); if (t) return t;
  t = new Float64Array(FT_LAST + 1);
  for (let i = 0; i <= FT_LAST; i++) { const x = FT_MIN + i / FT_STEPS; t[i] = 10 ** ((-10 * Math.log10(1 + 2 ** (2 * TVF_ORDER * x)) + res * Math.exp(-((x / 0.35) ** 2))) / 20); }
  FILTER_TABLES.set(res, t); return t;
}
/** log2 of the harmonic number on the f/2 grid (j / 2). */
const BASES = new Map<string, Float64Array>();
const LOG2_HALF = Float64Array.from({ length: 1030 }, (_, j) => j ? Math.log2(j / 2) : 0);
const lerpTable = (pts: [number, number][], x: number) => {
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i]![0]) { const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return pts[pts.length - 1]![1];
};
// Pure, so the results are kept per table (a voice asks for the same few times on every sample).
const LOG_TABLES = new WeakMap<[number, number][], { log: [number, number][]; memo: Map<number, number> }>();
const logLerp = (pts: [number, number][], x: number) => {
  if (x <= 0) return 0;
  let e = LOG_TABLES.get(pts); if (!e) LOG_TABLES.set(pts, e = { log: pts.map(([a, b]) => [a, Math.log(Math.max(b, 1e-5))]), memo: new Map() });
  let v = e.memo.get(x); if (v === undefined) { v = Math.exp(lerpTable(e.log, x)); e.memo.set(x, v); } return v;
};
/**
 * Seconds of one envelope segment per time value. It barely depends on the size of the jump (measured: at 50 a
 * 10-unit step takes 0.19 s, a 100-unit one 0.28 s), and rising and falling share it. Release has its own scale.
 */
export const TIME: [number, number][] = [[0, 0.0045], [1, 0.0045], [3, 0.005], [5, 0.006], [8, 0.008], [10, 0.0095], [20, 0.0229], [30, 0.052], [40, 0.123], [50, 0.292], [60, 0.69], [70, 1.64], [80, 3.89], [90, 9.27], [100, 11.9]];
export const RELEASE: [number, number][] = [[0, 0.0005], [10, 0.0036], [20, 0.009], [30, 0.021], [40, 0.052], [50, 0.125], [60, 0.307], [70, 0.696], [80, 1.63], [90, 3.74], [100, 8.6]];
const jump = (from: number, to: number) => 0.65 + 0.35 * Math.min(1, Math.abs(to - from) / 30);
/** The TVA level parameter 0-100 to dB (measured). */
export const LEVEL_DB: [number, number][] = [[10, -46.3], [20, -32.7], [30, -24.8], [40, -18.8], [50, -14.3], [60, -10.5], [70, -7.5], [80, -4.5], [90, -2.26], [100, 0]];
const levelGain = (l: number) => l <= 0 ? 0 : l < 10 ? (l / 10) * 10 ** (-46.3 / 20) : 10 ** (lerpTable(LEVEL_DB, l) / 20);
/** Envelope levels are linear in dB: 0.36 dB per unit below 100, and 0 is silence. */
const envGain = (l: number) => l <= 0 ? 0 : 10 ** (-0.018 * (100 - l)) * Math.min(1, l / 4);
const VELO_DB: [number, number][] = [[0, -37.6], [32, -28.5], [64, -18.8], [100, -8.3], [127, 0]];
const veloDb = (sens: number, vel: number) => { const k = Math.abs(sens - 50) / 50, f = lerpTable(VELO_DB, vel); return sens >= 50 ? k * f : k * (-37.6 - f); };
const BIAS_COEFF = [255, 187, 137, 100, 74, 54, 40, 29, 21, 15, 10, 5, 0];
const biasDb = (point: number, level: number, note: number) => { const key = 33 + (point & 63), oct = point < 64 ? (key - note) / 12 : (note - key) / 12; return oct > 0 ? -BIAS_COEFF[Math.min(level, 12)]! * 0.141 * oct : 0; };
const PITCH_KF = [-1, -0.5, -0.25, 0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2, 1.00073, 1.00415];
const TVF_KF = [-21, -10, -5, 0, 2, 5, 8, 10, 13, 16, 18, 21, 26, 32, 42].map(v => v / 21);
const TVF_BIAS = [85, 42, 21, 16, 10, 5, 2, 0, -2, -5, -10, -16, -21, -74, -85];

/** An envelope over the 0-100 scale: a start level, then [time value, level] segments; sustains on the last unless told. */
class Env {
  private ss: number | undefined; private seg = 0; private t = 0; private from: number; value: number; released = false; private rel: { secs: number; from: number; to: number } | null = null;
  private segs: { secs: (from: number, to: number) => number; to: number }[]; private sustain: boolean;
  constructor(start: number, segs: { secs: (from: number, to: number) => number; to: number }[], sustain: boolean) { this.segs = segs; this.sustain = sustain; this.from = this.value = start; }
  next(dt: number) {
    if (this.rel) { this.t += dt; const k = this.rel.secs <= 0 ? 1 : Math.min(1, this.t / this.rel.secs); this.value = this.rel.from + (this.rel.to - this.rel.from) * k; return this.value; }
    while (this.seg < this.segs.length) {
      const s = this.segs[this.seg], secs = this.ss ??= s!.secs(this.from, s!.to); // fixed for the segment
      if (this.t + dt < secs) { this.t += dt; this.value = this.from + (s!.to - this.from) * this.t / secs; return this.value; }
      dt -= secs - this.t; this.t = 0; this.from = this.value = s!.to; this.seg++; this.ss = undefined;
      if (this.seg === this.segs.length && !this.sustain) this.release(0, 0);
    }
    return this.value;
  }
  /** byRate: the TVA release falls at a fixed speed, so `secs` is the time for a full 100-unit fall (ESTUDO §9). */
  release(secs: number, to: number, byRate = false) { if (this.rel) return; this.rel = { secs: byRate ? secs * Math.abs(this.value - to) / 100 : secs, from: this.value, to }; this.t = 0; }
}

/** The TVA in dB (tools/measure/tva-floor.mjs, tva-short.mjs, tva-seg.mjs). Levels sit at 0.36 dB per unit, so level 0
 *  is −36 dB; under it the sound keeps fading slowly (about 16 dB/s), the faint tail the LA32 leaves. The release falls
 *  36 dB per release time, and so does a last segment that falls to 0: the LA32 times that one like a release. */
const DB_TO_LN = Math.LN10 / 20, SEMI_LN = Math.LN2 / 12;
const TVA_ZERO = -44, TVA_FLOOR = -90, TAIL_RATE = 16; // the fall keeps its speed to about −44 dB before the tail
class TvaEnv {
  private ss: number | undefined; private seg = 0; private t = 0; private fromU: number; private fromDb: number; private db: number;
  private rel: { rate: number } | null = null; private done = false;
  private segs: { secs: (from: number, to: number) => number; to: number }[]; private sustain: boolean;
  constructor(segs: { secs: (from: number, to: number) => number; to: number }[], sustain: boolean) { this.segs = segs; this.sustain = sustain; this.fromU = 0; this.fromDb = this.db = -40; }
  private target(u: number) { return u > 0 ? -0.36 * (100 - u) : TVA_ZERO; }
  /** A fall to level 0 is timed for 36 dB (to −36) and keeps that speed down to TVA_ZERO. */
  private stretch(fromDb: number, u: number) { return u > 0 ? 1 : Math.max(1, (fromDb - TVA_ZERO) / Math.max(1e-6, fromDb + 36)); }
  next(dt: number) {
    if (this.rel) this.db -= (this.db > TVA_ZERO ? this.rel.rate : TAIL_RATE) * dt;
    else if (this.done) { if (this.db <= TVA_ZERO + 1e-9) this.db -= TAIL_RATE * dt; }
    else while (this.seg < this.segs.length) {
      const s = this.segs[this.seg], secs = this.ss ??= s!.secs(this.fromU, s!.to) * this.stretch(this.fromDb, s!.to), to = this.target(s!.to);
      if (this.t + dt < secs) { this.t += dt; this.db = this.fromDb + (to - this.fromDb) * this.t / secs; break; }
      dt -= secs - this.t; this.t = 0; this.fromU = s!.to; this.fromDb = this.db = to; this.seg++; this.ss = undefined;
      if (this.seg === this.segs.length) { if (this.sustain) this.done = true; else this.release(0); }
    }
    if (this.db < TVA_FLOOR) this.db = TVA_FLOOR;
    return this.db <= TVA_FLOOR ? 0 : Math.exp(this.db * DB_TO_LN);
  }
  /** secs: the release time for a 100-unit (36 dB) fall. */
  release(secs: number) { if (this.rel) return; this.rel = { rate: secs > 0 ? 36 / secs : 1e9 }; }
}

// Round-6 TVA, kept only to compare (TUNE.tvaOld).
/** The TVA in dB (tools/measure/tva-floor.mjs). Levels sit at 0.36 dB per unit, but a fall to level 0 aims much deeper
 *  (about −80 dB) in the same time, and the release falls 36 dB per release time toward it. Once a fall is 38 dB below where it began, it
 *  goes no faster than 16 dB/s: the faint tail the LA32 leaves after the note. */
const R6_FLOOR = -80, R6_TAIL_DB = -38, R6_TAIL = 16;
class TvaEnvR6 {
  private ss: number | undefined; private seg = 0; private t = 0; private fromU: number; private fromDb: number; private db: number; out: number;
  private rel: { rate: number } | null = null; private tail = -38;
  private segs: { secs: (from: number, to: number) => number; to: number }[]; private sustain: boolean;
  constructor(segs: { secs: (from: number, to: number) => number; to: number }[], sustain: boolean) { this.segs = segs; this.sustain = sustain; this.fromU = 0; this.fromDb = this.db = this.out = -40; }
  private target(u: number) { return u > 0 ? -0.36 * (100 - u) : R6_FLOOR; }
  next(dt: number) {
    if (this.rel) this.db = Math.max(R6_FLOOR, this.db - this.rel.rate * dt);
    else while (this.seg < this.segs.length) {
      const s = this.segs[this.seg], secs = this.ss ??= s!.secs(this.fromU, s!.to), to = this.target(s!.to);
      if (this.t + dt < secs) { this.t += dt; this.db = this.fromDb + (to - this.fromDb) * this.t / secs; break; }
      dt -= secs - this.t; this.t = 0; this.fromU = s!.to; this.fromDb = this.db = to; this.seg++; this.ss = undefined; this.tail = this.db + R6_TAIL_DB;
      if (this.seg === this.segs.length && !this.sustain) this.release(0);
    }
    // Falls below the tail level are slowed; rises follow at once.
    this.out = this.db >= this.out || this.out > this.tail ? this.db : Math.max(this.db, this.out - R6_TAIL * dt);
    return this.out <= R6_FLOOR + 0.5 ? 0 : Math.exp(this.out * DB_TO_LN);
  }
  /** secs: the release time for a 100-unit (36 dB) fall; it keeps going toward the floor at that rate. */
  release(secs: number) { if (this.rel) return; this.rel = { rate: secs > 0 ? 36 / secs : 1e9 }; this.tail = this.out + R6_TAIL_DB; }
}

class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  lowpass(f: number, q: number, rate: number) { const w = 2 * Math.PI * Math.min(f, rate * 0.45) / rate, a = Math.sin(w) / (2 * q), c = Math.cos(w), n = 1 + a; this.b0 = (1 - c) / 2 / n; this.b1 = (1 - c) / n; this.b2 = this.b0; this.a1 = -2 * c / n; this.a2 = (1 - a) / n; }
  run(x: number) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
const blep = (t: number, dt: number) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;

class PartialVoice {
  private phase = 0; private lfoPhase = 0; private age = 0; private lfoStart = 0; private hg = new Float64Array(1030); private hg0 = new Float64Array(1030); private hg1 = new Float64Array(1030); private hmax = 1; private hmax1 = 1; private odd0 = false; private odd1 = false; private lfoHz?: number; private bk = [NaN, 0, 0, 0, 0, 0, 0]; private hiw = 1; private still = false;
  private amp0 = 0; private amp1 = 0; private fv = 0; private freq = 0; private rc = 1; private rs = 0; private pc = 1; private ps = 0; private n = 0; private seed = 12345;
  /** Pitch bend in semitones (the part's bender range × the wheel), heard only when the partial's bender switch is on. */
  bend = 0;
  private tva: TvaEnv | TvaEnvR6; private tvf: Env; private pitch: Env; private gain: number; private baseSemis: number; private cutoffBase: number; private envUnits: number; private pitchDepth: number; private over: number;
  private p: PartialParams; private pcm: boolean; private pcmVoice: PcmPlayer | null; private note: number; private rate: number;
  constructor(p: PartialParams, pcm: boolean, note: number, vel: number, rate: number, sustain: boolean) {
    this.p = p; this.pcm = pcm; this.note = note; this.rate = rate; this.pcmVoice = pcm ? makePcmVoice(p.wg.pcmWave, rate, p.wg.coarse) : null;
    const { wg, tva, tvf, pitchEnv: pe } = p;
    // Envelope times (tools/measure/tva-keyfollow.mjs): keyfollow speeds high notes by 2^(oct·e), e = 0.077/0.18/0.36/0.72
    // for 1-4; time-velocity shortens only the attack, by 2^(−(vel−64)/64·v), v = 0.39·2.27^(sens−2).
    const KF_E = [0, 0.077, 0.177, 0.36, 0.72], keyScale = (kf: number) => 2 ** (-(note - 60) / 12 * (KF_E[Math.min(4, kf)] ?? 0.72));
    const veloScale = (velo: number) => velo ? 2 ** (-(vel - 64) / 64 * 0.39 * 2.27 ** (velo - 2)) : 1;
    const timeScale = (kf: number, _velo: number) => keyScale(kf);
    const tvaK = timeScale(tva.envTimeKeyfollow, tva.envTimeVelo), tvfK = timeScale(tvf.envTimeKeyfollow, 0), peK = timeScale(pe.timeKeyfollow, 0);
    const seg = (_table: unknown, T: number, k: number) => (from: number, to: number) => logLerp(TIME, T) * k * jump(from, to);
    this.lfoStart = pe.time.slice(0, 3).reduce((a, T) => a + logLerp(TIME, T) * peK, 0);
    // A TVA step that keeps its level is a plain wait of the full time (measured on the samba whistles: T 52 holds 0.33 s,
    // T 37 0.09 s), not 0.65 of it. Only on synth partials of timbres without sustain, so approved timbres keep their timing.
    const segA = TUNE.holdFull && !pcm && !sustain ? (_t: unknown, T: number, k: number) => (from: number, to: number) => logLerp(TIME, T) * k * (from === to ? 1 : jump(from, to)) : seg;
    this.tva = TUNE.tvaOld && !(TUNE.tvaNewPcm && pcm && tva.level4[3] === 0) ? new TvaEnvR6(tva.time.slice(0, 4).map((T, i) => ({ secs: segA(TIME, T, i ? tvaK : tvaK * veloScale(tva.envTimeVelo)), to: tva.level4[i]! })), sustain) : new TvaEnv(tva.time.slice(0, 4).map((T, i) => ({ secs: i === 3 && tva.level4[3] === 0
      ? (from: number) => logLerp(RELEASE, T) * tvaK * from / 100 // a last fall to silence runs at release speed (measured)
      : segA(TIME, T, i ? tvaK : tvaK * veloScale(tva.envTimeVelo)), to: tva.level4[i]! })), sustain);
    this.tvf = new Env(0, tvf.time.slice(0, 4).map((T, i) => ({ secs: seg(TIME, T, tvfK), to: tvf.level[i]! })), sustain);
    this.pitch = new Env(pe.level[0], pe.time.slice(0, 3).map((T, i) => ({ secs: seg(TIME, T, peK), to: pe.level[i + 1]! })), (TUNE.peHold && (!pcm || DRUM_PEAKS.has(drumAlias(wg.pcmWave) & 127))) || sustain); // the pitch holds its last level without sustain (measured: Mt HiConga); only on the drum waves still open, so the "igual" ones stay
    const db = veloDb(tva.velo, vel) + biasDb(tva.biasPoint1, tva.biasLevel1, note) + biasDb(tva.biasPoint2, tva.biasLevel2, note);
    this.gain = levelGain(tva.level) * 10 ** (db / 20);
    this.baseSemis = (wg.coarse - 36) + (wg.fine - 50) / 100 + (note - 60) * PITCH_KF[wg.keyfollow]!;
    const biasOct = (() => { const key = 33 + (tvf.biasPoint & 63), oct = tvf.biasPoint < 64 ? (key - note) / 12 : (note - key) / 12; return oct > 0 ? -oct * TVF_BIAS[tvf.biasLevel]! * 0.7 : 0; })(); // units; levels below 7 darken away from the point (measured)
    this.cutoffBase = tvf.cutoff + biasOct; this.envUnits = 72 * (tvf.envDepth / 100) ** 1.17 * Math.max(0, 1 + 0.93 * (tvf.envVelo / 100) * (vel - 64) / 64);
    // Pitch envelope (tools/measure/pitch-env.mjs): 50·2^(d−10) semitones for a full 50-unit swing; velocity sensitivity
    // 1-3 takes away up to 0.25/0.5/1 of it at velocity 0 (none at 127).
    this.pitchDepth = pe.depth ? (TUNE.peDepthR6 ? 0.1 * 2 ** (pe.depth - 1) : 50 * 2 ** (pe.depth - 10)) * (TUNE.peVeloOn ? 1 - [0, 0.24, 0.49, 0.99][Math.min(3, pe.velo)]! * (127 - vel) / 127 : 1) : 0;
    // Pulse width (ESTUDO §9): width 0-255 = PW·2.55 + (velocity − 64)·(PWVS − 7). Up to 128 it is a square; above,
    // the duty falls by ×0.762 every 25.5 steps (0.38 at PW 60, 0.128 at PW 100). Wider settings drop the saw an octave.
    const w = Math.max(0, Math.min(255, wg.pulseWidth * 2.55 + (vel - 64) * (wg.pulseVelo - 7))), over = Math.max(0, w - 127.5);
    this.over = over; // above 128: the duty narrows and the saw drops an octave (f/2 at -11 dB at PW 55, -4 at 60, 0 from 65)
  }
  /** Harmonic weights on the f/2 grid before the filter (static for a voice: sub and duty depend on the key and settings). */
  private base?: Float64Array; private bSaw = false; private bSub = NaN; private bDuty = NaN;
  private baseFor(saw: boolean, sub: number, duty: number) {
    if (this.base && saw === this.bSaw && sub === this.bSub && duty === this.bDuty) return this.base;
    const ck = `${saw}:${sub}:${duty}`; let b = BASES.get(ck);
    if (!b) { b = new Float64Array(1030); if (BASES.size > 256) BASES.clear(); BASES.set(ck, b);
    for (let j = 1; j < 1030; j++) { const k = j / 2, odd = (j & 1) === 1, low = j === 1 ? 1 : 0.9 * k ** -1.3;
      b[j] = saw ? (odd ? sub * low : (1 - sub) / k ** TUNE.sawExp + sub * low) : Math.abs(Math.sin(Math.PI * k * duty)) * 2 / k ** TUNE.squareExp; } }
    this.base = b; this.bSaw = saw; this.bSub = sub; this.bDuty = duty; return b;
  }
  release() {
    const { tva, tvf, pitchEnv: pe } = this.p;
    this.tva.release(logLerp(RELEASE, tva.time[4]));
    this.tvf.release(logLerp(RELEASE, tvf.time[4]), 0);
    this.pitch.release(logLerp(TIME, pe.time[3]), pe.level[4]);
  }
  next(): number {
    const { lfo, wg, tvf } = this.p;
    // Control rate: the envelopes, the vibrato and the pitch move every 4 samples (8 kHz, far above anything they do);
    // the loudness ramps between those points, so it has no steps.
    const tick = this.n & 3;
    if (tick === 0) {
      const dt = 4 / this.rate; this.amp0 = this.amp1; this.amp1 = this.tva.next(dt) * this.gain; const pv = this.pitch.next(dt); this.fv = this.tvf.next(dt);
      // The vibrato waits for the pitch envelope's T1-T3 at full time, even at depth 0 (measured: Bassoon, Sax 2; lfoonset)
      this.age += dt; if (!TUNE.lfoGate || this.age >= this.lfoStart) this.lfoPhase += (this.lfoHz ??= 1.6 * 2.34 ** ((lfo.rate - 50) / 10)) * dt;
      const semis = this.baseSemis + (wg.bender ? this.bend : 0) + this.pitchDepth * (pv - 50) / 50 + TUNE.lfoK * lfo.depth * (TUNE.lfoTri ? lfoTri(this.lfoPhase) : Math.sin(2 * Math.PI * this.lfoPhase));
      const freq = 261.63 * Math.exp(semis * SEMI_LN);
      if (freq !== this.freq) { this.freq = freq; const d = Math.PI * freq / this.rate; this.rc = Math.cos(d); this.rs = Math.sin(d); }
    }
    const amp = this.amp0 + (this.amp1 - this.amp0) * (tick + 1) / 4, freq = this.freq, fv = this.fv;
    let s: number;
    if (this.pcmVoice) { // the TVF does not touch PCM partials (measured: same brightness and level from cutoff 100 to 40)
      s = this.pcmVoice.next(freq);
    } else {
      // Additive oscillator with the cutoff built into the harmonic amplitudes (ESTUDO §4: flat, then a cliff).
      if ((this.n & 15) === 0) {
        const units = this.cutoffBase + TUNE.cutoffShift + this.envUnits * fv / 100;
        // Cutoff in harmonics: set by the key and TVF keyfollow only; coarse tuning moves it with the pitch (ESTUDO §9).
        // The key moves it against the pitch keyfollow, not against 1: with the pitch fixed (keyfollow 0) the reference
        // sounds the same on every key (samba whistles, ESTUDO §9.15).
        const kfOct = (this.note - 60) / 12 * (TVF_KF[tvf.keyfollow]! - (TUNE.kfPitch ? PITCH_KF[wg.keyfollow] : 1)!), u = units + kfOct / 0.0576;
        // Below about 55 units the cutoff sits under the fundamental: only a sine is left, 0.76 dB quieter per unit.
        const saw = (wg.waveform & 1) === 1, c = cutoffOct(Math.max(55, u), saw), d55 = Math.max(0, 55 - u), below = Math.max(-42, -0.76 * d55 - (saw ? 4 : 1.5) * Math.min(1, d55 / 3)); // continuous at 55: no step when the envelope crosses it // floors near -42 dB (measured)
        // Stronger resonance on the narrowest pulse (PW 98+), where the measured peak outgrows ours (Funny Vox). Elsewhere the
        // weaker curve stays: raising it everywhere moved 10 timbres rated equal (Oboe, Engl Horn, Sax 4, Sho...).
        const res = tvf.resonance * 0.25 + (wg.pulseWidth >= 98 ? TUNE.resHi * Math.max(0, tvf.resonance - 20) : 0);
        // The saw's lower octave fades as the cutoff falls and is gone at 52 and below (tools/measure/saw-sub-cutoff.mjs).
        // Measured with a fixed cutoff only; with a filter envelope the round-6 behaviour stays (it was rated equal).
        const subCut = !TUNE.subCutOn || tvf.envDepth > 0 ? 0 : u <= 52 ? -90 : TUNE.subCutOn === 2 ? (u >= 72 ? 0 : -(72 - u) * TUNE.subK - (u < 59 ? (59 - u) * 1.4 : 0)) : 0;
        // The oscillator runs on a grid of f/2 (index j): even j are the harmonics k = j/2, odd j only sound when a wide
        // pulse width drops the saw an octave (ESTUDO §9.2).
        const max = freq < this.rate * 0.49 ? Math.max(1, Math.min(TUNE.hCap, Math.floor(this.rate * TUNE.hTop / freq))) : 0, overEff = this.over,
          // by key (not by pitch), the octave drop fades: about -10 dB from key 78, gone from key 84 (ESTUDO §9.2)
          keyCut = this.note <= 72 ? 1 : this.note >= 84 ? 0 : this.note <= 78 ? 1 - 0.7 * (this.note - 72) / 6 : 0.3 * (84 - this.note) / 6,
          sub = saw ? Math.min(1, overEff / 38) * keyCut : 0, duty = 0.5 * 0.762 ** (overEff / 25.5);
        // Ramp from the last block's amplitudes to these over the 16 samples: a step every 16 samples buzzes at 2 kHz.
        // A block with the same inputs as the last one (a held note past its envelopes, vibrato below the treble roll-off)
        // has the same amplitudes: no ramp and nothing to recompute.
        const topJ = Math.min(2 * max + 1, Math.floor(0.688 * this.rate / freq)), K = this.bk, topFreq = topJ <= 2 * max ? freq : 0;
        if (K[0] === c && K[1] === max && K[2] === topJ && K[3] === sub && K[4] === subCut && K[5] === d55 && K[6] === topFreq) { if (!this.still) { this.hg0.set(this.hg1.subarray(0, this.hiw + 1)); this.still = true; } }
        else { K[0] = c; K[1] = max; K[2] = topJ; K[3] = sub; K[4] = subCut; K[5] = d55; K[6] = topFreq; this.still = false;
        const hiw = this.hiw; this.hg0.set(this.hg1.subarray(0, hiw + 1)); this.hg1.fill(0, 0, hiw + 1); this.hmax = 1; this.odd0 = this.odd1; this.odd1 = sub > 0;
        if (TUNE.fast) { // on tables: the voice's harmonic weights and the filter's shape for its resonance
          const base = this.baseFor(saw, sub, duty), ft = filterTable(res), subG = 10 ** (subCut / 20), topFrom = 0.344 * this.rate / freq;
          // Under 55 units only a sine is left: the first two grid points are capped at `below`, the rest fall 4 dB a unit.
          const capLow = d55 ? 10 ** (below / 20) : Infinity, rest = d55 ? 10 ** (-4 * d55 / 20) : 1;
          for (let j = 1; j <= 2 * max; j++) {
            const odd = (j & 1) === 1; if (odd && !sub) continue;
            const x = LOG2_HALF[j]! - c, fi = (x - FT_MIN) * FT_STEPS, i0 = fi | 0;
            let fg = fi <= 0 ? ft[0] : i0 >= FT_LAST ? ft[FT_LAST] : ft[i0]! + (ft[i0 + 1]! - ft[i0]!) * (fi - i0);
            if (d55) fg = j <= 2 ? Math.min(fg!, capLow) : fg! * rest;
            const k = j / 2, g = base[j]! * fg! * (k > topFrom ? 10 ** (topRolloff(k * freq / this.rate) / 20) : 1) * (odd ? subG : 1);
            if (g < TUNE.hFloor && x > 1) break; this.hg1[j] = g; this.hmax = j;
          }
        } else for (let j = 1; j <= 2 * max; j++) {
          const k = j / 2, odd = (j & 1) === 1; if (odd && !sub) continue;
          const low = j === 1 ? 1 : 0.9 * k ** -1.3; // the saw an octave down, measured (PW 70-100)
          const base = saw ? (odd ? sub * low : (1 - sub) / k ** TUNE.sawExp + sub * low) : Math.abs(Math.sin(Math.PI * k * duty)) * 2 / k ** TUNE.squareExp;
          const x = Math.log2(k) - c, top = topRolloff(k * freq / this.rate);
          const filt = -10 * Math.log10(1 + 2 ** (2 * TVF_ORDER * x)) + res * Math.exp(-((x / 0.35) ** 2)), extra = d55 ? (j <= 2 ? Math.min(filt, below) : filt - 4 * d55) : filt;
          const g = base * 10 ** ((extra + top + (odd ? subCut : 0)) / 20); if (g < 1e-4 && x > 1) break; this.hg1[j] = g; this.hmax = j;
        }
        this.hmax = Math.max(this.hmax, this.hmax1); this.hmax1 = this.hmax; if (this.hmax > this.hiw) this.hiw = this.hmax;
        for (let j = 1; j <= this.hmax; j++) this.hg[j] = this.hg1[j]! - this.hg0[j]!; // the block's ramp, per harmonic
        }
      }
      // Sum of the harmonics on the ramp from the last block's amplitudes: Σ(g0 + f·dg)·sin(jθ) = Σg0·sin + f·Σdg·sin.
      // Without the lower octave (no odd j) the sum runs on the harmonics alone, at twice the angle: half the work.
      const f = ((this.n & 15) + 1) / 16, g0 = this.hg0, dg = this.hg;
      let a0 = 0, a1 = 0;
      // The angle θ (half the note's frequency) as a turning pointer: no sine or cosine per sample.
      const pc = this.pc, ps = this.ps, odd = this.odd0 || this.odd1, cs = odd ? pc : 2 * pc * pc - 1, sn = odd ? ps : 2 * ps * pc, c2 = 2 * cs;
      if (this.still) { // one sum, the amplitudes held
        const step = odd ? 1 : 2; let s1 = 0, s0 = sn;
        for (let j = step; j <= this.hmax; j += step) { a0 += g0[j]! * s0; const nx = c2 * s0 - s1; s1 = s0; s0 = nx; }
      } else if (odd) {
        let s1 = 0, s0 = sn;
        for (let j = 1; j <= this.hmax; j++) { a0 += g0[j]! * s0; a1 += dg[j]! * s0; const nx = c2 * s0 - s1; s1 = s0; s0 = nx; }
      } else {
        let s1 = 0, s0 = sn;
        for (let j = 2; j <= this.hmax; j += 2) { a0 += g0[j]! * s0; a1 += dg[j]! * s0; const nx = c2 * s0 - s1; s1 = s0; s0 = nx; }
      }
      s = (a0 + f * a1) * 0.6;
    }
    { const c = this.pc * this.rc - this.ps * this.rs, sn = this.ps * this.rc + this.pc * this.rs; // turn by 2π·(f/2)/rate
      if ((this.n & 255) === 255) { const m = 1 / Math.hypot(c, sn); this.pc = c * m; this.ps = sn * m; } else { this.pc = c; this.ps = sn; } }
    this.n++;
    return s * amp;
  }
}

/** Absolute level of a timbre in dB (songs: the balance between instruments). Measured on 263 partials against the
 *  reference (songs/abs-part): synth partials sat 3 dB high plus 0.19 dB per resonance unit up to 24; PCM by wave
 *  (pcm.ts PCM_ABS_DB). Applied as one gain for the whole timbre, the mean over its partials, so the balance inside a
 *  timbre (approved by ear) stays as it is. */
function partialFix(t: Timbre, i: number) { const s = i < 2 ? t.structure12 : t.structure34, pcm = ((STRUCTURE_PCM[s]! >> (1 - (i & 1))) & 1) === 1, p = t.partials[i];
  return pcm ? -pcmLevelFix(p!.wg.pcmWave) : -(3.05 + 0.19 * Math.min(24, p!.tvf.resonance)); }
function partialFixes(t: Timbre) { const fix: number[] = []; for (let i = 0; i < 4; i++) if ((t.partialMask >> i) & 1) fix.push(partialFix(t, i)); return fix; }
export function timbreLevelDb(t: Timbre): number {
  if (!TUNE.absLevel) return 0; const fix = partialFixes(t);
  return fix.length ? fix.reduce((a, b) => a + b) / fix.length : 0;
}

/** Renders one note of a timbre (mono, pairs combined by their structures). */
/**
 * One playing note of a timbre, rendered block by block: the live form of renderNote. Call render() as often as needed,
 * release() when the key goes up (a timbre without sustain ignores it and plays its envelope to the end, as measured),
 * and drop the voice once `done`. `bend` is the pitch bend in semitones, read every 32 samples (the same grid as
 * renderNote's `bend` callback).
 */
export class NoteVoice {
  readonly rate: number; bend = 0; private bendAt: ((seconds: number) => number) | undefined;
  /** The panpot (0–14, 14 left) for stereo rendering: the part's, or the rhythm key's. */
  pan = 7;
  private voices: (PartialVoice | null)[]; private pg: number[]; private level: number; private mix12: string; private mix34: string;
  private b0: number; private b1: number; private b2: number; private a1: number; private a2: number; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0; private r1 = 0; private r2 = 0; private q1 = 0; private q2 = 0;
  private n = 0; private applied = 0; private released = false; private quiet = 0; private noSus: boolean;
  constructor(t: Timbre, note: number, vel: number, rate = 32000, bendAt?: (seconds: number) => number) {
    this.rate = rate; this.bendAt = bendAt; this.noSus = t.noSustain;
    this.voices = [0, 1, 2, 3].map(i => {
      if (!((t.partialMask >> i) & 1)) return null;
      const s = i < 2 ? t.structure12 : t.structure34, pcm = ((STRUCTURE_PCM[s]! >> (1 - (i & 1))) & 1) === 1;
      return new PartialVoice(t.partials[i]!, pcm, note, vel, rate, !t.noSustain);
    });
    this.level = 10 ** (timbreLevelDb(t) / 20);
    // TUNE.partLevel: each partial keeps its own level fix, where the timbre's mean lifts a synth partial 3.5 dB next to a PCM
    // one (measured: Acou Bass1 is as loud as its synth partial alone). Off: over the 59 mixed timbres it brings the level
    // error from 1.73 to 1.15 dB but is worse on 10 (the strings) and moves 12 more approved timbres (ESTUDO §9.17).
    const fixes = partialFixes(t), mean = fixes.length ? fixes.reduce((a, b) => a + b) / fixes.length : 0;
    this.pg = [0, 1, 2, 3].map(i => { const mx = STRUCTURE_MIX[i < 2 ? t.structure12 : t.structure34]; return TUNE.partLevel && TUNE.absLevel && (mx === "mix" || mx === "stereo") && this.voices[i] ? 10 ** ((partialFix(t, i) - mean) / 20) : 1; });
    this.mix12 = STRUCTURE_MIX[t.structure12]!; this.mix34 = STRUCTURE_MIX[t.structure34]!;
    // Output treble (songs, ESTUDO §9.10): across 12 songs the reference sat 5.6 dB above us from 8 to 16 kHz and level
    // below 4 kHz. One high shelf (RBJ, slope 1) on the final mix.
    const A = 10 ** (TUNE.shelfDb / 40), w0 = 2 * Math.PI * TUNE.shelfHz / rate, cs = Math.cos(w0), al = Math.sin(w0) / 2 * Math.SQRT2, sq = 2 * Math.sqrt(A) * al;
    const a0 = (A + 1) - (A - 1) * cs + sq; this.b0 = A * ((A + 1) + (A - 1) * cs + sq) / a0; this.b1 = -2 * A * ((A - 1) + (A + 1) * cs) / a0; this.b2 = A * ((A + 1) + (A - 1) * cs - sq) / a0;
    this.a1 = 2 * ((A - 1) - (A + 1) * cs) / a0; this.a2 = ((A + 1) - (A - 1) * cs - sq) / a0;
  }
  /** Key up. A timbre without sustain ignores it (measured: an open hi-hat is the same held 0.05 s or 1.5 s). */
  release() { if (this.released) return; this.released = true; if (!(TUNE.noSusIgnoresOff && this.noSus)) this.voices.forEach(v => v?.release()); }
  /** True once the key is up and the output has stayed under −80 dB for 50 ms: the voice can be dropped. Bells and loops
   *  keep a long tail on purpose (WaterBells and Soundtrack take 7–8 s to reach −90 dB), so the floor is the mix's, not silence. */
  get done() { return this.released && this.quiet >= this.rate * 0.05; }
  /** Seconds since the note started. */
  get time() { return this.n / this.rate; }
  /** Writes `len` samples into out from `start` (it overwrites; mixing is the caller's). With `outR`, the note is stereo:
   *  out is the left side, outR the right, placed by `pan` on the MT-32's 8 places (mix.ts). A pair in a "stereo"
   *  structure spreads apart: its first partial 5 panpots to the right of the note, its second 5 to the left (measured on
   *  the MT-32 at the middle: Str Sect 1, Brs Sect 1, Fantasy, Str Sect 2 have sides only 0.14–0.55 alike and lean left
   *  up to 4 dB; a ring or mixed pair is one sound, in one place; ±5 fits them best). Without `outR` the output is the
   *  mono sum, sample for sample as before. */
  render(out: Float32Array, start = 0, len = out.length - start, outR?: Float32Array) {
    const v = this.voices, pg = this.pg, level = this.level;
    const [cl, cr] = outR ? panGains(panPlace(this.pan)!) : [1, 1], [al, ar] = outR ? panGains(panPlace(this.pan - 5)!) : [1, 1], [bl, br] = outR ? panGains(panPlace(this.pan + 5)!) : [1, 1];
    for (let o = start, end = start + len; o < end; o++) {
      const n = this.n++;
      if ((n & 31) === 0) { const b = this.bendAt ? this.bendAt(n / this.rate) : this.bend; if (this.bendAt || b !== this.applied) { this.applied = b; v.forEach(p => { if (p) p.bend = b; }); } }
      let sum = 0, sL = 0, sR = 0;
      for (let pair = 0; pair < 4; pair += 2) {
        const pa = v[pair], pb = v[pair + 1]; if (!pa && !pb) continue;
        const a = pa ? pa.next() * pg[pair]! : 0, b = pb ? pb.next() * pg[pair + 1]! : 0, mix = pair ? this.mix34 : this.mix12;
        const m = mix === "ring" ? a * b * TUNE.ringK : mix === "ringMix" ? a + a * b * TUNE.ringMixK : a + b; sum += m;
        if (outR) { if (mix === "stereo") { sL += a * al + b * bl; sR += a * ar + b * br; } else { sL += m * cl; sR += m * cr; } }
      }
      const xin = (outR ? sL : sum) * 0.25 * level, y = TUNE.shelfDb ? this.b0 * xin + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2 : xin;
      this.x2 = this.x1; this.x1 = xin; this.y2 = this.y1; this.y1 = y; out[o] = y; let peak = Math.abs(y);
      if (outR) { const xr = sR * 0.25 * level, yr = TUNE.shelfDb ? this.b0 * xr + this.b1 * this.r1 + this.b2 * this.r2 - this.a1 * this.q1 - this.a2 * this.q2 : xr;
        this.r2 = this.r1; this.r1 = xr; this.q2 = this.q1; this.q1 = yr; outR[o] = yr; peak = Math.max(peak, Math.abs(yr)); }
      this.quiet = peak < 1e-4 ? this.quiet + 1 : 0;
    }
  }
}

/**
 * One note of a timbre: held for `hold` seconds, then released for `tail`. `bend` gives the pitch bend in semitones at a
 * time from the note's start (measured, tools/measure/bend.mjs: range × wheel, immediate, the same at any keyfollow).
 * The offline form of NoteVoice, sample for sample.
 */
/** renderNote in stereo: [left, right], at panpot `pan`, the pairs of "stereo" structures spread apart (NoteVoice.render). */
export function renderNoteStereo(t: Timbre, note: number, vel: number, hold: number, tail: number, rate = 32000, bend?: (seconds: number) => number, pan = 7): [Float32Array, Float32Array] {
  const n = Math.round((hold + tail) * rate), l = new Float32Array(n), r = new Float32Array(n), off = Math.min(n, Math.round(hold * rate)), v = new NoteVoice(t, note, vel, rate, bend); v.pan = pan;
  v.render(l, 0, off, r); v.release(); v.render(l, off, n - off, r);
  return [l, r];
}

export function renderNote(t: Timbre, note: number, vel: number, hold: number, tail: number, rate = 32000, bend?: (seconds: number) => number): Float32Array {
  const out = new Float32Array(Math.round((hold + tail) * rate)), off = Math.min(out.length, Math.round(hold * rate)), v = new NoteVoice(t, note, vel, rate, bend);
  v.render(out, 0, off); v.release(); v.render(out, off, out.length - off);
  return out;
}
