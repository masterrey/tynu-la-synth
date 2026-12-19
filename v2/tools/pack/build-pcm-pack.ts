// SPDX-License-Identifier: Apache-2.0
/**
 * Builds the PCM sample pack (src/pcm-pack.ts) from GeneralUser GS and src/pcm-sources.ts. Deterministic: the same .sf2
 * and the same table give the same bytes.
 *
 *   node --experimental-strip-types v2/tools/pack/build-pcm-pack.ts <GeneralUser-GS.sf2> [out.bin] [--s16]
 *
 * Each wave takes one zone of the GM preset at its key (the first zone that plays there, or `pick`), cut at the end of
 * its loop, brought to at most 32 kHz (a windowed sinc; a looped sample is resampled so its loop stays whole samples),
 * peak-normalized and stored as IMA-ADPCM (16-bit where ADPCM would be under 40 dB SNR). `root` sets the key where
 * the sample plays at its own speed. The license file next to the .sf2 is copied beside the pack.
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { PCM_SOURCES, type PcmSource } from "../../src/pcm-sources.ts";
import { imaEncode, imaDecode, dp8Encode, writePack, type PackWave, type PackHeader } from "../../src/pcm-pack.ts";

const args = process.argv.slice(2).filter(a => !a.startsWith("--")), s16 = process.argv.includes("--s16");
if (!args[0]) { console.error("usage: build-pcm-pack.ts <GeneralUser-GS.sf2> [out.bin] [--s16]"); process.exit(1); }
const sf2Path = resolve(args[0]), outPath = resolve(args[1] ?? join(import.meta.dirname, "../../pack/mtynu64-pcm.bin"));
const MAX_RATE = 32000, MIN_SNR = 40, DP8_SNR = 45, DP8_SNR_KIT = 38; // dB: the least each codec must keep (else the next larger one).
// A drum is mostly noise, which hides the codec's own noise: dp8 at 38 dB stays clean on cymbals and hi-hats.

// ---- a minimal SoundFont 2 reader: presets, instruments, zones and samples (no modulators) ----
interface Zone { gens: Map<number, number> }
interface Sf2 { smpl: DataView; presets: { name: string; program: number; bank: number; zones: Zone[]; global?: Zone }[]; insts: { zones: Zone[]; global?: Zone }[]; samples: { name: string; start: number; end: number; ls: number; le: number; rate: number; pitch: number; corr: number }[] }
function readSf2(buf: Buffer): Sf2 {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), str = (o: number, n: number) => buf.toString("latin1", o, o + n).replace(/\0.*$/s, "");
  const chunks: Record<string, [number, number]> = {};
  const walk = (o: number, end: number) => { while (o + 8 <= end) { const id = str(o, 4), size = dv.getUint32(o + 4, true);
    if (id === "LIST") walk(o + 12, o + 8 + size); else chunks[id] = [o + 8, size]; o += 8 + size + (size & 1); } };
  walk(12, buf.length);
  const rec = (id: string, size: number) => { const [o, n] = chunks[id]; return Array.from({ length: n / size }, (_, i) => o + i * size); };
  const gens = (id: string) => rec(id, 4).map(o => [dv.getUint16(o, true), dv.getInt16(o + 2, true), dv.getUint8(o + 2), dv.getUint8(o + 3)] as const);
  const zonesOf = (bags: number[], gen: readonly (readonly [number, number, number, number])[], from: number, to: number, key: number) => {
    const zones: Zone[] = []; let global: Zone | undefined;
    for (let b = from; b < to; b++) { const g = new Map<number, number>();
      for (let k = bags[b]; k < bags[b + 1]; k++) { const [op, amt, lo, hi] = gen[k]; g.set(op, op === 43 || op === 44 ? lo | (hi << 8) : amt); }
      if (!g.has(key) && b === from) global = { gens: g }; else if (g.has(key)) zones.push({ gens: g }); }
    return { zones, global };
  };
  const pbag = rec("pbag", 4).map(o => dv.getUint16(o, true)), ibag = rec("ibag", 4).map(o => dv.getUint16(o, true)), pgen = gens("pgen"), igen = gens("igen");
  const phdr = rec("phdr", 38), inst = rec("inst", 22);
  const presets = phdr.slice(0, -1).map((o, i) => ({ name: str(o, 20), program: dv.getUint16(o + 20, true), bank: dv.getUint16(o + 22, true), ...zonesOf(pbag, pgen, dv.getUint16(o + 24, true), dv.getUint16(phdr[i + 1] + 24, true), 41) }));
  const insts = inst.slice(0, -1).map((o, i) => zonesOf(ibag, igen, dv.getUint16(o + 20, true), dv.getUint16(inst[i + 1] + 20, true), 53));
  const samples = rec("shdr", 46).map(o => ({ name: str(o, 20), start: dv.getUint32(o + 20, true), end: dv.getUint32(o + 24, true), ls: dv.getUint32(o + 28, true), le: dv.getUint32(o + 32, true), rate: dv.getUint32(o + 36, true), pitch: dv.getUint8(o + 40), corr: dv.getInt8(o + 41) }));
  const [so, sn] = chunks.smpl; return { smpl: new DataView(buf.buffer, buf.byteOffset + so, sn), presets, insts, samples };
}
const inRange = (z: Zone | undefined, op: number, v: number) => { const r = z?.gens.get(op); return r === undefined || (v >= (r & 255) && v <= r >> 8); };

/** The zone a GM program plays at a key and velocity: its sample cut to the loop end, the loop, rate and root pitch (Hz). */
function zoneSample(sf: Sf2, program: number, key: number, vel: number, pick = 0, bank = 0) {
  const preset = sf.presets.find(p => p.bank === bank && p.program === program); if (!preset) throw new Error(`no preset ${bank}:${program}`);
  const found: { g: Map<number, number>; add: Map<number, number> }[] = [];
  for (const pz of preset.zones) { if (!inRange(pz, 43, key) || !inRange(pz, 44, vel)) continue; const ins = sf.insts[pz.gens.get(41)!];
    for (const iz of ins.zones) { if (!inRange(iz, 43, key) || !inRange(iz, 44, vel)) continue;
      found.push({ g: new Map([...(ins.global?.gens ?? []), ...iz.gens]), add: new Map([...(preset.global?.gens ?? []), ...pz.gens]) }); } }
  const z = found[pick]; if (!z) throw new Error(`program ${program} plays nothing at key ${key}`);
  const G = (op: number) => z.g.get(op) ?? 0, s = sf.samples[G(53)];
  const start = s.start + G(0) + 32768 * G(4), end = s.end + G(1) + 32768 * G(12), ls = s.ls + G(2) + 32768 * G(45), le = s.le + G(3) + 32768 * G(50), looped = (G(54) & 1) === 1;
  const stop = looped ? le : end, data = new Float64Array(stop - start); for (let i = 0; i < data.length; i++) data[i] = sf.smpl.getInt16(2 * (start + i), true) / 32768;
  const root = z.g.has(58) && G(58) >= 0 ? G(58) : s.pitch, tune = G(51) + (z.add.get(51) ?? 0) + (G(52) + (z.add.get(52) ?? 0) + s.corr) / 100;
  return { name: s.name, data, rate: s.rate, loopStart: looped ? ls - start : 0, loopEnd: looped ? le - start : 0, rootHz: 440 * 2 ** ((root - tune - 69) / 12), att: (G(48) + (z.add.get(48) ?? 0)) / 10,
    /** semitones the zone plays at `key`, from its own speed (scale tuning: a drum zone often ignores the key) */ shift: (z.g.has(56) ? G(56) : 100) / 100 * (key - root) + tune };
}
type Raw = ReturnType<typeof zoneSample>;

/** To at most 32 kHz. A loop keeps a whole number of samples: the ratio is set by it, and the loop is read periodically. */
function toRate(r: Raw): Raw {
  if (r.rate <= MAX_RATE) return r;
  const L = r.loopEnd - r.loopStart, ratio = L > 0 ? Math.max(1, Math.round(L * MAX_RATE / r.rate)) / L : MAX_RATE / r.rate;
  const k0 = L > 0 ? Math.round(r.loopStart * ratio) : 0, n = L > 0 ? k0 + Math.round(L * ratio) : Math.ceil(r.data.length * ratio), out = new Float64Array(n);
  const at = (j: number) => { if (L > 0) while (j >= r.loopEnd) j -= L; return j < 0 || j >= r.data.length ? 0 : r.data[j]; };
  const W = 16 / ratio; // half-width in source samples, the cutoff at the new Nyquist
  for (let k = 0; k < n; k++) { const t = L > 0 ? r.loopStart + (k - k0) / ratio : k / ratio; let acc = 0;
    for (let j = Math.ceil(t - W); j <= Math.floor(t + W); j++) { const x = t - j, u = x / W, win = 0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u), y = ratio * x;
      acc += at(j) * ratio * (y === 0 ? 1 : Math.sin(Math.PI * y) / (Math.PI * y)) * win; }
    out[k] = acc; }
  return { ...r, data: out, rate: r.rate * ratio, loopStart: L > 0 ? k0 : 0, loopEnd: L > 0 ? n : 0 };
}

/** Stainless Steel's role: a high, slightly metallic air under strings, organs and flutes. Seeded noise through a
 *  highpass into three narrow resonances (metallic, not hiss: P2 round), 0.5 s looped with a cross-fade (no seam). */
function genAir(): Raw {
  const R = 32000, N = R / 2, X = 2000, a = new Float64Array(N + X); let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 31 - 1; };
  const bp = [3100, 4700, 7300].map(f => ({ g: Math.tan(Math.PI * f / R), s1: 0, s2: 0 })); let h1 = 0, h2 = 0;
  for (let i = 0; i < a.length; i++) { let x = rnd(); const hg = Math.tan(Math.PI * 2200 / R); // 2-pole highpass, then the resonances
    const hp = (x - (Math.SQRT2 + hg) * h1 - h2) / (1 + Math.SQRT2 * hg + hg * hg), v1 = hg * hp, b = v1 + h1; h1 = b + v1; const v2 = hg * b, l = v2 + h2; h2 = l + v2; x = hp;
    let y = 0; for (const f of bp) { const q = 1 / 24, hh = (x - (q + f.g) * f.s1 - f.s2) / (1 + q * f.g + f.g * f.g), u1 = f.g * hh, bb = u1 + f.s1; f.s1 = bb + u1; const u2 = f.g * bb; f.s2 += 2 * u2; y += bb; }
    a[i] = y; }
  const out = new Float64Array(N); for (let i = 0; i < N; i++) { const w = i < X ? i / X : 1; out[i] = Math.sqrt(w) * a[i] + Math.sqrt(1 - w) * a[N + i]; }
  return { name: "air (generated)", data: out, rate: R, loopStart: 0, loopEnd: N, rootHz: 261.63, att: 0 };
}

const sf = readSf2(readFileSync(sf2Path)), waves: Record<number, PackWave> = {}, blobs: Uint8Array[] = [], seen: { blob: Uint8Array; offset: number }[] = []; let offset = 0;
/** A wave's sample before `once` (a Loop wave takes the loop of its source wave even when that one plays once). */
const baseOf = (w: number, src: PcmSource): Raw => src.gen === "air" ? genAir()
  : src.loopOf !== undefined ? (() => { const r = baseOf(src.loopOf, PCM_SOURCES[src.loopOf]); const L = r.loopEnd - r.loopStart;
      if (L <= 0) throw new Error(`wave ${w}: wave ${src.loopOf} has no loop`); return { ...r, name: r.name + " (loop)", data: r.data.slice(r.loopStart, r.loopEnd), loopStart: 0, loopEnd: L }; })()
  : src.kit !== undefined ? (() => { const at = (p?: number) => zoneSample(sf, src.kit!, src.key!, src.vel ?? 100, p, 128), m = at(src.pick), r = toRate(layered(m, (src.with ?? []).map(at)));
      return { ...r, rootHz: 440 * 2 ** (((src.root ?? 60) - 69) / 12) / 2 ** (m.shift / 12) }; })() // the kit's pitch for that key, at `root`
  : (() => { const key = src.key ?? 60 + 12 * (src.oct ?? 0), r = toRate(layered(zoneSample(sf, src.gm!, key, src.vel ?? 100, src.pick), (src.with ?? []).map(p => zoneSample(sf, src.gm!, key, src.vel ?? 100, p))));
      return src.root === undefined ? r : { ...r, rootHz: 440 * 2 ** ((src.root - 69) / 12) }; })();
const rawOf = (w: number, src: PcmSource): Raw => cut(once(lowpass(baseOf(w, src), src.lp), src.once), src.len);
/** A one-shot kept to `len` seconds, with a 20 ms fade at the cut (long cymbals). */
function cut(r: Raw, len?: number): Raw { const n = len ? Math.round(len * r.rate) : 0; if (!n || r.loopEnd > r.loopStart || n >= r.data.length) return r;
  const d = r.data.slice(0, n), f = Math.round(r.rate * 0.02); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f; return { ...r, data: d }; }
/** A gentle lowpass (windowed sinc, read through the loop so it stays seamless): takes the hiss off a bright sample. */
function lowpass(r: Raw, hz?: number): Raw {
  if (!hz) return r; const d = r.data, n = d.length, L = r.loopEnd - r.loopStart, fc = hz / r.rate, W = 48, out = new Float64Array(n);
  const at = (j: number) => { if (L > 0) while (j >= r.loopEnd) j -= L; return j < 0 || j >= n ? 0 : d[j]; };
  const h = Array.from({ length: 2 * W + 1 }, (_, i) => { const k = i - W, u = k / W, x = 2 * fc * k; return 2 * fc * (k === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * (0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u)); });
  for (let i = 0; i < n; i++) { let a = 0; for (let k = -W; k <= W; k++) a += h[k + W] * at(i + k); out[i] = a; }
  return { ...r, data: out };
}
/** Other zones of the same key mixed into the main one, as the SoundFont layers them: each keeps its pitch and level
 *  (attenuation) relative to the main zone. Only for one-shot layers. */
function layered(m: Raw, extra: Raw[]): Raw {
  if (!extra.length) return m; const parts = extra.map(e => ({ e, q: m.rootHz * e.rate / (e.rootHz * m.rate), g: 10 ** ((m.att - e.att) / 20) }));
  const n = Math.max(m.data.length, ...parts.map(p => Math.ceil(p.e.data.length / p.q))), d = new Float64Array(n); d.set(m.data);
  for (const { e, q, g } of parts) { const x = e.data, at = (j: number) => j >= 0 && j < x.length ? x[j] : 0;
    for (let i = 0; i < n; i++) { const t = i * q, j = Math.floor(t), f = t - j, xm = at(j - 1), x0 = at(j), x1 = at(j + 1), x2 = at(j + 2);
      d[i] += g * ((((0.5 * (x2 - xm) + 1.5 * (x0 - x1)) * f + (xm - 2.5 * x0 + 2 * x1 - 0.5 * x2)) * f + 0.5 * (x1 - xm)) * f + x0); } }
  return { ...m, name: [m.name, ...extra.map(e => e.name)].join(" + "), data: d, loopStart: 0, loopEnd: 0 };
}
/** An attack wave plays once: its loop is played through one more time with a 5 ms fade, then it stops. */
function once(r: Raw, on = false): Raw { if (!on || r.loopEnd <= r.loopStart) return r; const L = r.loopEnd - r.loopStart, d = new Float64Array(r.data.length + L), f = Math.round(r.rate * 0.005);
  d.set(r.data); d.set(r.data.subarray(r.loopStart, r.loopEnd), r.data.length); for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f; return { ...r, data: d, loopStart: 0, loopEnd: 0 }; }
for (const [k, src] of Object.entries(PCM_SOURCES)) {
  if (src.gen) continue; // made live by pcm.ts (AirVoice), no sample
  const w = Number(k), r = rawOf(w, src); let peak = 0; for (const v of r.data) peak = Math.max(peak, Math.abs(v));
  const pcm = Int16Array.from(r.data, v => Math.round(v / (peak || 1) * 0.95 * 32767));
  let blob: Uint8Array, extra: Partial<PackWave> = {}, codec: PackWave["codec"];
  // The smallest codec that keeps the wave clean: IMA-ADPCM (4 bits) at MIN_SNR, dp8 (8 bits) at DP8_SNR, else 16-bit.
  const x = Float64Array.from(pcm, v => v / 32768), snrOf = (d: ArrayLike<number>) => { let sig = 0, err = 0; for (let i = 0; i < x.length; i++) { sig += x[i] ** 2; err += (d[i] - x[i]) ** 2; } return 10 * Math.log10(sig / (err || 1e-30)); };
  const e = imaEncode(pcm), snr = snrOf(imaDecode(e.data, pcm.length, e.first, e.index));
  const dp = ([1, 2] as const).map(order => ({ order, ...dp8Encode(x, order) })).map(d => ({ ...d, snr: snrOf(d.decoded) })).sort((p, q) => q.snr - p.snr)[0];
  if (s16) { codec = "s16"; blob = new Uint8Array(pcm.buffer.slice(0)); }
  else if (snr >= MIN_SNR) { codec = "ima"; blob = e.data; extra = { first: e.first, index: e.index }; }
  else if (dp.snr >= (src.kit !== undefined ? DP8_SNR_KIT : DP8_SNR)) { codec = "dp8"; blob = dp.data; extra = { order: dp.order }; }
  else { codec = "s16"; blob = new Uint8Array(pcm.buffer.slice(0)); }
  const same = seen.find(o => o.blob.length === blob.length && o.blob.every((v, i) => v === blob[i])); // identical waves share their data
  waves[w] = { codec, offset: same ? same.offset : offset, bytes: blob.length, length: pcm.length, rate: Math.round(r.rate * 1000) / 1000, loopStart: r.loopStart, loopEnd: r.loopEnd, rootHz: Math.round(r.rootHz * 1000) / 1000, ...extra };
  if (!same) { seen.push({ blob, offset }); blobs.push(blob); offset += blob.length; }
  console.log(String(w).padStart(3), r.name.padEnd(24), `${(pcm.length / r.rate).toFixed(2)} s`, `${(blob.length / 1024).toFixed(1)} KB`, `${codec}${codec === "dp8" ? " order " + dp.order : ""} (ima ${snr.toFixed(1)} dB, dp8 ${dp.snr.toFixed(1)} dB)${same ? " shared" : ""}`, r.loopEnd > r.loopStart ? `loop ${((r.loopEnd - r.loopStart) / r.rate * 1000).toFixed(1)} ms` : "one-shot");
}
const header: PackHeader = { version: 1, credit: "Samples from GeneralUser GS by S. Christian Collins (schristiancollins.com), under its license (GeneralUser-GS-LICENSE.txt).", waves };
const bytes = writePack(header, blobs); mkdirSync(dirname(outPath), { recursive: true }); writeFileSync(outPath, bytes);
const lic = join(dirname(sf2Path), "GeneralUser-GS-LICENSE.txt"); if (existsSync(lic)) copyFileSync(lic, join(dirname(outPath), "GeneralUser-GS-LICENSE.txt"));
console.log(`${Object.keys(waves).length} waves, ${(bytes.length / 1024).toFixed(1)} KB -> ${outPath}`);
