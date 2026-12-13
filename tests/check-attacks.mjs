// SPDX-License-Identifier: Apache-2.0
// Compares the C++ attacks (tests/dump-attacks.cpp output) with web/dist/la.js: node tests/check-attacks.mjs attacks.f32
import { readFileSync } from "node:fs";
const { renderLaAttack, renderLaDrum, LA_ATTACKS, LA_DRUM_NOTES } = await import(new URL("../web/dist/la.js", import.meta.url));
const buffer = readFileSync(process.argv[2] ?? "attacks.f32"); let at = 0, worst = 0, failed = 0;
const next = () => { const n = buffer.readUInt32LE(at); at += 4; const data = new Float32Array(buffer.buffer.slice(buffer.byteOffset + at, buffer.byteOffset + at + n * 4)); at += n * 4; return data; };
const expected = [...LA_ATTACKS.map(kind => [kind, renderLaAttack(kind, 60, 48000)]), ...LA_DRUM_NOTES.map(note => [`drum ${note}`, renderLaDrum(note, 48000)])];
for (const [name, js] of expected) {
  const cpp = next(); let diff = 0; for (let i = 0; i < js.length; i++) diff = Math.max(diff, Math.abs(js[i] - (cpp[i] ?? 0)));
  worst = Math.max(worst, diff); const ok = cpp.length === js.length && diff < 1e-4; if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(9)} ${js.length} samples, max difference ${diff.toExponential(2)}`);
}
console.log(failed ? `${failed} differ` : `all ${expected.length} match (worst ${worst.toExponential(2)})`); process.exit(failed ? 1 : 0);
