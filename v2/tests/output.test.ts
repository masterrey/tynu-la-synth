// SPDX-License-Identifier: Apache-2.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { OutputStage, RETRO } from "../src/output.ts";

const sine = (hz: number, n = 32000, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / 32000));

test("the output is clean by default: samples go out unchanged", () => {
  const l = sine(440), r = sine(660), l0 = l.slice(), r0 = r.slice(), o = new OutputStage(32000);
  assert.equal(o.retro, false); o.process(l, r);
  assert.deepEqual(l, l0); assert.deepEqual(r, r0);
});

test("retro: 11-bit steps, a soft top and the 13.5 kHz lowpass", () => {
  const o = new OutputStage(32000); o.retro = true;
  const x = sine(440, 32000, 0.9); o.process(x, null);
  const steps = 2 ** (RETRO.bits - 1);
  for (const v of x) assert.ok(Math.abs(v * steps - Math.round(v * steps)) < 1e-4, "on the 11-bit grid");
  assert.ok(Math.max(...x) <= 1 && Math.max(...x) > 0.9, "saturates softly, keeps the level");
  const hi = new OutputStage(32000); hi.retro = true; const h = sine(15500); hi.process(h, null);
  const rms = (a: Float32Array) => Math.sqrt(a.slice(4000).reduce((s, v) => s + v * v, 0) / (a.length - 4000));
  assert.ok(rms(h) < rms(sine(15500)) * 0.5, "the treble above the cutoff falls");
});
