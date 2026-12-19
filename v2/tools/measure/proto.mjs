// Black-box harness: loads the local prototype (Munt port) and renders notes. Local measurement only.
import { pathToFileURL } from "node:url";
const base = "C:/Users/maste/OneDrive - Fundação São Paulo/Documentos/mt32-synth/js/";
const { MT32Synth } = await import(pathToFileURL(base + "engine.js").href);
export function synth(rate = 32000) { const s = new MT32Synth(rate); if (s.open) s.open(); return s; }
export function render(s, seconds) { const n = Math.round(seconds * s.sampleRate || seconds * 32000), out = new Float32Array(n * 2); s.render(out, n); return out; }
