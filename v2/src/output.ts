// SPDX-License-Identifier: Apache-2.0
/**
 * The output stage (PLANO-MTYNU64-II §P5). Clean by default: the mix goes out as it is. Optional "retro": the stage the
 * v1 always had (web/src/la.ts LA_CHARACTER), two gentle lowpasses at 13.5 kHz (the old DAC filter) and a soft
 * saturation stepped to an 11-bit converter. Stereo, in place, block by block.
 */
export const RETRO = { cutoff: 13500, resonance: 0.6, bits: 11, drive: 1.15 } as const;

/** One lowpass biquad (RBJ cookbook), state per channel. */
class Lowpass {
  private b0: number; private b1: number; private b2: number; private a1: number; private a2: number;
  private s = [0, 0, 0, 0];
  constructor(rate: number, hz: number, q: number) {
    const w = 2 * Math.PI * Math.min(hz, rate / 2 - 1) / rate, alpha = Math.sin(w) / (2 * q), cos = Math.cos(w), a0 = 1 + alpha;
    this.b0 = (1 - cos) / 2 / a0; this.b1 = (1 - cos) / a0; this.b2 = this.b0; this.a1 = -2 * cos / a0; this.a2 = (1 - alpha) / a0;
  }
  run(x: Float32Array, n: number) {
    let [x1, x2, y1, y2] = this.s;
    for (let i = 0; i < n; i++) { const v = x[i], y = this.b0 * v + this.b1 * x1 + this.b2 * x2 - this.a1 * y1 - this.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    this.s = [x1, x2, y1, y2];
  }
}

export class OutputStage {
  /** The v1 sound (filter, saturation, 11 bits); off by default. */
  retro = false;
  private lp: Lowpass[][];
  private readonly steps = 2 ** (RETRO.bits - 1);
  private readonly norm = Math.tanh(RETRO.drive);
  readonly rate: number;
  constructor(rate: number) { this.rate = rate; this.lp = [0, 1].map(() => [0, 1].map(() => new Lowpass(rate, RETRO.cutoff, RETRO.resonance))); }
  /** Processes n samples of left (and right, if given) in place. */
  process(l: Float32Array, r: Float32Array | null, n = l.length) {
    if (!this.retro) return;
    for (const [c, x] of [[0, l], [1, r]] as const) {
      if (!x) continue;
      this.lp[c][0].run(x, n); this.lp[c][1].run(x, n);
      for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, x[i])); x[i] = Math.round(Math.tanh(RETRO.drive * v) / this.norm * this.steps) / this.steps; }
    }
  }
}
