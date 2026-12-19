// SPDX-License-Identifier: Apache-2.0
/**
 * General MIDI program -> our program. The bank is in the MT-32's order, so a General MIDI song needs a map: our own
 * choice of the nearest program for each GM one (from v1's GM and MT-32 maps, with picks by ear where v1 had none).
 * Used by synth.ts (gmPrograms), the web player, and core/mtynu64-data.hpp (tools/export-cpp.ts).
 */
export const GM_PROGRAM: readonly number[] = [
  0, 0, 0, 7, 3, 3, 16, 19, 22, 22, 22, 97, 104, 103, 102, 105,
  8, 8, 8, 12, 15, 15, 87, 15, 59, 60, 60, 60, 60, 62, 62, 41,
  64, 64, 28, 70, 68, 68, 28, 28, 52, 52, 54, 54, 48, 51, 57, 112,
  48, 49, 48, 49, 34, 39, 39, 122, 88, 90, 94, 88, 92, 95, 24, 24,
  78, 78, 78, 78, 84, 42, 86, 82, 72, 72, 72, 33, 33, 107, 45, 72,
  47, 44, 45, 45, 62, 39, 44, 44, 32, 36, 36, 34, 35, 35, 39, 37,
  41, 36, 35, 32, 22, 36, 35, 40, 63, 60, 105, 105, 104, 14, 52, 42,
  22, 118, 99, 118, 117, 113, 113, 119, 60, 111, 37, 124, 123, 116, 119, 117,
];
