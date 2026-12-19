// SPDX-License-Identifier: Apache-2.0
// NoteVoice (the live voice) against renderNote (the offline note): same samples in any block size, with the key going
// up mid-block and the bend set live. Timbres are made here from seeded bytes, never factory data.
// Run: node --experimental-strip-types --test v2/tests/note-voice.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { NoteVoice, renderNote } from "../src/voice.ts";
import { parseTimbre, timbreBytes, TIMBRE_BYTES, type Timbre } from "../src/timbre.ts";

const R = 32000;
function seeded(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
/** A timbre from seeded bytes (parseTimbre clamps each byte to its range), on a given structure pair. */
function randomTimbre(seed: number, s12: number, s34: number): Timbre {
  const r = seeded(seed), b = Array.from({ length: TIMBRE_BYTES }, () => Math.floor(r() * 128));
  b[10] = s12; b[11] = s34; b[12] = 0x0f; b[13] = 0; return parseTimbre(b);
}
/** A plain square that decays to nothing and has a short release: audible, then gone. */
function plainTimbre(noSustain = false): Timbre {
  const t = parseTimbre(new Array(TIMBRE_BYTES).fill(0)); t.partialMask = 1; t.noSustain = noSustain;
  const p = t.partials[0]; p.wg.coarse = 48; p.wg.fine = 50; p.wg.keyfollow = 11; p.wg.pulseWidth = 50; p.tvf.cutoff = 80;
  p.tva.level = 100; p.tva.velo = 50; p.tva.time = [1, 30, 50, 60, 20]; p.tva.level4 = [100, 80, 40, 0];
  return parseTimbre(timbreBytes(t));
}
/** NoteVoice in blocks of changing size, the key up at `hold` (inside a block when it falls there). */
function blocks(t: Timbre, note: number, hold: number, tail: number, sizes: number[], bend?: (s: number) => number) {
  const out = new Float32Array(Math.round((hold + tail) * R)), off = Math.round(hold * R), v = new NoteVoice(t, note, 100, R);
  for (let at = 0, i = 0; at < out.length;) {
    const len = Math.min(out.length - at, sizes[i++ % sizes.length], at < off ? off - at : Infinity);
    if (bend) for (let k = 0; k < len; k++) { if (((at + k) & 31) === 0) v.bend = bend((at + k) / R); v.render(out, at + k, 1); }
    else v.render(out, at, len);
    at += len; if (at === off) v.release();
  }
  return out;
}
const same = (a: Float32Array, b: Float32Array) => { assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) assert.fail(`sample ${i}: ${a[i]} vs ${b[i]}`); };

test("in any block size, NoteVoice gives renderNote's samples", () => {
  for (let k = 0; k < 13; k++) {
    const t = randomTimbre(100 + k, k, 12 - k), note = 36 + k * 3;
    same(blocks(t, note, 0.31, 0.4, [1, 7, 128, 333, 31, 64]), renderNote(t, note, 100, 0.31, 0.4, R));
  }
});

test("the bend set live on the 32-sample grid equals renderNote's bend callback", () => {
  const wheel = (s: number) => 2 * Math.sin(s * 9);
  for (let k = 0; k < 4; k++) {
    const t = randomTimbre(200 + k, 2 * k, 1 + k);
    same(blocks(t, 60, 0.25, 0.3, [64, 333, 5], wheel), renderNote(t, 60, 100, 0.25, 0.3, R, wheel));
  }
});

test("a timbre without sustain plays on after the key goes up", () => {
  const t = plainTimbre(true), a = new Float32Array(R / 2), b = new Float32Array(R / 2);
  const va = new NoteVoice(t, 60, 100, R), vb = new NoteVoice(t, 60, 100, R);
  va.render(a, 0, R / 20); va.release(); va.render(a, R / 20); vb.render(b);
  same(a, b);
});

test("a voice is done only after release and once it is under -80 dB", () => {
  const v = new NoteVoice(plainTimbre(), 60, 100, R), buf = new Float32Array(256); let n = 0, peak = 0;
  while (n < R / 2) { v.render(buf); n += 256; for (const x of buf) peak = Math.max(peak, Math.abs(x)); assert.equal(v.done, false); }
  assert.ok(peak > 0.01, "the note is audible");
  v.release(); while (!v.done && n < 4 * R) { v.render(buf); n += 256; }
  assert.equal(v.done, true); assert.ok(v.time < 4);
});
