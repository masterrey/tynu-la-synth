// SPDX-License-Identifier: Apache-2.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BANK_NAMES, drum, program, renderNote, rhythmGain, NOTE_RATE } from "../src/player.ts";
import { installPcmSamples } from "../src/pcm.ts";
import { readPack } from "../src/pcm-pack.ts";

installPcmSamples(readPack(readFileSync(join(import.meta.dirname, "../pack/mtynu64-pcm.bin"))).samples);
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

test("the bank data reads back as 128 named programs and a kit", () => {
  assert.equal(BANK_NAMES.length, 128);
  for (let p = 0; p < 128; p++) assert.equal(program(p).name.trim(), BANK_NAMES[p].slice(0, 10).trim()); // 10 characters in the bytes
  const snare = drum(38); assert.ok(snare && snare.gain > 0 && snare.pan >= 0 && snare.pan <= 14);
  assert.equal(drum(23), null); assert.equal(rhythmGain(100), 1);
});

test("a note renders whole: it sounds, ends silent and stops soon after the release", () => {
  for (const p of [0, 48, 88, 33]) {
    const [l, r] = renderNote(program(p), 60, 100, 0.4), on = Math.round(0.4 * NOTE_RATE);
    assert.equal(l.length, r.length); assert.ok(l.length > on && l.length < on + 6.1 * NOTE_RATE, `${p}: length`);
    assert.ok(rms(l.subarray(0, on)) + rms(r.subarray(0, on)) > 1e-3, `${p}: sounds`);
    assert.ok(Math.abs(l[l.length - 1]) < 1e-3, `${p}: ends quiet`);
  }
  const kick = drum(36)!, [k] = renderNote(kick.timbre, 36, 100, 0.1, kick.pan); assert.ok(rms(k) > 1e-4);
});

test("every program sounds (Bird, 124, was a silent blip)", () => {
  for (let p = 0; p < 128; p++) { const [l, r] = renderNote(program(p), 60, 100, 0.3, 7, 1); assert.ok(rms(l) + rms(r) > 1e-3, `${p} ${BANK_NAMES[p]}: ${rms(l)}`); }
});
