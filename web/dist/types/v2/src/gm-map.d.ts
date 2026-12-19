/**
 * General MIDI program -> our program. The bank is in the MT-32's order, so a General MIDI song needs a map: our own
 * choice of the nearest program for each GM one (from v1's GM and MT-32 maps, with picks by ear where v1 had none).
 * Used by synth.ts (gmPrograms), the web player, and core/mtynu64-data.hpp (tools/export-cpp.ts).
 */
export declare const GM_PROGRAM: readonly number[];
