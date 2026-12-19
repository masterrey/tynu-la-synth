// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Parity of the C++ engine (core/) with the TypeScript one (v2/src): renders the items of tests/dump-voices.cpp in
// TypeScript and compares them with the C++ output, sample by sample.
//   node --experimental-strip-types tests/check-voices.ts build/voices.f32
// Passes when every item has the same length (within one 512-sample block, where a note's end is decided on a
// threshold) and its largest difference is under 1e-4 (about -80 dB under full scale).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BANK_NAMES, drum, program, renderNote } from "../v2/src/player.ts";
import { NoteVoice } from "../v2/src/voice.ts";
import { installPcmSamples } from "../v2/src/pcm.ts";
import { readPack } from "../v2/src/pcm-pack.ts";
import { LaReverb } from "../v2/src/reverb.ts";
import { OutputStage } from "../v2/src/output.ts";
import { Synth } from "../v2/src/synth.ts";

installPcmSamples(readPack(readFileSync(join(import.meta.dirname, "../v2/pack/mtynu64-pcm.bin"))).samples);
const buf = readFileSync(process.argv[2] ?? "build/voices.f32"); let at = 0;
const next = (): [Float32Array, Float32Array] => {
  const n = buf.readUInt32LE(at); at += 4; const f = (o: number) => new Float32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * 4));
  const l = f(at), r = f(at + n * 4); at += n * 8; return [l, r];
};
const items: [string, () => [Float32Array, Float32Array]][] = [];
for (let p = 0; p < 128; p++) {
  for (const key of [36, 60, 84]) items.push([`${p} ${BANK_NAMES[p]} key ${key}`, () => renderNote(program(p), key, 100, 0.5, 7, 1.5)]);
  for (const vel of [30, 127]) items.push([`${p} ${BANK_NAMES[p]} vel ${vel}`, () => renderNote(program(p), 60, vel, 0.5, 7, 1.5)]);
}
for (let key = 24; key <= 108; key++) { const d = drum(key); if (d) items.push([`kit key ${key}`, () => renderNote(d.timbre, key, 100, 0.1, d.pan, 1.5)]); }
items.push(["bent note", () => {
  const v = new NoteVoice(program(88), 60, 100), n = 32000, l = new Float32Array(n), r = new Float32Array(n);
  for (let a = 0; a < n; a += 32) { v.bend = 2 * Math.sin(a / 3000); v.render(l, a, 32, r); if (a === 16000) v.release(); }
  return [l, r];
}]);
for (let mode = 0; mode < 4; mode++) items.push([`reverb mode ${mode}`, () => {
  const rv = new LaReverb(32000); rv.set(mode, 5, 7); const n = 32000, x = new Float32Array(n), l = new Float32Array(n), r = new Float32Array(n); x[0] = 1;
  for (let a = 0; a < n; a += 100) rv.process(x.subarray(a, a + 100), l.subarray(a, a + 100), r.subarray(a, a + 100), 100);
  return [l, r];
}]);
items.push(["retro output", () => {
  const o = new OutputStage(32000); o.retro = true; const n = 4000, l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = 0.9 * Math.sin(2 * Math.PI * 440 * i / 32000); r[i] = 0.5 * Math.sin(2 * Math.PI * 660 * i / 32000); }
  o.process(l, r, n); return [l, r];
}]);
// The whole Synth on a MIDI sequence (SysEx, programs, CCs, RPN, bends, sustain, drums), as in tests/dump-voices.cpp.
const songStep = (i: number) => {
  const m: number[][] = [];
  if (i === 0) m.push([0xf0, 0x41, 0x10, 0x16, 0x12, 0x10, 0x00, 0x01, 0x01, 0x05, 0x05, 0x69, 0xf7], [0xc0, 48], [0xc1, 0], [0xc2, 88], [0xb1, 10, 20], [0xb0, 7, 90], [0xb2, 101, 0], [0xb2, 100, 0], [0xb2, 6, 12]);
  if (i < 44) m.push([0x90, 48 + (i * 5) % 24, 80], [0x99, [36, 38, 42, 46][i % 4]!, 70 + i]);
  if (i >= 3 && i < 47) m.push([0x80, 48 + ((i - 3) * 5) % 24, 0]);
  if (i === 8) m.push([0x92, 60, 100]);
  if (i >= 8 && i < 30) { const b = 8192 + Math.floor(4000 * Math.sin(i / 3) + 0.5); m.push([0xe2, b & 127, b >> 7]); }
  if (i === 30) m.push([0x82, 60, 0]);
  if (i === 10) m.push([0x91, 60, 90], [0x91, 64, 90], [0x91, 67, 90]);
  if (i === 20) m.push([0xb0, 64, 127]);
  if (i === 28) m.push([0xb0, 64, 0]);
  if (i === 40) m.push([0x81, 60, 0], [0x81, 64, 0], [0x81, 67, 0]);
  return m;
};
items.push(["synth sequence", () => {
  const synth = new Synth(), steps = 48, step = 2000, n = steps * step + 32000, l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < steps; i++) { for (const m of songStep(i)) synth.midi(m); synth.render(l.subarray(i * step, (i + 1) * step), r.subarray(i * step, (i + 1) * step)); }
  synth.render(l.subarray(steps * step), r.subarray(steps * step)); return [l, r];
}]);

let failed = 0, worst = 0, worstName = "", samples = 0;
for (const [name, render] of items) {
  if (at >= buf.length) { console.log(`FAIL ${name}: missing in the C++ output`); failed++; continue; }
  const [cl, cr] = next(), [tl, tr] = render(); let diff = 0; const n = Math.min(cl.length, tl.length);
  for (let i = 0; i < n; i++) diff = Math.max(diff, Math.abs(cl[i]! - tl[i]!), Math.abs(cr[i]! - tr[i]!));
  // where one side ran a block longer, that block must be silent in the other's terms
  for (const [x, y] of [[cl, tl], [cr, tr]] as const) for (let i = n; i < Math.max(x.length, y.length); i++) diff = Math.max(diff, Math.abs((x[i] ?? 0) - (y[i] ?? 0)));
  const ok = Math.abs(cl.length - tl.length) <= 512 && diff < 1e-4; samples += n;
  if (diff > worst) { worst = diff; worstName = name; }
  if (!ok) { failed++; console.log(`FAIL ${name}: ${tl.length} samples in TypeScript, ${cl.length} in C++, max difference ${diff.toExponential(2)}`); }
}
console.log(failed ? `${failed} of ${items.length} differ` : `all ${items.length} match (${(samples / 32000 / 60).toFixed(1)} min of audio; worst ${worst.toExponential(2)}, ${worstName})`);
process.exit(failed ? 1 : 0);
