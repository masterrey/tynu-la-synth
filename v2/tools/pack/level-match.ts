// SPDX-License-Identifier: Apache-2.0
/**
 * Starting levels for the pack's waves: each sample's `db` is set so it plays as loud as the approved II's wave did
 * (RMS over 10-310 ms at C4), `fade` follows its level over the note (RMS in windows around PCM_FADE_T, from -60 to
 * +6 dB in the attack and at most 0 from 0.2 s, so a loop is never raised over its noise; left out when it stays within
 * 1.5 dB), and `fix` keeps that wave's timbre level compensation, so mixed timbres keep their balance.
 * Writes both into src/pcm-sources.ts; from there they are ours to move by ear. Needs the local ruler
 * (src/local/pcm-ruler.ts, gitignored) and a built pack.
 *
 *   node --experimental-strip-types v2/tools/pack/level-match.ts [pack.bin]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = join(import.meta.dirname, "../../src");
await import(new URL("file:///" + join(src, "local/pcm-ruler.ts").replace(/\\/g, "/")).href).catch(() => { console.error("Needs the local ruler: src/local/pcm-ruler.ts."); process.exit(1); });
const P = await import("../../src/pcm.ts"), K = await import("../../src/pcm-pack.ts"), S = await import("../../src/pcm-sources.ts");
const ruler = { abs: { ...P.PCM_ABS_DB } };
const pack = K.readPack(readFileSync(process.argv[2] ?? join(import.meta.dirname, "../../pack/mtynu64-pcm.bin")));
const R = 32000, rms = (v: { next(f: number): number }) => { let e = 0, n = 0; for (let i = 0; i < 0.31 * R; i++) { const x = v.next(261.63); if (i >= 0.01 * R) { e += x * x; n++; } } return Math.sqrt(e / n); };
const EDGES = [0, 0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 2.4];
const wins = (v: { next(f: number): number }) => EDGES.slice(1).map((_, i) => { let e = 0; const a = EDGES[i] * R, b = EDGES[i + 1] * R; for (let j = a; j < b; j++) { const x = v.next(261.63); e += x * x; } return Math.sqrt(e / (b - a)); });
const out: Record<number, { db: number; fix: number; fade?: number[] }> = {};
const rmsLong = (v: { next(f: number): number }) => { let e = 0; for (let i = 0; i < 2.4 * R; i++) { const x = v.next(261.63); e += x * x; } return Math.sqrt(e / (2.4 * R)); }; // a phrase: over the whole loop
for (const k of [...Object.keys(pack.samples), ...Object.keys(S.PCM_SOURCES).filter(w => S.PCM_SOURCES[Number(w)].gen)]) {
  const w = Number(k), co = S.PCM_SOURCES[w].kit !== undefined ? 36 : -1, phr = S.PCM_SOURCES[w].gen === "phrase", ms = phr ? rmsLong : rms, ref = ms(new P.PcmVoice(w, R, co)); // the approved wave (ruler)
  P.installPcmSamples(pack.samples[w] ? { [w]: pack.samples[w] } : pack.samples); /* a live wave (gen) plays once a pack is installed */ const was = S.PCM_SOURCES[w].db, trim = S.PCM_SOURCES[w].trim; S.PCM_SOURCES[w].db = 0; delete S.PCM_SOURCES[w].trim;
  const fadeWas = S.PCM_SOURCES[w].fade; delete S.PCM_SOURCES[w].fade;
  const now = ms(P.makePcmVoice(w, R)), wr = wins(new P.PcmVoice(w, R, co)), wn = wins(P.makePcmVoice(w, R)); S.PCM_SOURCES[w].db = was; S.PCM_SOURCES[w].fade = fadeWas; if (trim !== undefined) S.PCM_SOURCES[w].trim = trim; P.installPcmSamples({});
  const db = Math.round(20 * Math.log10(ref / now) * 10) / 10; let last = 0;
  const fade = wr.map((r, i) => { if (wn[i] > 1e-7) last = Math.max(-60, Math.min(i >= 3 ? 0 : 6, Math.round(20 * Math.log10(Math.max(r, 1e-9) / wn[i]) - db))); return last; });
  out[w] = { db, fix: ruler.abs[w] ?? 1.7, ...(!phr && fade.some(v => Math.abs(v) > 1.5) ? { fade } : {}) };
  console.log(String(w).padStart(3), `ref ${(20 * Math.log10(ref)).toFixed(1)} dB`, `sample ${(20 * Math.log10(now)).toFixed(1)} dB`, `-> db ${out[w].db}, fix ${out[w].fix}`, out[w].fade ? `fade ${out[w].fade.join(" ")}` : "");
}
const file = join(src, "pcm-sources.ts"); let text = readFileSync(file, "utf8");
for (const [w, { db, fix, fade }] of Object.entries(out)) text = text.replace(new RegExp(`^(  ${w}: \\{)(.*?)( note:)`, "m"), (_, a, mid: string, c) => `${a}${mid.replace(/ db: [-\d.]+,| fix: [-\d.]+,| fade: \[[^\]]*\],/g, "")} db: ${db}, fix: ${fix},${fade ? ` fade: [${fade.join(", ")}],` : ""}${c}`);
writeFileSync(file, text); console.log("written:", file);
