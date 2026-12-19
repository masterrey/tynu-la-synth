import { pathToFileURL } from "node:url";
const base = "C:/Users/maste/OneDrive - Fundação São Paulo/Documentos/mt32-synth/js/";
const P = await import(pathToFileURL(base + "presets-data.js").href);
const W = await import(pathToFileURL(base + "waves.js").href);
const STRUCT = [0, 0, 2, 2, 1, 3, 3, 0, 3, 0, 2, 1, 3], MIX = [0, 1, 0, 1, 1, 0, 1, 3, 3, 2, 2, 2, 2];
const all = [...P.TIMBRES_A, ...P.TIMBRES_B].map(t => ({ t, kind: "melodic" })).concat(P.TIMBRES_R.map(t => ({ t, kind: "rhythm" })));
const c = {}; const inc = (k, n = 1) => c[k] = (c[k] || 0) + n; const pcm = {};
for (const { t, kind } of all) {
  let usesPcm = false;
  for (let i = 0; i < 4; i++) {
    if (!((t.mute >> i) & 1)) continue;
    const s = i < 2 ? t.s12 : t.s34, isPcm = (STRUCT[s] >> (1 - (i & 1))) & 1;
    const p = t.partials[i]; inc(kind + " partials");
    if (isPcm) { usesPcm = true; inc(kind + " pcm partials"); pcm[p.pcm] = (pcm[p.pcm] || 0) + 1; }
    else { inc(kind + (p.wf & 1 ? " saw" : " square")); if (p.pw !== 0) inc(kind + " pulse width≠0"); }
    if (p.pkf !== 11) inc(kind + " pitch keyfollow≠1");
    if (p.pe.d) inc(kind + " pitch env");
    if (p.lfo.d) inc(kind + " pitch LFO");
    if (p.tvf.ed) inc(kind + " TVF env");
    if (p.tvf.re) inc(kind + " resonance");
    if (p.tvf.bl !== 7) inc(kind + " TVF bias");
    if (p.tva.bl1 !== 12 || p.tva.bl2 !== 12) inc(kind + " TVA bias");
    if (p.tva.etkf || p.tvf.etkf || p.pe.tkf) inc(kind + " env time keyfollow");
    if (p.tva.etvs) inc(kind + " env time velocity");
  }
  if (usesPcm) inc(kind + " timbres with PCM"); inc(kind + " timbres");
  for (const s of [t.s12, t.s34]) inc("mix " + ["mix", "ring+mix", "ring", "stereo pair"][MIX[s]]);
}
console.log(c);
const top = Object.entries(pcm).sort((a, b) => b[1] - a[1]);
console.log("pcm waves used:", top.length, top.slice(0, 30).map(([k, n]) => `${k}:${W.WAVE_NAMES[k]}(${n})`).join(", "));
