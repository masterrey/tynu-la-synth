// LOCAL ONLY: compares the voice with the local reference, using the factory timbres as test input (read at run time, never copied). Writes WAVs and manifest.json to $OUT (tools/compare/local, ignored by git).
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import { parseTimbre, timbreBytes, type Timbre } from "../../src/timbre.ts";
import { renderNote, TUNE } from "../../src/voice.ts";
await import(new URL("../../src/local/pcm-ruler.ts", import.meta.url).href).catch(() => console.warn("Sem a régua local (src/local/pcm-ruler.ts): as ondas PCM tocam o substituto neutro."));
if (process.env.TUNE) Object.assign(TUNE, JSON.parse(process.env.TUNE));
const P = await import(pathToFileURL("C:/Users/maste/OneDrive - Fundação São Paulo/Documentos/mt32-synth/js/presets-data.js").href);
const { synth, render } = await import(pathToFileURL(import.meta.dirname + "/proto.mjs").href);
const { dt1 } = await import(pathToFileURL(import.meta.dirname + "/probe.mjs").href);
const RATE = 32000;
const toTimbre = (t: any): Timbre => ({ name: t.name, structure12: t.s12, structure34: t.s34, partialMask: t.mute, noSustain: !!t.noSus, partials: t.partials.map((p: any) => ({
  wg: { coarse: p.pc, fine: p.pf, keyfollow: p.pkf, bender: p.pbe, waveform: p.wf, pcmWave: p.pcm, pulseWidth: p.pw, pulseVelo: p.pwvs },
  pitchEnv: { depth: p.pe.d, velo: p.pe.vs, timeKeyfollow: p.pe.tkf, time: p.pe.t, level: p.pe.l }, lfo: { rate: p.lfo.r, depth: p.lfo.d, modSens: p.lfo.ms },
  tvf: { cutoff: p.tvf.co, resonance: p.tvf.re, keyfollow: p.tvf.kf, biasPoint: p.tvf.bp, biasLevel: p.tvf.bl, envDepth: p.tvf.ed, envVelo: p.tvf.evs, envDepthKeyfollow: p.tvf.edkf, envTimeKeyfollow: p.tvf.etkf, time: p.tvf.et, level: p.tvf.el },
  tva: { level: p.tva.lv, velo: p.tva.vs, biasPoint1: p.tva.bp1, biasLevel1: p.tva.bl1, biasPoint2: p.tva.bp2, biasLevel2: p.tva.bl2, envTimeKeyfollow: p.tva.etkf, envTimeVelo: p.tva.etvs, time: p.tva.et, level4: p.tva.el } })) });
function reference(bytes: number[], note: number, vel: number, hold: number, tail: number) {
  const s = synth(RATE); s.playSysex(new Uint8Array(dt1(0x100003, [0]))); s.playSysex(new Uint8Array(dt1(0x040000, bytes))); render(s, 0.05);
  s.noteOn(0, note, vel); const a = render(s, hold); s.noteOff(0, note); const b = render(s, tail);
  const st = new Float32Array(a.length + b.length); st.set(a); st.set(b, a.length); const m = new Float32Array(st.length / 2); for (let i = 0; i < m.length; i++) m[i] = (st[2 * i] + st[2 * i + 1]) / 2; return m;
}
const W = 640, db = (v: number) => 20 * Math.log10(Math.max(v, 1e-7));
const rms = (x: Float32Array) => { const o: number[] = []; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let j = 0; j < W; j++) s += x[i + j] ** 2; o.push(Math.sqrt(s / W)); } return o; };
function centroid(x: Float32Array, from: number, len: number) { // DFT magnitude centroid over a window, 1024 points
  const N = 2048, a = Math.floor(from * RATE); let num = 0, den = 0;
  for (let k = 1; k < N / 2; k += 2) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = (x[a + i] ?? 0) * w; re += v * Math.cos(2 * Math.PI * k * i / N); im -= v * Math.sin(2 * Math.PI * k * i / N); } const m = Math.hypot(re, im); num += m * k * RATE / N; den += m; }
  return den ? num / den : 0;
}
function wav(path: string, x: Float32Array) { const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2)); fs.writeFileSync(path, b); }
const names: string[] = process.argv[2]?.endsWith(".json") ? JSON.parse(fs.readFileSync(process.argv[2], "utf8")) : process.argv.slice(2);
const all = [...P.TIMBRES_A, ...P.TIMBRES_B];
const rows: string[] = [], OUT = process.env.OUT ?? import.meta.dirname + "/ab", manifest: any[] = []; fs.mkdirSync(OUT, { recursive: true });
for (const name of names) {
  const src = all.find((t: any) => t.name.trim() === name); if (!src) { rows.push(`${name}: not found`); continue; }
  const bytes = timbreBytes(toTimbre(src)), t = parseTimbre(bytes);
  const pcm = [0, 1, 2, 3].filter(i => (t.partialMask >> i) & 1).some(i => ((([0, 0, 2, 2, 1, 3, 3, 0, 3, 0, 2, 1, 3][i < 2 ? t.structure12 : t.structure34]) >> (1 - (i & 1))) & 1));
  const segs: [number, number][] = [[48, 1.2], [60, 1.2], [72, 1.2]];
  let envErr = 0, envN = 0, lvl = 0, cent: string[] = [], rel: string[] = []; const refAll: Float32Array[] = [], oursAll: Float32Array[] = [];
  for (const [note, hold] of segs) {
    const r = reference(bytes, note, 100, hold, 0.8), o = renderNote(t, note, 100, hold, 0.8, RATE);
    const rr = rms(r), oo = rms(o), n = Math.min(rr.length, oo.length);
    const peakR = Math.max(...rr), off = db(Math.max(...oo)) - db(peakR); lvl += off / segs.length;
    const held = Math.floor(hold * RATE / W);
    for (let i = 0; i < Math.min(n, held); i++) if (db(rr[i]) > db(peakR) - 30) { envErr += Math.abs((db(oo[i]) - off) - db(rr[i])); envN++; }
    const drop = (xs: number[]) => { const top = xs[held - 1]; const i = xs.slice(held).findIndex(v => db(v) < db(top) - 20); return i < 0 ? 0.8 : i * W / RATE; };
    rel.push(`${drop(rr).toFixed(2)}/${drop(oo).toFixed(2)}`);
    cent.push(`${(centroid(o, 0.3, 0) / centroid(r, 0.3, 0)).toFixed(2)}`);
    const nr = peakR, no = Math.max(...oo); refAll.push(r.map(v => v / nr * 0.25)); oursAll.push(o.map(v => v / no * 0.25));
  }
  const cat = (xs: Float32Array[]) => { const tot = xs.reduce((a, b) => a + b.length, 0), o = new Float32Array(tot); let p = 0; for (const x of xs) { o.set(x, p); p += x.length; } return o; };
  const file = name.replace(/[^A-Za-z0-9]+/g, "-");
  // How much our side changed since the last render (dB of the difference re the signal): the page lists only those.
  let change = -120; const newB = cat(oursAll), oldPath = `${OUT}/${file}-B.wav`;
  if (fs.existsSync(oldPath)) { const ob = fs.readFileSync(oldPath), n = Math.min(newB.length, (ob.length - 44) / 2); let d = 0, e = 0; for (let i = 0; i < n; i++) { const q = Math.max(-1, Math.min(1, newB[i])); const o = ob.readInt16LE(44 + i * 2) / 32767; d += (q - o) ** 2; e += o * o; } change = 10 * Math.log10(d / (e + 1e-12) + 1e-12); }
  // Timbres rated "igual" are done (local/frozen.json): say so loudly if one of them moved.
  const frozenPath = `${OUT}/frozen.json`, frozen: string[] = fs.existsSync(frozenPath) ? JSON.parse(fs.readFileSync(frozenPath, "utf8")) : [];
  if (frozen.includes(t.name.trim()) && change > -30) console.error(`!! FROZEN ${t.name.trim()} changed (${change.toFixed(1)} dB): it was rated igual`);
  if (!process.env.NOWAV) { wav(`${OUT}/${file}-A.wav`, cat(refAll)); wav(oldPath, newB); }
  manifest.push({ name, file, kind: pcm ? "pcm" : "synth", envelope: +(envErr / envN).toFixed(1), release: rel[1].split("/").map(Number), level: +lvl.toFixed(1), brightness: cent.map(Number), notes: ["C3", "C4", "C5"], hold: 1.2, tail: 0.8, change: +change.toFixed(1) });
  rows.push(`${name.padEnd(11)} ${pcm ? "PCM " : "synth"} held envelope ${(envErr / envN).toFixed(1)} dB · release ref/ours ${rel[1]} s · level ${lvl >= 0 ? "+" : ""}${lvl.toFixed(1)} dB · brightness ours/ref C3 C4 C5 = ${cent.join(" ")}`);
}
console.log(rows.join("\n"));
if (process.env.OUT) fs.writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ made: new Date().toISOString(), round: +(process.env.ROUND ?? 1), timbres: manifest }, null, 1));
