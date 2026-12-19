/**
 * Where a note sits in the stereo field. The MT-32's pan is a 0-14 panpot per part (patch temp) and per rhythm key
 * (rhythm setup), 14 hard left, 7 the middle; MIDI pan (CC 10, 0 left .. 127 right) sets the part's panpot. On the MT-32
 * the drums are spread wide (congas, bongos and agogos to one side, toms across): that is much of its stereo.
 * Our law: constant power, so a note keeps its loudness as it moves. It lands on the MT-32's measured steps within ~1.5 dB
 * (L−R at panpot 8, 10, 12, 13: ours 1.9, 6.4, 12.8, 19.0 dB; measured 1.8, 6.8, 14.2, 20.8).
 */
export declare const PAN_CENTER = 7;
/** Left and right gains for a panpot 0-14 (14 left). */
export declare function panGains(pan: number): [number, number];
/** The panpot MIDI pan (CC 10) sets. */
export declare const panFromCc: (v: number) => number;
export declare const panPlace: (p: number) => number;
/** The parts' panpots at power-on, measured (parts 1–8; part 8 has no sound there, so it stays in the middle). */
export declare const PART_PAN_DEFAULT: readonly [9, 7, 9, 5, 11, 1, 14, 7];
