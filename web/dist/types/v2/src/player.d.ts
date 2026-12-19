/**
 * What a host needs to play MTynu64 II notes: the bank (src/bank-data.ts) as timbres, the kit by key, and one note
 * rendered whole, held and then released until it falls silent. Hosts render notes ahead and keep them (a song repeats
 * the same few), so the synth costs nothing while the game plays. The PCM waves come from the pack (pcm-pack.ts:
 * installPcmSamples(readPack(bytes).samples)) before the first note.
 */
import { type Timbre } from "./timbre.ts";
import { BANK_NAMES } from "./bank-names.ts";
export { BANK_NAMES };
/** The engine's own rate: notes render at 32 kHz, as on the MT-32. */
export declare const NOTE_RATE = 32000;
export declare function rhythmGain(level: number): number;
/** Program 0-127 of the bank. */
export declare function program(n: number): Timbre;
/** The kit piece on a key (24-108), with its level as a gain and its place (panpot 0-14, 14 left); null where the kit is silent. */
export declare function drum(key: number): {
    timbre: Timbre;
    gain: number;
    pan: number;
    reverb: boolean;
} | null;
/**
 * One note, stereo: the key held for `hold` seconds at velocity 1-127, then released, rendered until it is silent (or
 * `maxTail` seconds after the release, for sounds that ring on). Pan is the panpot 0-14 (7 is the middle).
 */
export declare function renderNote(t: Timbre, key: number, velocity: number, hold: number, pan?: number, maxTail?: number, rate?: number): [Float32Array, Float32Array];
