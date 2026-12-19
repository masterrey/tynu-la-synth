// Black-box probes of the local prototype through MT-32 SysEx. Measurement only: nothing here ships.
import { synth, render } from "./proto.mjs";
export const RATE = 32000;
const flat = (t) => [t.pc ?? 36, t.pf ?? 50, t.pkf ?? 11, t.pbe ?? 0, t.wf ?? 0, t.pcm ?? 0, t.pw ?? 0, t.pwvs ?? 0,
  t.ped ?? 0, t.pevs ?? 0, t.petkf ?? 0, ...(t.pet ?? [0, 0, 0, 0]), ...(t.pel ?? [50, 50, 50, 50, 50]),
  t.lfor ?? 0, t.lfod ?? 0, t.lfoms ?? 0,
  t.co ?? 100, t.re ?? 0, t.kf ?? 0, t.fbp ?? 64, t.fbl ?? 7, t.ed ?? 0, t.evs ?? 0, t.edkf ?? 0, t.fetkf ?? 0, ...(t.fet ?? [0, 0, 0, 0, 0]), ...(t.fel ?? [100, 100, 100, 100]),
  t.lv ?? 100, t.vs ?? 50, t.bp1 ?? 64, t.bl1 ?? 12, t.bp2 ?? 64, t.bl2 ?? 12, t.etkf ?? 0, t.etvs ?? 0, ...(t.et ?? [0, 0, 0, 0, 0]), ...(t.el ?? [100, 100, 100, 100])];
export function timbreBytes({ s12 = 0, s34 = 0, mute = 1, noSus = 0, partials }) {
  const b = [..."PROBE     "].map(c => c.charCodeAt(0)).concat([s12, s34, mute, noSus]);
  for (let i = 0; i < 4; i++) b.push(...flat(partials[i] ?? partials[0]));
  if (b.length !== 246) throw new Error("bad size " + b.length);
  return b;
}
export function dt1(addr, data) {
  const a = [(addr >> 16) & 0x7f, (addr >> 8) & 0x7f, addr & 0x7f], body = [...a, ...data];
  const cs = (128 - body.reduce((x, y) => x + y, 0) % 128) % 128;
  return [0xf0, 0x41, 0x10, 0x16, 0x12, ...body, cs, 0xf7];
}
/** Plays one note of a test timbre on part 1 and returns the mono output. */
export function play(timbre, opts = {}) {
  const { note = 60, velocity = 100, hold = 1, tail = 0.5 } = opts;
  const s = synth(RATE);
  s.playSysex ? s.playSysex(new Uint8Array(dt1(0x040000, timbreBytes(timbre)))) : s.pushSysex(new Uint8Array(dt1(0x040000, timbreBytes(timbre))));
  const sx = b => s.playSysex ? s.playSysex(new Uint8Array(b)) : s.pushSysex(new Uint8Array(b));
  if (!opts.reverb) sx(dt1(0x100003, [0]));
  render(s, 0.05);
  s.noteOn(0, note, velocity);
  const a = render(s, hold); s.noteOff(0, note); const b = render(s, tail);
  const st = new Float32Array(a.length + b.length); st.set(a); st.set(b, a.length);
  const m = new Float32Array(st.length / 2); for (let i = 0; i < m.length; i++) m[i] = (st[2 * i] + st[2 * i + 1]) / 2;
  return m;
}
export function rmsCurve(x, win = 64) { const out = []; for (let i = 0; i + win <= x.length; i += win) { let s = 0; for (let j = 0; j < win; j++) s += x[i + j] ** 2; out.push(Math.sqrt(s / win)); } return out; }
export const db = v => 20 * Math.log10(Math.max(v, 1e-9));
/** Estimated fundamental by zero crossings over a stable part. */
export function freq(x, from = 0.3, to = 0.8) { const a = Math.floor(from * RATE), b = Math.floor(to * RATE); let c = 0, first = -1, last = -1; for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) { c++; if (first < 0) first = i; last = i; } return c > 1 ? (c - 1) * RATE / (last - first) : 0; }
/** Magnitude of harmonic k of f0 over a window. */
export function harmonic(x, f0, k, from = 0.3, len = 0.4) { const a = Math.floor(from * RATE), n = Math.floor(len * RATE); let re = 0, im = 0; for (let i = 0; i < n; i++) { const ph = 2 * Math.PI * f0 * k * i / RATE; re += x[a + i] * Math.cos(ph); im += x[a + i] * Math.sin(ph); } return 2 * Math.hypot(re, im) / n; }
