// SPDX-License-Identifier: Apache-2.0
// Our bank (P4): 128 programs and the kit, all valid 246-byte timbres whose PCM partials use waves of our pack.
// Run: node --experimental-strip-types --test v2/tests/bank.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { BANK, KIT, KIT_TIMBRES, KIT_SETUP, KIT_ROLE } from "../src/bank/bank.ts";
import { parseTimbre, timbreBytes, STRUCTURE_PCM, TIMBRE_BYTES, type Timbre } from "../src/timbre.ts";
import { PCM_SOURCES } from "../src/pcm-sources.ts";

const pcmWaves = (t: Timbre) => t.partials.flatMap((p, i) => ((t.partialMask >> i) & 1) && ((STRUCTURE_PCM[i < 2 ? t.structure12 : t.structure34] >> (1 - (i & 1))) & 1) ? [p.wg.pcmWave] : []);

test("128 programs and a kit, each a timbre that survives its own bytes", () => {
  assert.equal(BANK.length, 128);
  for (const t of [...BANK, ...KIT_TIMBRES]) { const b = timbreBytes(t); assert.equal(b.length, TIMBRE_BYTES, t.name); assert.ok(b.every(v => Number.isInteger(v) && v >= 0 && v < 128), t.name);
    assert.deepEqual(timbreBytes(parseTimbre(b)), b, `${t.name} reads back the same`); assert.ok(t.partialMask, `${t.name} sounds`); }
});

test("every PCM partial plays a wave our pack has (no stand-in)", () => {
  for (const t of [...BANK, ...KIT_TIMBRES]) for (const w of pcmWaves(t)) assert.ok(PCM_SOURCES[w], `${t.name}: wave ${w} has no source`);
});

test("the kit: the MT-32's 30 rhythm timbre numbers keep their roles, every key points at its own timbre", () => {
  assert.equal(KIT_ROLE.length, 30); KIT_ROLE.forEach((key, i) => assert.equal(KIT_SETUP[key - 24]?.[0], 64 + i, `key ${key}`));
  for (const [key, v] of Object.entries(KIT)) { const r = KIT_SETUP[+key - 24]!; assert.equal(KIT_TIMBRES[r[0] - 64], v.t); assert.ok(r[2] >= 0 && r[2] <= 14); }
});
