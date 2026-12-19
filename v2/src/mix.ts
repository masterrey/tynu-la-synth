// SPDX-License-Identifier: Apache-2.0
/**
 * Where a note sits in the stereo field. The MT-32's pan is a 0-14 panpot per part (patch temp) and per rhythm key
 * (rhythm setup), 14 hard left, 7 the middle; MIDI pan (CC 10, 0 left .. 127 right) sets the part's panpot. On the MT-32
 * the drums are spread wide (congas, bongos and agogos to one side, toms across): that is much of its stereo.
 * Our law: constant power, so a note keeps its loudness as it moves. It lands on the MT-32's measured steps within ~1.5 dB
 * (L−R at panpot 8, 10, 12, 13: ours 1.9, 6.4, 12.8, 19.0 dB; measured 1.8, 6.8, 14.2, 20.8).
 */
export const PAN_CENTER = 7;
/** Left and right gains for a panpot 0-14 (14 left). */
export function panGains(pan: number): [number, number] {
  const x = Math.max(0, Math.min(14, pan)) / 14, a = x * Math.PI / 2; // 0 right .. 1 left
  return [Math.SQRT2 * Math.sin(a), Math.SQRT2 * Math.cos(a)];
}
/** The panpot MIDI pan (CC 10) sets. */
export const panFromCc = (v: number) => Math.round(Math.max(0, Math.min(127, v)) * 14 / 127);
/** Where a panpot (a part's or a rhythm key's) puts a note. Measured on the MT-32 with a mono timbre and with the drums:
 *  8 places, two panpot values each (2 and 3 give the same side), and none in the middle: 6 and 7 are a little right,
 *  8 and 9 a little left (±2.5, ±8, ±15.6 dB, 0–1 and 14 hard). So every note leans to one side. */
const PLACE = [0, 1.47, 3.38, 5.74, 8.26, 10.62, 12.53, 14];
export const panPlace = (p: number) => PLACE[Math.max(0, Math.min(14, Math.round(p))) >> 1];
/** The parts' panpots at power-on, measured (parts 1–8; part 8 has no sound there, so it stays in the middle). */
export const PART_PAN_DEFAULT = [9, 7, 9, 5, 11, 1, 14, 7] as const;
