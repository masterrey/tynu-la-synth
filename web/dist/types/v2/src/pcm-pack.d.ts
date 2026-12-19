/**
 * The PCM sample pack (PLANO-MTYNU64-II §4): one short mono sample per wave number, built by tools/pack/build-pcm-pack.ts.
 *
 * Layout: "MT64PCM1", a little-endian u32 with the header's byte length, the header as UTF-8 JSON, then the sample data.
 * Each wave's data is IMA-ADPCM (4 bits a sample, one block per wave: its first sample and step index are in the header),
 * "dp8" (8-bit prediction residuals, see dp8Encode) or 16-bit PCM ("s16"), at the offset the header gives. Two waves
 * with the same data share it.
 */
import { type PcmSample } from "./pcm.ts";
export interface PackWave {
    codec: "ima" | "dp8" | "s16";
    offset: number;
    bytes: number;
    length: number;
    rate: number;
    loopStart: number;
    loopEnd: number;
    rootHz: number;
    first?: number;
    index?: number;
    order?: number;
}
export interface PackHeader {
    version: 1;
    credit: string;
    waves: Record<number, PackWave>;
}
/** IMA-ADPCM of 16-bit samples: the first sample is stored whole, the rest as 4-bit codes, two to a byte (low nibble first). */
export declare function imaEncode(pcm: Int16Array): {
    data: Uint8Array;
    first: number;
    index: number;
};
export declare function imaDecode(data: Uint8Array, length: number, first: number, index: number): Float32Array;
/** "dp8": each sample is predicted from the decoded ones before it (order 1: the last one; order 2: the line through
 *  the last two), and the difference is stored as an int8 in blocks of 32 that share a scale byte (step 2^-(s+7)).
 *  About 8 bits a sample and 45 dB or more where IMA-ADPCM falls under 40 (P2 pack size). */
export declare function dp8Encode(x: ArrayLike<number>, order: 1 | 2): {
    data: Uint8Array;
    decoded: Float64Array;
};
export declare function dp8Decode(data: Uint8Array, length: number, order: number): Float32Array;
export declare function writePack(header: PackHeader, blobs: Uint8Array[]): Uint8Array;
export declare function readPack(bytes: Uint8Array): {
    header: PackHeader;
    samples: Record<number, PcmSample>;
};
/** Reads a pack and makes its waves the ones PcmVoice plays. Returns the header (its credit line goes in the credits). */
export declare function installPcmPack(bytes: Uint8Array): PackHeader;
