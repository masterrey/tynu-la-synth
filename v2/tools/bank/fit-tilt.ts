// SPDX-License-Identifier: Apache-2.0
/**
 * Second stage of the spectrum fit (after fit-bank.ts): the balance of highs. For each program, the share of energy above
 * 2.5 kHz (C3, C4, C5; velocities 80 and 115; whole note) is brought to the approved II's by moving the cutoff of our
 * synth partials together, and the loudness kept by moving their levels. Rewrites src/bank/fit.ts. Local: needs the ruler.
 *
 *   node --experimental-strip-types v2/tools/bank/fit-tilt.ts <from> <to> <out.json>
 *   node --experimental-strip-types v2/tools/bank/fit-tilt.ts --merge <a.json> ...
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const { FIT_PROGRAMS, FIT_KIT } = await import("../../src/bank/fit.ts");
type Fx = [number, number, number][];
if (process.argv[2] === "--merge") {
  const prog: Record<number, Fx> = { ...FIT_PROGRAMS }; for (const f of process.argv.slice(3)) Object.assign(prog, JSON.parse(readFileSync(f, "utf8")));
  const src = readFileSync(join(root, "src/bank/fit.ts"), "utf8").replace(/export const FIT_PROGRAMS[^\n]*\n/, `export const FIT_PROGRAMS: Record<number, [number, number, number][]> = ${JSON.stringify(prog)};\n`);
  writeFileSync(join(root, "src/bank/fit.ts"), src.replace("(numbers only):", "(numbers only), highs balanced by tools/bank/fit-tilt.ts:")); console.log("wrote src/bank/fit.ts"); process.exit(0);
}
await import(new URL("file:///" + join(root, "src/local/pcm-ruler.ts").replace(/\\/g, "/")).href);
const J = JSON.parse(readFileSync(join(root, "tools/compare/local/live/timbres.json"), "utf8"));
const { installPcmSamples } = await import("../../src/pcm.ts"), { readPack } = await import("../../src/pcm-pack.ts");
const { parseTimbre, STRUCTURE_PCM } = await import("../../src/timbre.ts"), { renderNote } = await import("../../src/voice.ts");
const { UNLEVELLED } = await import("../../src/bank/bank.ts"), { FIELDS, applyFit } = await import("../../src/bank/fit-apply.ts");
installPcmSamples(readPack(readFileSync(join(root, "pack/mtynu64-pcm.bin"))).samples);
const R = 32000, N = 2048, CUT = FIELDS.findIndex(f => f.name === "cutoff"), LVL = FIELDS.findIndex(f => f.name === "level");
function fft(re: Float64Array, im: Float64Array) { const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), u = i + k, v = u + len / 2, tr = re[v] * c - im[v] * s, ti = re[v] * s + im[v] * c; re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; } } }
/** Highs (dB share of energy above 2.5 kHz) and loudness (dB) of a timbre, over keys and velocities. */
function measure(t: Parameters<typeof renderNote>[0]) { let hi = 0, all = 0, sq = 0, n = 0;
  for (const key of [48, 60, 72]) for (const vel of [80, 115]) { const x = renderNote(t, key, vel, 1.0, 0.3, R);
    for (let i = 0; i < x.length; i++) sq += x[i] * x[i]; n += x.length;
    for (let at = 0; at + N <= x.length; at += N / 2) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[at + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im);
      for (let k = 1; k < N / 2; k++) { const e = re[k] * re[k] + im[k] * im[k]; all += e; if (k * R / N > 2500) hi += e; } } }
  return { hi: 10 * Math.log10(hi / all + 1e-12), db: 10 * Math.log10(sq / n + 1e-20) }; }

const [from, to, outFile] = [+process.argv[2], +process.argv[3], process.argv[4]], out: Record<number, Fx> = {};
for (let i = from; i <= to; i++) {
  const ours = UNLEVELLED[i], ref = measure(parseTimbre(Uint8Array.from(J.melodic[i].b))), base: Fx = (FIT_PROGRAMS[i] ?? []).map(x => [...x] as [number, number, number]);
  const synth: number[] = [], all: number[] = [];
  for (let p = 0; p < 4; p++) { if (!((ours.partialMask >> p) & 1)) continue; all.push(p); if (!(((STRUCTURE_PCM[p < 2 ? ours.structure12 : ours.structure34] >> (1 - (p & 1))) & 1))) synth.push(p); }
  const get = (fx: Fx, p: number, f: number, t = applyFit(ours, fx)) => FIELDS[f].get(t.partials[p]);
  const set = (fx: Fx, p: number, f: number, v: number) => { const e = fx.find(x => x[0] === p && x[1] === f); const c = Math.round(Math.max(FIELDS[f].min, Math.min(FIELDS[f].max, v))); if (e) e[2] = c; else fx.push([p, f, c]); };
  const fitT = applyFit(ours, base), cut0 = synth.map(p => get(base, p, CUT, fitT)), lvl0 = all.map(p => get(base, p, LVL, fitT));
  const at = (dc: number, dl: number) => { const fx = base.map(x => [...x] as [number, number, number]); synth.forEach((p, j) => set(fx, p, CUT, cut0[j] + dc)); all.forEach((p, j) => set(fx, p, LVL, lvl0[j] + dl)); return fx; };
  const start = measure(applyFit(ours, base)); let dc = 0;
  if (synth.length && Math.abs(start.hi - ref.hi) > 1) { // bisection on the cutoff offset, -60..+30
    let lo = -60, hi = 30; for (let k = 0; k < 9; k++) { const mid = Math.round((lo + hi) / 2), m = measure(applyFit(ours, at(mid, 0))); if (m.hi > ref.hi) hi = mid; else lo = mid; if (hi - lo <= 1) break; }
    dc = Math.abs(measure(applyFit(ours, at(lo, 0))).hi - ref.hi) < Math.abs(measure(applyFit(ours, at(hi, 0))).hi - ref.hi) ? lo : hi; }
  let dl = 0; for (let k = 0; k < 8; k++) { const m = measure(applyFit(ours, at(dc, dl))), d = start.db - m.db; if (Math.abs(d) < 0.4) break; dl += Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * 1.5)); }
  let fx = at(dc, dl), end = measure(applyFit(ours, fx));
  // Kept only where it helps and the loudness holds (where the synth part is too small to carry the highs, it does not).
  if (Math.abs(end.hi - ref.hi) >= Math.abs(start.hi - ref.hi) - 0.3 || Math.abs(end.db - start.db) > 1) { fx = base; end = start; dc = 0; dl = 0; }
  out[i] = fx.filter(([p, f, v]) => v !== FIELDS[f].get(ours.partials[p]));
  console.log(i, ours.name.padEnd(14), "agudos", (start.hi - ref.hi).toFixed(1), "->", (end.hi - ref.hi).toFixed(1), "dB | corte", dc, "nível", dl, "| volume", (end.db - start.db).toFixed(1));
  writeFileSync(outFile, JSON.stringify(out));
}
