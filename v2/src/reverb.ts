// SPDX-License-Identifier: Apache-2.0
/**
 * The reverb: mono in, stereo out, always on as on the MT-32, where it is what gives the mix its width.
 * Our own design, a feedback delay network (8 lines, Householder feedback, damped more in the treble) after a short
 * allpass diffuser, with orthogonal left and right mixes and an allpass on each side;
 * the "tap delay" mode is a ping-pong echo. The controls are the MT-32's system area (SysEx 10 00 01-03):
 * mode 0 room, 1 hall, 2 plate, 3 tap delay; time 0-7; level 0-7. Power-on default: room, time 5, level 3.
 * The times and levels behind each step are ours, by ear.
 */
export const REVERB_DEFAULT = { mode: 0, time: 5, level: 3 } as const;

/** RT60 (s) for time 0-7 in room, hall and plate; echo delay (s) for tap delay. */
// Behaviour of the format, timed on the local reference: long, quiet tails (room at time 5 rings for 4 s, 14 dB under the dry sound).
const RT60 = [[0.5, 0.89, 1.33, 2.16, 2.89, 4.18, 6.15, 12.5], [0.73, 1.22, 1.75, 3.0, 3.8, 5.26, 8.09, 15.3], [0.44, 0.75, 1.23, 2.32, 2.94, 4.02, 6.09, 12.2]];
/** Tap delay: the left echo (s); the right one comes at twice that. */
const ECHO = [0.014, 0.021, 0.031, 0.048, 0.072, 0.11, 0.166, 0.251];
/** Wet level 0-7 in dB from level 7 (the same steps as the format), and each mode's gain at level 7 (set so the tail's
 *  energy next to the dry sound matches; tools: the reverb calibration in the local measuring kit). */
const LEVEL_DB = [-Infinity, -16.9, -13.4, -10.9, -9, -6.1, -3, 0];
export const MODE_GAIN = [0.148, 0.131, 0.085, 0.171];
/** Per mode: delay scale, pre-delay (s), high-frequency decay (its RT60 as a share of the RT60), input diffusion. */
const SHAPE = [{ size: 1, pre: 0.004, hf: 0.45, diff: 0.62 }, { size: 1.5, pre: 0.016, hf: 0.4, diff: 0.66 }, { size: 0.7, pre: 0.001, hf: 0.7, diff: 0.72 }];
const LINES_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.1, 79.3];
const AP_MS = [4.7, 3.6, 12.7, 9.3];
/** Output allpasses (ms), different on each side, so the two sides do not move together. */
const OUT_AP_MS = [[7.1, 2.9], [5.3, 3.7]];
// Orthogonal output mixes (two rows of a Hadamard matrix): left and right share no component of the tail.
const SIGN_L = [1, -1, 1, -1, 1, -1, 1, -1], SIGN_R = [1, 1, -1, -1, 1, 1, -1, -1], SIGN_IN = [1, 1, -1, 1, -1, -1, 1, -1];

class Delay {
  buf: Float32Array; at = 0;
  constructor(n: number) { this.buf = new Float32Array(Math.max(1, n)); }
  read(d: number) { const n = this.buf.length; let i = this.at - d; if (i < 0) i += n; return this.buf[i]; }
  write(v: number) { this.buf[this.at] = v; if (++this.at === this.buf.length) this.at = 0; }
  clear() { this.buf.fill(0); this.at = 0; }
}

export class LaReverb {
  private rate: number; private mode = -1; private time = -1; private wet = 0;
  private lines: Delay[]; private len = new Int32Array(8); private fbB = new Float64Array(8); private fbA = new Float64Array(8); private lp = new Float64Array(8);
  private outAp: Delay[][]; private outLen: number[][];
  private ap: Delay[]; private apLen = new Int32Array(4); private apG = 0.6; private pre: Delay; private preLen = 1;
  private hpK = 0; private hpS = 0; private echo: Delay[]; private echoLen = 1; private echoFb = 0;
  constructor(rate: number) {
    this.rate = rate; this.hpK = Math.exp(-2 * Math.PI * 150 / rate); const ms = (x: number) => Math.ceil(x / 1000 * rate);
    this.lines = LINES_MS.map(d => new Delay(ms(d * 1.5) + 2)); this.ap = AP_MS.map(d => new Delay(ms(d * 1.5) + 2));
    this.outAp = OUT_AP_MS.map(side => side.map(d => new Delay(ms(d) + 2))); this.outLen = OUT_AP_MS.map(side => side.map(d => Math.round(d / 1000 * rate)));
    this.pre = new Delay(ms(20) + 2); this.echo = [new Delay(ms(260) + 2), new Delay(ms(520) + 2)];
    this.set(REVERB_DEFAULT.mode, REVERB_DEFAULT.time, REVERB_DEFAULT.level);
  }
  /** The MT-32 controls; values are clamped. Changing mode or time clears the tail, as a new setting does. */
  set(mode: number, time: number, level: number) {
    mode = Math.max(0, Math.min(3, mode | 0)); time = Math.max(0, Math.min(7, time | 0)); this.wet = MODE_GAIN[mode] * 10 ** (LEVEL_DB[Math.max(0, Math.min(7, level | 0))] / 20);
    if (mode === this.mode && time === this.time) return; this.mode = mode; this.time = time;
    for (const d of [...this.lines, ...this.ap, this.pre, ...this.echo, ...this.outAp.flat()]) d.clear(); this.lp.fill(0); this.hpS = 0;
    if (mode === 3) { this.echoLen = Math.round(ECHO[time] * this.rate); this.echoFb = 0.5; return; }
    const sh = SHAPE[mode], rt = RT60[mode][time] * 1.12; // the treble falls sooner, so the whole tail needs a little more
    for (let i = 0; i < 8; i++) { // each line loses 60 dB in rt; its one-pole loses it in rt * hf at the top (Jot's damping)
      this.len[i] = Math.round(LINES_MS[i] * sh.size / 1000 * this.rate); const t = this.len[i] / this.rate, g0 = 10 ** (-3 * t / rt), gN = 10 ** (-3 * t / (rt * sh.hf));
      this.fbA[i] = (g0 - gN) / (g0 + gN); this.fbB[i] = g0 * (1 - this.fbA[i]); }
    for (let i = 0; i < 4; i++) this.apLen[i] = Math.round(AP_MS[i] * Math.min(sh.size, 1.6) / 1000 * this.rate);
    this.apG = sh.diff; this.preLen = Math.max(1, Math.round(sh.pre * this.rate));
  }
  /** Adds the reverb of `input` (mono) into `outL` / `outR`, for n samples. */
  process(input: ArrayLike<number>, outL: Float32Array | Float64Array, outR: Float32Array | Float64Array, n = input.length) {
    if (this.wet === 0) return; const w = this.wet;
    if (this.mode === 3) { const [a, b] = this.echo, d = this.echoLen, f = this.echoFb; // left at d, right at 2d, then again
      for (let s = 0; s < n; s++) { const l = a.read(d), r = b.read(2 * d); a.write(input[s] + f * r); b.write(input[s]); outL[s] += w * l; outR[s] += w * r; } return; }
    const y = new Float64Array(8);
    for (let s = 0; s < n; s++) {
      this.hpS = this.hpK * this.hpS + (1 - this.hpK) * input[s]; this.pre.write(input[s] - this.hpS); let x = this.pre.read(this.preLen); // no bass into the tail (150 Hz): it would boom and sit in the middle
      for (let k = 0; k < 4; k++) { const ap = this.ap[k], z = ap.read(this.apLen[k]), v = x + this.apG * z; ap.write(v); x = z - this.apG * v; }
      let sum = 0; for (let i = 0; i < 8; i++) { this.lp[i] = this.fbB[i] * this.lines[i].read(this.len[i]) + this.fbA[i] * this.lp[i]; y[i] = this.lp[i]; sum += y[i]; }
      const h = sum * 2 / 8; let l = 0, r = 0;
      for (let i = 0; i < 8; i++) { this.lines[i].write(SIGN_IN[i] * x + y[i] - h); l += SIGN_L[i] * y[i]; r += SIGN_R[i] * y[i]; }
      for (let side = 0; side < 2; side++) { let v = side ? r : l; for (let k = 0; k < 2; k++) { const ap = this.outAp[side][k], z = ap.read(this.outLen[side][k]), u = v + 0.5 * z; ap.write(u); v = z - 0.5 * u; } if (side) r = v; else l = v; }
      outL[s] += w * l; outR[s] += w * r;
    }
  }
}

/** Reverb settings written by a SysEx message (Roland DT1 to the system area, 10 00 01-03), or null. */
export function reverbSysex(sx: ArrayLike<number>, now: { mode: number; time: number; level: number }): { mode: number; time: number; level: number } | null {
  if (sx.length < 10 || sx[0] !== 0xf0 || sx[1] !== 0x41 || sx[3] !== 0x16 || sx[4] !== 0x12 || sx[5] !== 0x10 || sx[6] !== 0x00) return null;
  const a = sx[7], data = Array.from(sx).slice(8, -2), next = { ...now }; let hit = false;
  data.forEach((v, i) => { const at = a + i; if (at === 1) { next.mode = v; hit = true; } else if (at === 2) { next.time = v; hit = true; } else if (at === 3) { next.level = v; hit = true; } });
  return hit ? next : null;
}
