// SPDX-License-Identifier: Apache-2.0
// dp8 (the 8-bit codec of the PCM pack) and shared wave data. Run: node --experimental-strip-types --test v2/tests/pcm-pack.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { dp8Encode, dp8Decode, readPack, writePack, type PackHeader } from "../src/pcm-pack.ts";

const tone = (n: number) => Float64Array.from({ length: n }, (_, i) => 0.8 * Math.exp(-i / 3000) * Math.sin(i * 0.07) + 0.1 * Math.sin(i * 1.9));
const snr = (x: ArrayLike<number>, y: ArrayLike<number>) => { let s = 0, e = 0; for (let i = 0; i < x.length; i++) { s += x[i] ** 2; e += (y[i] - x[i]) ** 2; } return 10 * Math.log10(s / e); };

test("dp8 decodes to exactly what the encoder predicted from, at both orders", () => {
  const x = tone(10007);
  for (const order of [1, 2] as const) {
    const { data, decoded } = dp8Encode(x, order), out = dp8Decode(data, x.length, order);
    assert.equal(data.length, x.length + Math.ceil(x.length / 32));
    for (let i = 0; i < x.length; i++) assert.equal(out[i], Math.fround(decoded[i]));
    assert.ok(snr(x, out) > 45, `order ${order}: ${snr(x, out).toFixed(1)} dB`);
  }
});

test("a pack keeps dp8 waves and lets two waves share one blob", () => {
  const x = tone(4000), { data } = dp8Encode(x, 2), w = { codec: "dp8" as const, offset: 0, bytes: data.length, length: x.length, rate: 32000, loopStart: 0, loopEnd: 0, rootHz: 261.63, order: 2 };
  const header: PackHeader = { version: 1, credit: "test", waves: { 28: w, 48: { ...w } } };
  const { samples } = readPack(writePack(header, [data]));
  assert.deepEqual(samples[28].data, samples[48].data);
  assert.ok(snr(x, samples[48].data) > 45);
});

test("a rhythm phrase loops in its own length and follows the key, from the kit's samples", async () => {
  const { installPcmSamples, makePcmVoice } = await import("../src/pcm.ts"), { PCM_SOURCES } = await import("../src/pcm-sources.ts");
  const R = 32000, hit = Float32Array.from({ length: 800 }, (_, i) => Math.sin(i * 0.3) * Math.exp(-i / 200)), smp = { data: hit, rate: R, loopStart: 0, loopEnd: 0, rootHz: 261.63 };
  const was = [PCM_SOURCES[119], PCM_SOURCES[118]]; // two waves with no source of their own, borrowed for the test
  PCM_SOURCES[119] = { gen: "phrase", phrase: { step: 0.1, lines: [[118, 0, "x..."]] } }; PCM_SOURCES[118] = { kit: 0, key: 60 };
  installPcmSamples({ 118: smp });
  const onsets = (freq: number, secs: number) => { const v = makePcmVoice(119, R), out: number[] = []; let last = -1;
    for (let i = 0; i < secs * R; i++) { const y = Math.abs(v.next(freq)); if (y > 1e-3) { if (last < 0 || i - last > 0.05 * R) out.push(i / R); last = i; } } return out; }; // a hit: sound after 50 ms of none
  const at = onsets(261.63, 1.25), up = onsets(523.25, 1.25);
  assert.deepEqual(at.map(t => Math.round(t * 100) / 100), [0, 0.4, 0.8, 1.2]); // a hit every 4 steps of 0.1 s
  assert.ok(Math.abs(up[1] - 0.2) < 0.005, "an octave up plays the loop twice as fast");
  installPcmSamples({}); for (const [w, src] of [[119, was[0]], [118, was[1]]] as const) { if (src) PCM_SOURCES[w] = src; else delete PCM_SOURCES[w]; }
});
