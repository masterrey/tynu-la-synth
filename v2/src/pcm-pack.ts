// SPDX-License-Identifier: Apache-2.0
/**
 * The PCM sample pack (PLANO-MTYNU64-II §4): one short mono sample per wave number, built by tools/pack/build-pcm-pack.ts.
 *
 * Layout: "MT64PCM1", a little-endian u32 with the header's byte length, the header as UTF-8 JSON, then the sample data.
 * Each wave's data is IMA-ADPCM (4 bits a sample, one block per wave: its first sample and step index are in the header),
 * "dp8" (8-bit prediction residuals, see dp8Encode) or 16-bit PCM ("s16"), at the offset the header gives. Two waves
 * with the same data share it.
 */
import { installPcmSamples, type PcmSample } from "./pcm.ts";

export interface PackWave { codec: "ima" | "dp8" | "s16"; offset: number; bytes: number; length: number; rate: number; loopStart: number; loopEnd: number; rootHz: number; first?: number; index?: number; order?: number }
export interface PackHeader { version: 1; credit: string; waves: Record<number, PackWave> }

const MAGIC = "MT64PCM1";
const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const INDEX = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp16 = (v: number) => Math.max(-32768, Math.min(32767, v));

function imaStep(code: number, pred: number, index: number): [number, number] {
  const step = STEPS[index]; let diff = step! >> 3;
  if (code & 4) diff += step!; if (code & 2) diff += step! >> 1; if (code & 1) diff += step! >> 2;
  pred = clamp16(code & 8 ? pred - diff : pred + diff);
  return [pred, Math.max(0, Math.min(88, index + INDEX[code & 7]!))];
}

/** IMA-ADPCM of 16-bit samples: the first sample is stored whole, the rest as 4-bit codes, two to a byte (low nibble first). */
export function imaEncode(pcm: Int16Array): { data: Uint8Array; first: number; index: number } {
  const n = pcm.length, data = new Uint8Array(Math.ceil(Math.max(0, n - 1) / 2)), first = pcm[0] ?? 0;
  // the starting step index: the one whose step suits the first difference
  let index = 0; const d0 = Math.abs((pcm[1] ?? first) - first); while (index < 88 && STEPS[index]! < d0) index++;
  let pred = first, idx = index;
  for (let i = 1; i < n; i++) {
    const step = STEPS[idx]; let diff = pcm[i]! - pred, code = 0; if (diff < 0) { code = 8; diff = -diff; }
    if (diff >= step!) { code |= 4; diff -= step!; } if (diff >= step! >> 1) { code |= 2; diff -= step! >> 1; } if (diff >= step! >> 2) code |= 1;
    [pred, idx] = imaStep(code, pred, idx);
    data[(i - 1) >> 1]! |= (i - 1) & 1 ? code << 4 : code;
  }
  return { data, first, index };
}

export function imaDecode(data: Uint8Array, length: number, first: number, index: number): Float32Array {
  const out = new Float32Array(length); if (!length) return out; out[0] = first / 32768; let pred = first, idx = index;
  for (let i = 1; i < length; i++) { const b = data[(i - 1) >> 1], code = (i - 1) & 1 ? b! >> 4 : b! & 15; [pred, idx] = imaStep(code, pred, idx); out[i] = pred / 32768; }
  return out;
}

const DP8_BLOCK = 32;
const dp8Predict = (order: number, a: number, b: number) => order === 2 ? 2 * a - b : a;
/** "dp8": each sample is predicted from the decoded ones before it (order 1: the last one; order 2: the line through
 *  the last two), and the difference is stored as an int8 in blocks of 32 that share a scale byte (step 2^-(s+7)).
 *  About 8 bits a sample and 45 dB or more where IMA-ADPCM falls under 40 (P2 pack size). */
export function dp8Encode(x: ArrayLike<number>, order: 1 | 2): { data: Uint8Array; decoded: Float64Array } {
  const n = x.length, data = new Uint8Array(n + Math.ceil(n / DP8_BLOCK)), dec = new Float64Array(n); let at = 0, a = 0, b = 0;
  for (let i0 = 0; i0 < n; i0 += DP8_BLOCK) { const i1 = Math.min(n, i0 + DP8_BLOCK);
    let s = -8; // the finest step whose residuals all fit; the coarsest one clamps
    for (let t = 15; t >= -8; t--) { const q = 2 ** -(t + 7); let pa = a, pb = b, ok = true;
      for (let i = i0; i < i1 && ok; i++) { const pr = dp8Predict(order, pa, pb), r = Math.round((x[i]! - pr) / q); if (r > 127 || r < -128) ok = false; else { pb = pa; pa = pr + r * q; } }
      if (ok) { s = t; break; } }
    const q = 2 ** -(s + 7); data[at++] = s & 255;
    for (let i = i0; i < i1; i++) { const pr = dp8Predict(order, a, b), r = Math.max(-128, Math.min(127, Math.round((x[i]! - pr) / q))); data[at++] = r & 255; b = a; a = pr + r * q; dec[i] = a; } }
  return { data, decoded: dec };
}
export function dp8Decode(data: Uint8Array, length: number, order: number): Float32Array {
  const out = new Float32Array(length); let at = 0, a = 0, b = 0;
  for (let i0 = 0; i0 < length; i0 += DP8_BLOCK) { const q = 2 ** -((data[at++]! << 24 >> 24) + 7);
    for (let i = i0; i < Math.min(length, i0 + DP8_BLOCK); i++) { const r = data[at++]! << 24 >> 24, v = dp8Predict(order, a, b) + r * q; b = a; a = v; out[i] = v; } }
  return out;
}

export function writePack(header: PackHeader, blobs: Uint8Array[]): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(header)), size = 12 + json.length + blobs.reduce((a, b) => a + b.length, 0), out = new Uint8Array(size);
  out.set(new TextEncoder().encode(MAGIC), 0); new DataView(out.buffer).setUint32(8, json.length, true); out.set(json, 12);
  let at = 12 + json.length; for (const b of blobs) { out.set(b, at); at += b.length; }
  return out;
}

export function readPack(bytes: Uint8Array): { header: PackHeader; samples: Record<number, PcmSample> } {
  if (new TextDecoder().decode(bytes.subarray(0, 8)) !== MAGIC) throw new Error("not an MTynu64 PCM pack");
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true), header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + len))) as PackHeader;
  const base = 12 + len, samples: Record<number, PcmSample> = {};
  for (const [k, w] of Object.entries(header.waves)) {
    const raw = bytes.subarray(base + w.offset, base + w.offset + w.bytes);
    let data: Float32Array;
    if (w.codec === "ima") data = imaDecode(raw, w.length, w.first ?? 0, w.index ?? 0);
    else if (w.codec === "dp8") data = dp8Decode(raw, w.length, w.order ?? 1);
    else { const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength); data = new Float32Array(w.length); for (let i = 0; i < w.length; i++) data[i] = dv.getInt16(2 * i, true) / 32768; }
    samples[Number(k)] = { data, rate: w.rate, loopStart: w.loopStart, loopEnd: w.loopEnd, rootHz: w.rootHz };
  }
  return { header, samples };
}

/** Reads a pack and makes its waves the ones PcmVoice plays. Returns the header (its credit line goes in the credits). */
export function installPcmPack(bytes: Uint8Array): PackHeader { const { header, samples } = readPack(bytes); installPcmSamples(samples); return header; }
