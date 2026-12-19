// SPDX-License-Identifier: Apache-2.0
/**
 * Where each of the 128 PCM wave numbers gets its sound (PLANO-MTYNU64-II §4). Our choices, by ear: which free sample
 * plays the part of the wave in a timbre. Nothing here is measured from the Roland waves.
 *
 * - `gm`: a sample from GeneralUser GS (S. Christian Collins, free for any use, credit in the pack), the GM program and
 *   key it is taken from. tools/pack/build-pcm-pack.ts cuts it into the pack, mono, with the sample's own loop.
 * - `gen`: a sound made live by pcm.ts, not stored in the pack: "air" (AirVoice: filtered noise with no loop, so no
 *   seam) or "phrase" (PhraseVoice: a rhythm loop of ours, played from the kit's waves in the pack; `phrase` is the
 *   pattern, `step` the grid in seconds at C4, and the whole loop goes faster or slower with the key, as a PCM wave does).
 * - `kit`: a sample from a GeneralUser GS drum kit (bank 128, this program) at `key`. It plays at the kit's own pitch
 *   for that key at `root` (default 60, the key the MT-32's drum timbres mostly sound at).
 * - `loopOf`: the loop part of another wave's sample, without its attack (the MT-32's Loop waves play that role).
 * - no entry: the built-in stand-in of pcm.ts (or the local ruler, when installed): the abstract waves and the rhythm
 *   phrases until their own phases.
 *
 * `len`: seconds kept of a one-shot sample (a 20 ms fade at the cut), for long cymbals.
 * `once`: play the sample once, without its loop (the attack waves).
 * `root`: the key where the sample plays at its own speed (in place of the SoundFont's root key).
 * `with`: other zones (`pick`) of the same key mixed in, as the SoundFont layers them (one-shot waves).
 * `lp`: a lowpass (Hz) baked into the sample, to take the hiss off a bright one. `trim`: dB on top of `db`, by ear (the
 * level match leaves it alone).
 * `tune`: semitones, so the sample's strongest partial sits on the note (a bell's minor-third partial clashes otherwise).
 * `oct`: the register the wave plays in, in octaves from the key (a Hammond loop sounds an octave under it).
 * `db`: the sample's level next to the LA partials; `fix`: the timbre's level compensation for this wave (voice.ts
 * timbreLevelDb). `fade`: the level over the note (dB at PCM_FADE_T), so a sample's loop sits as low under the LA
 * partials as the approved wave did (a sustained loop at full level brings out the recording's noise). All start from the approved II's level so the mix keeps its balance, and are ours to move by ear.
 */
/** A rhythm phrase: lines of hits on a grid, each a kit wave, its pitch in semitones and a pattern ("x" full, "o" soft, "." rest). */
export interface Phrase { step: number; lines: [wave: number, semis: number, pattern: string][] }
export interface PcmSource { gm?: number; kit?: number; len?: number; gen?: "air" | "phrase"; phrase?: Phrase; pick?: number; once?: boolean; key?: number; vel?: number; loopOf?: number; oct?: number; root?: number; with?: number[]; lp?: number; trim?: number; tune?: number; db?: number; fix?: number; fade?: number[]; note?: string }
/** Times (s) of `fade`: the wave level after the attack, in dB from `db`. */
export const PCM_FADE_T = [0.025, 0.075, 0.15, 0.3, 0.6, 1.2, 2] as const;

export const PCM_SOURCES: Record<number, PcmSource> = {
  20: { gm: 0, db: -7.1, fix: -4, fade: [6, -2, -6, -17, -32, -41, -53], note: "Acoustic Piano" },
  21: { gm: 16, once: true, db: 7.6, fix: 2.5, fade: [1, 2, 2, 2, 2, 2, 2], note: "Hammond Organ Attack: the key click, once" },
  22: { gm: 57, db: 8, fix: 0.6, fade: [-6, -2, 1, -2, -28, -46, -58], note: "Trombone" },
  23: { gm: 56, db: 8, fix: 2.8, fade: [-1, 1, 2, -6, -35, -44, -57], note: "Trumpet" },
  24: { gm: 121, db: 12, fix: 1.7, fade: [6, -7, 1, 0, 0, 0, 0], note: "Breath Noise Loop" },
  25: { gm: 71, db: 3.7, fix: 1.6, fade: [4, 4, 0, -11, -34, -46, -59], note: "Clarinet" },
  26: { gm: 73, db: 6.9, fix: 2.2, fade: [-5, -2, 1, -5, -31, -41, -54], note: "Flute" },
  27: { gm: 76, db: 2.3, fix: 2.7, fade: [6, 5, -2, -15, -35, -48, -60], note: "Steamer: blown bottle" },
  28: { gm: 75, db: 0.1, fix: -0.2, fade: [6, 6, -6, -34, -37, -50, -60], note: "Shakuhachi: pan flute (P2 round: the shakuhachi sample was worse)" },
  29: { gm: 65, lp: 6000, trim: -4, db: 4.5, fix: 2.1, fade: [3, 4, -3, -20, -35, -46, -58], note: "Alto Sax" },
  30: { gm: 67, db: -11.8, fix: 3.4, fade: [6, -11, -29, -26, -32, -42, -54], note: "Baritone Sax" },
  31: { gm: 12, db: -8, fix: 2.2, fade: [6, -6, -30, -26, -24, -28, -37], note: "Marimba" },
  32: { gm: 11, db: -6.5, fix: 2.2, fade: [6, 2, -11, -32, -38, -48, -57], note: "Vibraphone" },
  33: { gm: 13, db: 3.3, fix: 2.7, fade: [0, 0, -1, 0, 0, -2, -2], note: "Xylophone" },
  34: { gm: 9, lp: 3500, trim: -2, db: 10.1, fix: 2.5, fade: [-1, 0, 0, 0, 0, -2, -6], note: "Windbell: glockenspiel (P2 round: the tinkle bell loop was noise)" },
  35: { gm: 35, db: -1.1, fix: 4.1, fade: [4, 3, -6, -27, -32, -42, -53], note: "Fretless Bass" },
  36: { gm: 36, once: true, db: 4.1, fix: 2.5, fade: [6, -7, -28, -28, -28, -28, -28], note: "Slap Bass Attack" },
  37: { loopOf: 36, db: 7, fix: 2.8, note: "Slap Bass Tail: the slap's loop" },
  38: { gm: 32, db: -0.9, fix: -0.8, fade: [4, -8, -27, -19, -22, -27, -38], note: "Acoustic Bass" },
  39: { gm: 24, db: 9.6, fix: 2.7, fade: [4, 1, -1, -6, -22, -35, -47], note: "Gut Guitar: nylon" },
  40: { gm: 25, db: 5, fix: 2.8, fade: [4, 1, -2, -9, -29, -42, -51], note: "Steel Guitar" },
  41: { gm: 45, db: 9.4, fix: 2.8, fade: [0, -1, 1, 0, -12, -12, -12], note: "Pizzicato Strings" },
  42: { gm: 46, db: 2.3, fix: 5.8, fade: [4, 1, -1, -3, -7, -20, -56], note: "Harp" },
  43: { gm: 6, db: 11.1, fix: 2.6, fade: [-2, -1, 1, 0, 0, 0, 0], note: "Harpsichord" },
  44: { gm: 43, db: -7.4, fix: -2.2, fade: [6, -7, -25, -29, -40, -48, -60], note: "Contrabass" },
  45: { gm: 40, db: -1, fix: -0.7, fade: [5, 4, 3, -11, -35, -45, -60], note: "Violin" },
  46: { gm: 47, db: -4.8, fix: -0.2, fade: [6, 1, -7, -24, -37, -49, -57], note: "Timpani" },
  47: { gm: 55, pick: 1, with: [0], root: 60, lp: 5000, db: 7.8, fix: 0.9, fade: [-5, -4, 2, 0, -12, -1, -1], note: "Orchestra Hit" },
  48: { gm: 75, db: 7.9, fix: 3, fade: [6, 6, 0, -35, -40, -48, -60], note: "Indian Flute: pan flute" },
  49: { gm: 16, oct: -1, db: 4.4, fix: 3, note: "Hammond Organ Loop" },
  50: { gm: 14, oct: 1, tune: -3.6, lp: 2500, db: 14.6, fix: 2.6, fade: [1, 0, -1, 0, -2, 0, 0], note: "Bell: tubular bell" },
  51: { gm: 124, db: 4.5, fix: 0.7, note: "Telephone Bell" },
  52: { gm: 108, db: 10, fix: 2.7, fade: [-5, -1, 1, 0, -1, 0, 0], note: "Ethnic: kalimba" },
  53: { gen: "air", trim: -4, db: -11.5, fix: 0.2, fade: [-5, -1, 1, 0, -1, -1, -1], note: "Stainless Steel: a high metallic air layer under strings, organs and flutes (made live, no loop)" },
  // P3: the drum kit. Waves 0-11 are 54-65 (drumAlias), so the melodic drum timbres follow.
  54: { kit: 0, key: 36, db: 4.9, fix: 1.6, fade: [0, -2, -6, -6, -6, -6, -6], note: "Kick" },
  55: { kit: 0, key: 38, db: 5.3, fix: -0.5, fade: [-3, 6, 2, -1, 0, 0, 0], note: "Snare" },
  56: { kit: 0, key: 40, db: 4.4, fix: 3.4, fade: [0, 0, -6, -11, 0, 0, 0], note: "Electric snare" },
  57: { kit: 0, key: 50, db: 6.8, fix: 3, fade: [0, -1, -1, 0, -1, -17, -31], note: "Tom: the high tom; the low and mid toms play it lower, as on the MT-32" },
  58: { kit: 0, key: 42, db: 12, fix: 6.3, fade: [-2, 1, 6, 0, 0, 0, 0], note: "Closed hi-hat" },
  59: { kit: 0, key: 46, db: 13.4, fix: 15.4, fade: [-2, -3, 0, 0, 0, 0, 0], note: "Open hi-hat (the open hi-hat timbres layer it over 58)" },
  60: { kit: 0, key: 49, len: 0.8, db: 7.7, fix: 7.2, fade: [5, 1, -3, -30, -30, -30, -30], note: "Crash" },
  61: { kit: 0, key: 57, len: 2.5, db: 9.2, fix: 7.2, fade: [-1, -2, 0, 0, 0, 0, 0], note: "Crash loop: a second crash under the first" },
  62: { kit: 0, key: 51, len: 1.6, db: 8.2, fix: 3.4, fade: [-1, 0, 0, -2, -9, -37, -37], note: "Ride" },
  63: { kit: 0, key: 37, db: -1.5, fix: -4.9, fade: [1, -20, -2, -2, -2, -2, -2], note: "Rim shot" },
  64: { kit: 0, key: 39, db: 7, fix: -3.2, fade: [1, -6, -20, -6, -6, -6, -6], note: "Hand clap" },
  65: { kit: 0, key: 62, db: -2.7, fix: -4.3, fade: [2, 6, 6, 6, 6, 6, 6], note: "Muted high conga" },
  66: { kit: 0, key: 63, db: 2.8, fix: 2.4, fade: [1, -2, -2, 0, 0, 0, 0], note: "Open high conga (the low conga plays it lower)" },
  67: { kit: 0, key: 61, db: -10.6, fix: -5.9, fade: [6, -2, 6, 6, 6, 6, 6], note: "Bongo (the high bongo plays it higher)" },
  68: { kit: 0, key: 56, db: 3.2, fix: 1.2, fade: [5, -3, -14, -14, -14, -14, -14], note: "Cowbell" },
  69: { kit: 0, key: 54, db: -3, fix: 1.1, fade: [6, -8, -33, -39, -43, -46, -60], note: "Tambourine" },
  70: { kit: 0, key: 67, root: 68.57, db: 3.1, fix: 3.4, fade: [4, -3, -4, -4, -4, -4, -4], note: "Agogo: the high one at its key, the low one lower" },
  71: { kit: 0, key: 75, root: 59.5, db: 1.6, fix: 1.3, fade: [5, 6, 6, 6, 6, 6, 6], note: "Claves" },
  72: { kit: 0, key: 65, db: 7.7, fix: 0.1, fade: [0, 1, 4, 0, 0, 0, 0], note: "Timbale (the low one plays it lower)" },
  73: { kit: 0, key: 69, root: 58.15, db: 5.8, fix: 4.9, fade: [1, -3, -3, -3, -3, -3, -3], note: "Cabasa (the maracas play it higher)" },
  82: { kit: 0, key: 58, root: 67.25, db: 8.7, fix: 4.65, fade: [-5, 0, 1, 0, 0, 0, 0], note: "Quijada: vibraslap" },
  83: { kit: 0, key: 58, once: true, root: 63.81, db: 16.3, fix: 0.3, fade: [-5, -1, 1, 0, 0, 0, 0], note: "Quijada, the lower layer: vibraslap" },
  105: { loopOf: 31, db: -8.1, fix: -0.8, fade: [6, 1, -2, -8, -20, -4, -3], note: "Loop32: marimba loop" },
  106: { loopOf: 32, db: 0.9, fix: 2.8, fade: [0, 0, 0, -1, -2, -5, -10], note: "Loop33: vibraphone loop" },
  // P3: the rhythm phrases (the MT-32's are recordings). Ours, by ear: grooves on the kit, one bar of 16ths (2.05 s at C4;
  // 125 a bar of five beats, 2.56 s), the same length as the waves they stand for.
  120: { gen: "phrase", phrase: { step: 0.128125, lines: [[66, 0, "..o.x..o..o.x..o"], [66, -5, "x.....x.x.....x."], [73, 0, "o.o.o.o.o.o.o.o."], [70, 0, "........x......."]] }, db: 2.6, fix: 1.7, note: "Phrase: conga groove" },
  121: { gen: "phrase", phrase: { step: 0.128125, lines: [[67, 0, "x..o..x....o..x."], [72, 0, "....x.......x..."], [69, 0, "........x..x...."]] }, db: 2.3, fix: -0.2, note: "Phrase: bongo and timbale" },
  122: { gen: "phrase", phrase: { step: 0.128125, lines: [[72, 0, "x..x..x.x..x..x."], [63, 0, "....x.......x..."]] }, db: -3.1, fix: 1.7, note: "Phrase: timbale and rim" },
  123: { gen: "phrase", phrase: { step: 0.128125, lines: [[65, 0, "x.o.x.o.x.o.x.o."], [71, 0, "x..x..x...x.x..."], [68, 0, "..x.......x....."]] }, db: 3.5, fix: 1.1, note: "Phrase: muted conga, clave and bell" },
  124: { gen: "phrase", phrase: { step: 0.128125, lines: [[67, 0, "x.xx.x.xx.x.x.xx"], [67, -7, "...x......x....."]] }, db: 15.8, fix: 1.7, note: "Phrase: bongos" },
  125: { gen: "phrase", phrase: { step: 0.128, lines: [[70, 0, "x.o.x.o.o.x.o.x.o.o."], [70, -5, "..x.....x....x......"], [66, 0, "....x....x....x....x"], [73, 0, "oooooooooooooooooooo"]] }, db: 2.3, fix: 0.6, note: "Phrase: agogo in five" },
  126: { gen: "phrase", phrase: { step: 0.128125, lines: [[58, 0, "x.x.x.x.x.x.x.x."], [54, 0, "x.......x.x....."], [55, 0, "....x.......x..."]] }, db: 0.7, fix: 1.7, note: "Phrase: kit beat" },
  127: { gen: "phrase", phrase: { step: 0.128125, lines: [[64, 0, "....x.......x..."], [69, 0, "x.x.x.x.x.x.x.x."]] }, db: 5.6, fix: 1.7, note: "Phrase: clap and tambourine" },
};
