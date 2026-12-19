// SPDX-License-Identifier: Apache-2.0
// Pan: 14 hard left, 7 the middle at unity, constant power; MIDI pan 0 is left.
// Run: node --experimental-strip-types --test v2/tests/mix.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { panGains, panFromCc, panPlace, PAN_CENTER } from "../src/mix.ts";

test("panpot: middle at unity, ends hard, constant power", () => {
  const [l, r] = panGains(PAN_CENTER); assert.ok(Math.abs(l - 1) < 1e-9 && Math.abs(r - 1) < 1e-9);
  assert.ok(panGains(14)[1] < 1e-9 && panGains(0)[0] < 1e-9);
  for (let p = 0; p <= 14; p++) { const [a, b] = panGains(p); assert.ok(Math.abs(a * a + b * b - 2) < 1e-9); }
  assert.ok(panGains(12)[0] > panGains(12)[1], "high panpots lean left");
});

test("MIDI pan the MT-32 way: 0 right, 64 middle, 127 left", () => {
  assert.equal(panFromCc(0), 0); assert.equal(panFromCc(64), 7); assert.equal(panFromCc(127), 14);
});

test("panpot places: pairs of panpots share a place, none in the middle, as measured", () => {
  const db = (p: number) => { const [l, r] = panGains(panPlace(p)); return 20 * Math.log10(l / r); };
  assert.equal(panPlace(2), panPlace(3)); assert.ok(db(7) < -1.5 && db(8) > 1.5);
  for (const [p, want] of [[2, -15.6], [4, -8], [6, -2.5], [9, 2.5], [11, 8], [12, 15.6]]) assert.ok(Math.abs(db(p) - want) < 1, `panpot ${p}: ${db(p).toFixed(1)} dB, want ${want}`);
  assert.equal(panGains(panPlace(1))[0], 0); assert.equal(panGains(panPlace(14))[1] < 1e-9, true);
});

test("a note in stereo: a stereo pair puts its partials on two sides, a mixed one sits on its place", async () => {
  const { parseTimbre, TIMBRE_BYTES } = await import("../src/timbre.ts"), { renderNoteStereo } = await import("../src/voice.ts");
  const timbre = (seed: number, s: number, mask = 0x0f) => { let x = seed; const b = Array.from({ length: TIMBRE_BYTES }, () => (x = (x * 1664525 + 1013904223) >>> 0) % 128); b[10] = s; b[11] = s; b[12] = mask; b[13] = 0; return parseTimbre(b); };
  const stats = (l: Float32Array, r: Float32Array) => { let a = 0, b = 0, c = 0; for (let i = 0; i < l.length; i++) { a += l[i] ** 2; b += r[i] ** 2; c += l[i] * r[i]; } return { e: a + b, corr: c / Math.sqrt(a * b), db: 10 * Math.log10(a / b) }; };
  let checked = 0;
  for (let seed = 1; seed < 40 && checked < 3; seed++) {
    const p1 = stats(...renderNoteStereo(timbre(seed, 7, 1), 60, 100, 0.3, 0)), p2 = stats(...renderNoteStereo(timbre(seed, 7, 2), 60, 100, 0.3, 0)), mx = stats(...renderNoteStereo(timbre(seed, 0), 60, 100, 0.3, 0, 32000, undefined, 12));
    if (!(p1.e > 1e-6 && p2.e > 1e-6 && mx.e > 1e-6)) continue; checked++;
    assert.ok(Math.abs(p1.db + 15.6) < 0.5 && Math.abs(p2.db - 15.6) < 0.5, `seed ${seed}: at the middle the first partial is right, the second left (${p1.db.toFixed(1)}, ${p2.db.toFixed(1)} dB)`);
    assert.ok(mx.corr > 0.999 && mx.db > 10, `seed ${seed}: a mixed pair is one sound, panpot 12 well left (${mx.db.toFixed(1)} dB)`);
  }
  assert.equal(checked, 3, "three sounding timbres checked");
});
