// SPDX-License-Identifier: Apache-2.0
// The reverb: on by default, stereo, decays about as set, silent at level 0, and reads the MT-32 reverb SysEx.
// Run: node --experimental-strip-types --test v2/tests/reverb.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { LaReverb, REVERB_DEFAULT, reverbSysex } from "../src/reverb.ts";

const R = 32000;
function impulse(rv: LaReverb, secs: number) { const n = Math.round(secs * R), x = new Float32Array(n), l = new Float32Array(n), r = new Float32Array(n); x[0] = 1; rv.process(x, l, r); return { l, r }; }
const energy = (a: Float32Array, from: number, to: number) => { let e = 0; for (let i = Math.round(from * R); i < Math.round(to * R); i++) e += a[i] * a[i]; return e; };

test("on by default: room, time 5, level 3, with a wide stereo tail", () => {
  assert.deepEqual({ ...REVERB_DEFAULT }, { mode: 0, time: 5, level: 3 });
  const { l, r } = impulse(new LaReverb(R), 2);
  assert.ok(energy(l, 0, 0.5) > 1e-4);
  let lr = 0; for (let i = 0; i < l.length; i++) lr += l[i] * r[i];
  assert.ok(Math.abs(lr) / Math.sqrt(energy(l, 0, 2) * energy(r, 0, 2)) < 0.2, "left and right share almost nothing");
});

test("the tail falls by about 60 dB over the set time, longer in the hall", () => {
  const decay = (mode: number, time: number) => { const rv = new LaReverb(R); rv.set(mode, time, 7); const { l, r } = impulse(rv, 6);
    const e = (a: number, b: number) => energy(l, a, b) + energy(r, a, b); return 10 * Math.log10(e(0.1, 0.2) / e(0.6, 0.7)) / 0.5; }; // dB/s
  const room = decay(0, 5), hall = decay(1, 5);
  assert.ok(room > 10 && room < 25, `room ${room.toFixed(0)} dB/s`); assert.ok(hall < room, `hall ${hall.toFixed(0)} dB/s`); // room: about 4 s at time 5
});

test("level 0 adds nothing; tap delay echoes left then right", () => {
  const off = new LaReverb(R); off.set(0, 5, 0); const { l } = impulse(off, 0.5); assert.equal(energy(l, 0, 0.5), 0);
  const tap = new LaReverb(R); tap.set(3, 2, 7); const t = impulse(tap, 1); const first = (a: Float32Array) => a.findIndex(v => Math.abs(v) > 1e-3);
  assert.ok(first(t.l) > 0 && first(t.r) > first(t.l));
});

test("reads reverb mode, time and level from SysEx to the system area", () => {
  const sx = (addr: number[], data: number[]) => { const d = [...addr, ...data]; return [0xf0, 0x41, 0x10, 0x16, 0x12, ...d, (128 - d.reduce((q, v) => q + v, 0) % 128) % 128, 0xf7]; };
  assert.deepEqual(reverbSysex(sx([0x10, 0, 1], [1, 6, 4]), { ...REVERB_DEFAULT }), { mode: 1, time: 6, level: 4 });
  assert.deepEqual(reverbSysex(sx([0x10, 0, 3], [0]), { mode: 2, time: 1, level: 5 }), { mode: 2, time: 1, level: 0 });
  assert.equal(reverbSysex(sx([0x10, 0, 4], [7, 7]), { ...REVERB_DEFAULT }), null);
  assert.deepEqual(reverbSysex(sx([0x10, 0, 0], [0, 2, 3, 7]), { ...REVERB_DEFAULT }), { mode: 2, time: 3, level: 7 });
});
