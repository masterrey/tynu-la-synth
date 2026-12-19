// SPDX-License-Identifier: Apache-2.0
/**
 * What a host needs to play MTynu64 II notes: the bank (src/bank-data.ts) as timbres, the kit by key, and one note
 * rendered whole, held and then released until it falls silent. Hosts render notes ahead and keep them (a song repeats
 * the same few), so the synth costs nothing while the game plays. The PCM waves come from the pack (pcm-pack.ts:
 * installPcmSamples(readPack(bytes).samples)) before the first note.
 */
import { parseTimbre, type Timbre } from "./timbre.ts";
import { NoteVoice } from "./voice.ts";
import { BANK_BYTES, KIT_BYTES, KIT_SETUP } from "./bank-data.ts";
import { BANK_NAMES } from "./bank-names.ts";

export { BANK_NAMES };
/** The engine's own rate: notes render at 32 kHz, as on the MT-32. */
export const NOTE_RATE = 32000;
/** Rhythm level 0-100 to gain (measured on the format: level 100 is 0 dB, 50 about -14 dB). */
const RHYTHM_LEVEL: [number, number][] = [[100, 0], [90, -2.3], [80, -4.5], [70, -7.5], [60, -10.5], [50, -14.3], [40, -18.8], [20, -32.7]];
export function rhythmGain(level: number) {
  if (level <= 0) return 0;
  for (let i = 1; i < RHYTHM_LEVEL.length; i++) if (level >= RHYTHM_LEVEL[i]![0]) { const [x0, y0] = RHYTHM_LEVEL[i - 1]!, [x1, y1] = RHYTHM_LEVEL[i]!; return 10 ** ((y1 + (y0 - y1) * (level - x1) / (x0 - x1)) / 20); }
  return 10 ** (RHYTHM_LEVEL[RHYTHM_LEVEL.length - 1]![1] / 20) * level / 20;
}

const decode = (s: string) => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
let programs: Timbre[] | undefined, kit: Timbre[] | undefined;
const split = (bytes: Uint8Array) => Array.from({ length: bytes.length / 246 }, (_, i) => parseTimbre(bytes.subarray(i * 246, i * 246 + 246)));
/** Program 0-127 of the bank. */
export function program(n: number): Timbre { programs ??= split(decode(BANK_BYTES)); return programs[Math.max(0, Math.min(127, Math.round(n)))]!; }
/** The kit piece on a key (24-108), with its level as a gain and its place (panpot 0-14, 14 left); null where the kit is silent. */
export function drum(key: number): { timbre: Timbre; gain: number; pan: number; reverb: boolean } | null {
  const s = KIT_SETUP[Math.round(key) - 24]; if (!s) return null;
  kit ??= split(decode(KIT_BYTES)); const t = kit[s[0]]; return t ? { timbre: t, gain: rhythmGain(s[1]), pan: s[2], reverb: s[3] === 1 } : null;
}

/**
 * One note, stereo: the key held for `hold` seconds at velocity 1-127, then released, rendered until it is silent (or
 * `maxTail` seconds after the release, for sounds that ring on). Pan is the panpot 0-14 (7 is the middle).
 */
export function renderNote(t: Timbre, key: number, velocity: number, hold: number, pan = 7, maxTail = 6, rate = NOTE_RATE): [Float32Array, Float32Array] {
  const voice = new NoteVoice(t, key, Math.max(1, Math.min(127, Math.round(velocity))), rate); voice.pan = pan;
  const on = Math.max(1, Math.round(hold * rate)), max = on + Math.round(maxTail * rate), block = 512;
  let L = new Float32Array(Math.min(max, on + rate)), R = new Float32Array(L.length), n = 0;
  const grow = (to: number) => { if (to <= L.length) return; const size = Math.min(max, Math.max(to, L.length * 2)), l = new Float32Array(size), r = new Float32Array(size); l.set(L); r.set(R); L = l; R = r; };
  while (n < on) { const len = Math.min(block, on - n); grow(n + len); voice.render(L, n, len, R); n += len; }
  voice.release();
  while (n < max && !voice.done) { const len = Math.min(block, max - n); grow(n + len); voice.render(L, n, len, R); n += len; }
  return [L.subarray(0, n), R.subarray(0, n)];
}
