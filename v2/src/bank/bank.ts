// SPDX-License-Identifier: Apache-2.0
/**
 * MTynu64 II's own bank: 128 timbres, one per program in the role the MT-32 gives that program (piano at 0, strings at
 * 48, and so on, so a song written for it finds the right kind of sound), and a drum kit on the General MIDI keys.
 * Designed here (design.ts), first drafts from the v1 sounds and the pack's waves; tuned by ear on the live page
 * (PLANO-MTYNU64-II §P4). Then fitted by spectrum (tools/bank/fit-bank.ts, fit.ts): levels, filters and envelopes moved
 * so each sounds as close as it gets to the approved II in that role, as loud.
 */
import { S, timbre, doubled, type Env, type PartialSpec } from "./design.ts";
import { FIT_PROGRAMS, FIT_KIT } from "./fit.ts";
import { applyFit } from "./fit-apply.ts";
import type { Timbre } from "../timbre.ts";

const env = (pts: [number, number][], rel: number): Env => ({ pts, rel });
// Envelope shapes.
const HELD = env([[0.004, 100]], 0.06);
const PIANO = env([[0.002, 100], [0.5, 86], [3, 66], [9, 0]], 0.35);
const EPIANO = env([[0.002, 100], [0.6, 80], [3.5, 60], [9, 0]], 0.45);
const PLUCK = env([[0.002, 100], [0.25, 72], [1.6, 40], [4, 0]], 0.2);
const MALLET = env([[0.001, 100], [0.12, 72], [0.9, 35], [2.4, 0]], 0.45);
const BELL = env([[0.001, 100], [0.8, 74], [4, 45], [10, 0]], 1.6);
const PAD = env([[0.55, 100], [1.6, 90]], 1.3);
const BOW = env([[0.14, 100], [0.6, 92]], 0.4);
const WIND = env([[0.05, 100], [0.4, 90]], 0.16);
const BRASS = env([[0.03, 100], [0.3, 88]], 0.2);
const BASS = env([[0.002, 100], [0.4, 82], [2.5, 55], [6, 0]], 0.12);
const HIT = env([[0.001, 100], [0.25, 40], [0.9, 0]], 0.15);
const fenv = (depth: number, pts: [number, number][], rel = 0.3, velo = 30) => ({ depth, pts, rel, velo });
const VIB = { rate: 62, depth: 18 }, VIB_SOFT = { rate: 60, depth: 10 };

type Pair = [number, PartialSpec | null, PartialSpec | null];
const none: Pair = [S.synth, null, null];
const t = (name: string, a: Pair, b: Pair = none, noSus = false) => timbre(name, a, b, noSus);

// Building blocks.
const pcm = (wave: number, amp: Env, x: Partial<PartialSpec> = {}): PartialSpec => ({ wave, amp, ...x });
const saw = (cutoff: number, amp: Env, x: Partial<PartialSpec> = {}): PartialSpec => ({ wave: "saw", cutoff, amp, ...x });
const sq = (cutoff: number, amp: Env, x: Partial<PartialSpec> = {}): PartialSpec => ({ wave: "square", cutoff, amp, ...x });

const piano = (name: string, bright: number, detune = 0) => t(name, [S.pcmSynth, pcm(20, PIANO, { velo: 80 }), saw(62 + bright, PIANO, { level: 70 + bright, cents: detune, fenv: fenv(40, [[0.002, 100], [0.4, 50], [2, 20], [4, 0]]) })]);
const epiano = (name: string, bell: number, x: Partial<PartialSpec> = {}) => t(name, [S.synth, sq(62, EPIANO, { velo: 85, ...x }), sq(70, MALLET, { semis: 12 + bell, level: 72, velo: 90 })], [S.synthRing, sq(58, EPIANO, { level: 60 }), bell ? sq(80, MALLET, { semis: 24, level: 80 }) : null]);
const organ = (name: string, drawbars: [number, number, number], click = true) => t(name, [click ? S.pcmSynth : S.synth, click ? pcm(21, env([[0.001, 100], [0.05, 0]], 0.02), { level: 80 }) : null, sq(56, HELD, { level: drawbars[0] })], [S.synth, sq(56, HELD, { semis: 12, level: drawbars[1] }), sq(60, HELD, { semis: 19, level: drawbars[2] })]);
const pipe = (name: string, x: [number, number]) => t(name, [S.pcmSynth, pcm(49, env([[0.06, 100]], 0.35)), saw(60, env([[0.08, 100]], 0.35), { semis: 12, level: x[0] })], [S.synth, sq(54, env([[0.1, 100]], 0.4), { semis: -12, level: x[1] }), null]);
const harpsi = (name: string, oct: number) => t(name, [S.pcmSynth, pcm(43, PLUCK, { velo: 60 }), oct ? saw(80, PLUCK, { semis: 12 * oct, level: 66, velo: 60 }) : null]);
const clav = (name: string, pw: number, cut: number) => t(name, [S.synth, sq(cut, env([[0.001, 100], [0.3, 60], [1.4, 0]], 0.06), { pw, res: 12, fenv: fenv(50, [[0.001, 100], [0.2, 30], [0.8, 0]]) }), null]);
const celesta = (name: string, oct: number) => t(name, [S.pcmSynth, pcm(34, BELL, { semis: oct * 12 }), sq(55, MALLET, { semis: 12 * oct, level: 60 })]);
const synbrass = (name: string, cut: number, res: number, det: number) => t(name, [S.synthStereo, saw(cut, BRASS, { cents: -det, res, fenv: fenv(55, [[0.06, 100], [0.4, 70], [1, 62]], 0.25), vib: VIB_SOFT }), saw(cut, BRASS, { cents: det, res, fenv: fenv(55, [[0.07, 100], [0.4, 68], [1, 60]], 0.25), vib: VIB_SOFT })]);
const synbass = (name: string, wave: "saw" | "square", cut: number, res: number, pw = 0) => t(name, [S.synth, { wave, cutoff: cut, res, pw, amp: BASS, velo: 75, fenv: fenv(60, [[0.001, 100], [0.25, 30], [1, 10]], 0.1, 50) }, { wave, cutoff: cut - 10, semis: -12, level: 70, amp: BASS }]);
const isPcm = (p: PartialSpec | null) => typeof p?.wave === "number";
/** The structure for a pair, from what its partials are: two of a kind spread in stereo, a PCM and a synth summed. */
const st = (a: PartialSpec | null, b: PartialSpec | null) => isPcm(a) ? (isPcm(b) ? S.pcmStereo : S.pcmSynth) : isPcm(b) ? S.synthPcm : S.synthStereo;
const pad = (name: string, a: PartialSpec, b: PartialSpec | null = null, c: PartialSpec | null = null, d: PartialSpec | null = null) => t(name, [st(a, b), a, b], [st(c, d), c, d]);
/** A PCM attack held at full level (the wave's own fade shapes it, as on an LA synth) over a synth body that sustains. */
const ATK = env([[0.001, 100]], 0.1);
const lay = (name: string, wave: number, body: PartialSpec, x: Partial<PartialSpec> = {}) => t(name, [S.pcmSynth, pcm(wave, ATK, { semis: body.semis, cents: body.cents, ...x }), body]);
const bow = (cut: number, amp: Env = BOW, x: Partial<PartialSpec> = {}) => saw(cut, amp, { vib: VIB_SOFT, res: 4, fenv: fenv(24, [[amp.pts[0][0], 100], [0.6, 70]], 0.4), ...x });
const blow = (wave: "saw" | "square", cut: number, x: Partial<PartialSpec> = {}): PartialSpec => ({ wave, cutoff: cut, amp: WIND, vib: VIB, fenv: fenv(20, [[0.05, 100], [0.4, 70]], 0.15), ...x });
const blare = (cut: number, x: Partial<PartialSpec> = {}) => saw(cut, BRASS, { res: 6, vib: VIB_SOFT, fenv: fenv(50, [[0.05, 100], [0.4, 72], [1, 64]], 0.2, 40), ...x });
const ring = (wave: "saw" | "square", cut: number, amp: Env, x: Partial<PartialSpec> = {}): PartialSpec => ({ wave, cutoff: cut, amp, fenv: fenv(40, [[0.002, 100], [0.5, 40], [2, 10]], 0.2), ...x });
const strings = (name: string, attack: number, layer: number) => t(name, [S.pcmSynth, pcm(45, ATK, { level: 80 }), bow(70, env([[attack, 100], [0.6, 94]], 0.5), { cents: -7 })], [S.synthStereo, bow(66, env([[attack * 1.3, 100]], 0.6), { level: layer, cents: 8 }), bow(66, env([[attack * 1.3, 100]], 0.6), { level: layer, cents: -12, semis: -12 })]);
const solo = (name: string, wave: number, body: PartialSpec, x: Partial<PartialSpec> = {}) => lay(name, wave, body, x);
const pluckpcm = (name: string, wave: number, amp: Env, x: Partial<PartialSpec> = {}) => t(name, [S.pcmPcm, pcm(wave, amp, x), null]);
const mallet = (name: string, wave: number, amp: Env, x: Partial<PartialSpec> = {}) => t(name, [S.pcmSynth, pcm(wave, amp, x), sq(50, amp, { semis: x.semis, level: 76, velo: 80 })]);
const lead = (name: string, a: PartialSpec, b: PartialSpec | null = null) => t(name, [S.synth, a, b]);
const fx = (name: string, a: Pair, b: Pair = none, noSus = false) => t(name, a, b, noSus);
/** A drum: the kit wave twice (3 cents apart, about 6 dB over one), at its pitch whatever the key, dying in `len` s. */
const drumhit = (name: string, wave: number, semis: number, len = 0.6) => { const hit = (cents: number) => pcm(wave, env([[0.001, 100], [len, 0]], len / 2), { semis, cents, kf: 3, velo: 70 });
  return t(name, [S.pcmPcm, hit(0), hit(3)], none, true); };

/** The 128 programs as designed, before the level match. */
export const DESIGN: Timbre[] = [
  // 0–7 pianos
  piano("Grand", 0), piano("Bright", 10), piano("Wide Grand", 4, 8),
  epiano("Tine EP", 0), epiano("Bell EP", 7), epiano("Soft EP", 0, { cutoff: 56 }), epiano("Glass EP", 12),
  t("Saloon", [S.pcmSynth, pcm(20, PIANO, { cents: -14 }), saw(66, PIANO, { cents: 14, fenv: fenv(40, [[0.002, 100], [0.4, 50], [2, 20], [4, 0]]) })], [S.synth, saw(64, PIANO, { cents: -10, level: 80 }), null]),
  // 8–15 organs, accordion
  organ("Combo Org", [100, 80, 60]), organ("Jazz Org", [100, 70, 0]), organ("Full Org", [100, 100, 90]), organ("Soft Org", [90, 50, 0], false),
  pipe("Chapel", [70, 60]), pipe("Cathedral", [85, 80]), pipe("Reed Pipe", [95, 40]),
  t("Musette", [S.synthStereo, saw(68, WIND, { cents: -12, vib: VIB_SOFT }), saw(68, WIND, { cents: 12, vib: VIB_SOFT })], [S.synth, sq(60, WIND, { semis: 12, level: 60 }), null]),
  // 16–23 harpsichords, clavinets, celestas
  harpsi("Harpsichord", 0), harpsi("Harpsi 8+4", 1), harpsi("Lute Harpsi", -1),
  clav("Clavi", 30, 78), clav("Funky Clav", 60, 82), clav("Thin Clav", 85, 86),
  celesta("Celesta", 0), celesta("Music Box", 1),
  // 24–31 synth brass, synth bass
  synbrass("Syn Brass", 72, 6, 8), synbrass("Poly Brass", 78, 4, 12), synbrass("Brass Pad", 66, 10, 6), synbrass("Bright Brass", 84, 14, 10),
  synbass("Saw Bass", "saw", 62, 14), synbass("Pulse Bass", "square", 60, 10, 50), synbass("Wow Bass", "saw", 56, 26), synbass("Sub Bass", "square", 54, 0),
  // 32–47 synth pads and leads
  pad("Fantasia", saw(70, PAD, { cents: -8, vib: VIB_SOFT }), saw(70, PAD, { cents: 8 }), { wave: 34, amp: BELL, level: 70 }, null),
  t("Breath Pan", [S.pcmSynth, pcm(48, ATK), blow("square", 54)], [S.synth, sq(54, PAD, { semis: 12, level: 50 }), null]),
  pad("Choir Pad", saw(60, PAD, { cents: -10, vib: VIB_SOFT, res: 8 }), saw(60, PAD, { cents: 10, vib: VIB_SOFT, res: 8 }), sq(56, PAD, { semis: 12, level: 60 }), null),
  t("Glass Harp", [S.synthRing, sq(80, BELL, { level: 90 }), sq(80, BELL, { semis: 19, cents: 4 })], [S.synth, sq(60, PAD, { level: 60 }), null]),
  pad("Score Pad", saw(70, env([[1.2, 100], [3, 92]], 2), { cents: -6 }), saw(70, env([[1.2, 100], [3, 92]], 2), { cents: 6 }), saw(66, env([[1.5, 100]], 2), { semis: 12, cents: 3 }), saw(66, env([[1.5, 100]], 2), { semis: -12, cents: -3 })),
  pad("Air Pad", saw(58, env([[0.9, 100]], 1.6), { cents: -12 }), saw(58, env([[0.9, 100]], 1.6), { cents: 12 }), { wave: 53, amp: env([[0.8, 100]], 1.6), level: 74 }, null),
  t("Warm Bell", [S.pcmSynth, pcm(50, BELL, { semis: 12 }), saw(58, PAD, { level: 72 })]),
  t("Vox Synth", [S.synth, sq(64, BRASS, { pw: 70, res: 22, vib: VIB, fenv: fenv(40, [[0.1, 100], [0.5, 50]], 0.2) }), null]),
  t("Echo Bells", [S.pcmStereo, pcm(34, BELL, { semis: 12 }), pcm(34, BELL, { semis: 12, cents: 9, level: 80 })], [S.synthRing, sq(84, BELL, { semis: 12 }), sq(84, BELL, { semis: 31, cents: 5 })]),
  t("Ice Drops", [S.synthRing, sq(84, MALLET, { semis: 12 }), sq(84, MALLET, { semis: 31 })], [S.pcmSynth, pcm(52, MALLET, { level: 70 }), null]),
  t("Synth Oboe", [S.synth, sq(66, WIND, { pw: 80, res: 10, vib: VIB }), null]),
  t("Echo Pipes", [S.pcmSynth, pcm(48, ATK), blow("square", 54)], [S.synthStereo, sq(52, env([[0.25, 100], [0.6, 90]], 0.8), { cents: 10, level: 80, vib: VIB }), sq(52, env([[0.3, 100], [0.6, 90]], 0.8), { cents: -10, level: 80 })]),
  lead("Doc Lead", saw(78, BRASS, { res: 16, vib: VIB, fenv: fenv(30, [[0.05, 100], [0.4, 70]]) }), sq(70, BRASS, { semis: 12, level: 60, vib: VIB })),
  lead("Toy Lead", sq(76, HELD, { pw: 50, vib: VIB }), sq(70, HELD, { semis: 7, level: 50 })),
  t("Bell Lead", [S.pcmSynth, pcm(50, MALLET, { semis: 12, level: 80 }), sq(68, BRASS, { vib: VIB })]),
  lead("Square Lead", sq(90, HELD, { vib: VIB }), null),
  // 48–55 strings
  strings("Strings", 0.12, 60), strings("Slow Strings", 0.35, 70), strings("Syn Strings", 0.2, 90),
  pluckpcm("Pizzicato", 41, env([[0.002, 100], [0.4, 60], [1, 0]], 0.15)),
  solo("Violin", 45, bow(74, BOW, { vib: VIB })), solo("Fiddle", 45, bow(78, env([[0.05, 100], [0.4, 90]], 0.25), { vib: { rate: 66, depth: 24 } })),
  solo("Cello", 44, bow(64, BOW, { vib: VIB })), solo("Cello 2", 44, bow(60, env([[0.2, 100], [0.8, 90]], 0.5))),
  // 56–63 bass, harps, guitars
  solo("Contrabass", 44, bow(56, BOW)),
  pluckpcm("Harp", 42, BELL), pluckpcm("Harp 2", 42, PLUCK, { cents: 6 }),
  lay("Nylon Gtr", 39, ring("square", 56, PLUCK, { level: 70 })), lay("Steel Gtr", 40, ring("saw", 64, PLUCK, { level: 70 })),
  t("Clean Gtr", [S.pcmSynth, pcm(40, PLUCK, { level: 90 }), sq(72, PLUCK, { pw: 40, level: 64 })]),
  t("Drive Gtr", [S.synthStereo, saw(88, env([[0.002, 100], [0.6, 85], [3, 60]], 0.15), { res: 20, cents: -10 }), saw(88, env([[0.002, 100], [0.6, 85], [3, 60]], 0.15), { res: 20, cents: 10, semis: 7, level: 70 })]),
  t("Sitar", [S.pcmSynth, pcm(40, ATK), saw(82, PLUCK, { res: 22, pitch: { depth: 3, start: 56, pts: [[0.15, 50]] }, fenv: fenv(40, [[0.002, 100], [0.6, 60], [2, 40]]) })], [S.synthStereo, saw(86, PLUCK, { res: 26, cents: 8, level: 80 }), saw(86, PLUCK, { res: 26, cents: -8, semis: 12, level: 66 })]),
  // 64–71 basses
  lay("Upright", 38, ring("square", 52, BASS)), lay("Upright 2", 38, ring("square", 54, BASS, { cents: 5 })),
  lay("Finger Bass", 38, ring("saw", 56, BASS)), lay("Pick Bass", 38, ring("square", 62, BASS, { res: 8 })),
  // Slap: the thumb's snap (PCM) over a synth string whose filter pops open and closes fast, so its highs can be shaped.
  lay("Slap", 36, ring("saw", 40, BASS, { fenv: fenv(70, [[0.002, 100], [0.12, 30], [1.5, 10]], 0.1) })),
  // Slap 2, softer (the user asked): the snap lower, the body doubled 8 cents apart to keep it as loud.
  t("Slap 2", [S.pcmPcm, pcm(36, env([[0.001, 100], [0.15, 0]], 0.05)), pcm(37, BASS, { cents: 4 })], [S.pcmPcm, pcm(37, BASS, { cents: -4 }), null]),
  solo("Fretless", 35, ring("saw", 54, BASS, { vib: VIB_SOFT })), solo("Fretless 2", 35, ring("square", 56, env([[0.01, 100], [0.5, 85], [3, 60]], 0.15), { vib: VIB })),
  // 72–87 woodwinds
  solo("Flute", 26, blow("square", 54)), solo("Flute 2", 26, blow("square", 56, { vib: { rate: 64, depth: 22 } })),
  solo("Piccolo", 26, blow("square", 54, { semis: 12 })), solo("Piccolo 2", 26, blow("square", 56, { semis: 12, vib: { rate: 66, depth: 24 } })),
  solo("Recorder", 26, blow("square", 58, { vib: VIB_SOFT })), solo("Pan Flute", 48, blow("square", 53)),
  solo("Alto Sax", 29, blow("saw", 70, { res: 10 })), solo("Tenor Sax", 29, blow("saw", 66, { res: 10 })), solo("Bari Sax", 30, blow("saw", 62, { res: 8 })), solo("Soft Sax", 29, blow("saw", 62, { amp: env([[0.1, 100], [0.5, 90]], 0.2) })),
  solo("Clarinet", 25, blow("square", 64)), solo("Clarinet 2", 25, blow("square", 62, { vib: { rate: 60, depth: 14 } })),
  t("Oboe", [S.synth, sq(70, WIND, { pw: 86, res: 12, vib: VIB }), null]), t("English Horn", [S.synth, sq(64, WIND, { pw: 80, res: 10, vib: VIB }), null]),
  t("Bassoon", [S.synth, sq(60, WIND, { pw: 76, res: 8, vib: VIB_SOFT }), null]),
  t("Harmonica", [S.synth, sq(78, WIND, { pw: 60, res: 6, vib: { rate: 70, depth: 30 } }), sq(70, WIND, { cents: 9, level: 70 })]),
  // 88–96 brass
  solo("Trumpet", 23, blare(76)), solo("Trumpet 2", 23, blare(74, { vib: { rate: 64, depth: 20 } })),
  solo("Trombone", 22, blare(66)), solo("Trombone 2", 22, blare(64, { vib: VIB })),
  solo("Horn", 22, blare(58, { amp: env([[0.06, 100], [0.5, 90]], 0.3) })), solo("Horn 2", 22, blare(56, { amp: env([[0.09, 100], [0.6, 90]], 0.35) })),
  solo("Tuba", 22, blare(54)),
  t("Brass Section", [S.pcmSynth, pcm(23, ATK), blare(74, { cents: -6 })], [S.synthStereo, blare(70, { cents: 6, level: 90 }), blare(66, { cents: -9, semis: -12, level: 80 })]),
  t("Brass Section 2", [S.pcmSynth, pcm(22, ATK), blare(70, { cents: -8 })], [S.synthStereo, blare(68, { cents: 8, level: 90 }), blare(64, { cents: -4, level: 80 })]),
  // 97–111 mallets, bells, ethnic, blown
  mallet("Vibes", 32, BELL), mallet("Vibes 2", 106, BELL),
  t("Syn Mallet", [S.synthRing, sq(80, MALLET), sq(80, MALLET, { semis: 24, cents: 6 })]),
  t("Wind Chime", [S.pcmStereo, pcm(34, BELL, { semis: 24 }), pcm(34, BELL, { semis: 31, level: 80 })]),
  mallet("Glockenspiel", 34, BELL, { semis: 12 }), t("Tubular Bell", [S.pcmPcm, pcm(50, BELL), null]),
  mallet("Xylophone", 33, MALLET), mallet("Marimba", 31, MALLET),
  lay("Koto", 39, ring("square", 66, PLUCK, { semis: 12, level: 66 })),
  pad("Sho", sq(62, PAD, { level: 90 }), sq(62, PAD, { semis: 7, level: 80 }), sq(66, PAD, { semis: 12, level: 70 }), sq(66, PAD, { semis: 19, level: 60 })),
  solo("Shakuhachi", 48, blow("square", 54, { vib: { rate: 58, depth: 26 } })),
  lead("Whistle", sq(52, WIND, { semis: 12, vib: { rate: 66, depth: 26 } })), lead("Whistle 2", sq(52, WIND, { semis: 24, vib: VIB })),
  solo("Bottle", 27, blow("square", 50)), t("Breath Pipe", [S.pcmSynth, pcm(24, ATK), blow("square", 54)], [S.synthPcm, null, { wave: 53, amp: WIND, level: 70 }]),
  // 112–119 percussion
  lay("Timpani", 46, ring("square", 50, env([[0.002, 100], [1.5, 40], [4, 0]], 0.6), { level: 80 })),
  t("Melodic Tom", [S.pcmPcm, pcm(57, env([[0.001, 100], [0.6, 0]], 0.3), { velo: 80 }), null], none, true),
  t("Deep Snare", [S.pcmPcm, pcm(55, env([[0.001, 100], [0.5, 0]], 0.2), { semis: -5 }), null], none, true),
  t("Elec Perc", [S.synth, sq(70, HIT, { pitch: { depth: 8, start: 100, pts: [[0.15, 30]] } }), null], none, true),
  t("Elec Perc 2", [S.synth, saw(70, HIT, { res: 20, pitch: { depth: 8, start: 20, pts: [[0.2, 80]] } }), sq(66, HIT, { pitch: { depth: 8, start: 20, pts: [[0.2, 80]] } })], none, true),
  t("Taiko", [S.pcmPcm, pcm(54, env([[0.001, 100], [0.8, 0]], 0.4), { semis: -5 }), pcm(57, env([[0.001, 100], [0.5, 0]], 0.3), { semis: -12, level: 80 })], [S.synth, sq(48, env([[0.001, 100], [0.7, 0]], 0.3), { semis: -24, pitch: { depth: 5, start: 70, pts: [[0.2, 50]] } }), null], true),
  t("Taiko Rim", [S.pcmPcm, pcm(63, env([[0.001, 100], [0.3, 0]], 0.1), { semis: -7 }), null], none, true),
  t("Cymbal", [S.pcmPcm, pcm(60, env([[0.001, 100], [2, 0]], 0.8)), null], none, true),
  // 120–127 effects and phrases
  t("Castanets", [S.pcmPcm, pcm(71, env([[0.001, 100], [0.1, 0]], 0.05), { semis: 5 }), pcm(64, env([[0.001, 100], [0.08, 0]], 0.05), { semis: 9, level: 90 })], none, true),
  t("Triangle", [S.synthRing, sq(90, BELL, { semis: 24 }), sq(90, BELL, { semis: 31, cents: 30 })], none, true),
  pluckpcm("Orchestra Hit", 47, env([[0.001, 100], [0.4, 60], [1, 0]], 0.2)),
  t("Phone", [S.pcmPcm, pcm(51, HELD), null]),
  // Bird: a chirp up and a warble while held, two voices a fifth apart (P7: the fit had made it a 12 ms blip, silent).
  lead("Bird", sq(78, env([[0.008, 100], [0.15, 85], [0.6, 65]], 0.08), { semis: 24, level: 85, pitch: { depth: 7, start: 20, pts: [[0.035, 80], [0.08, 56]] }, vib: { rate: 76, depth: 100 } }),
    sq(70, env([[0.02, 70], [0.2, 50], [0.6, 30]], 0.06), { semis: 31, level: 70, pitch: { depth: 7, start: 30, pts: [[0.05, 75], [0.1, 52]] }, vib: { rate: 80, depth: 100 } })),
  t("One Note Jam", [S.pcmPcm, pcm(120, HELD), pcm(121, HELD, { level: 80 })]),
  t("Water Bells", [S.pcmStereo, pcm(34, BELL, { semis: 12 }), pcm(52, BELL, { semis: 12, cents: 12 })]),
  t("Jungle", [S.pcmSynth, pcm(123, HELD), blow("square", 54, { level: 60 })]),
];

/** The kit, by General MIDI drum key: our timbre, level 0–100, panpot 0–14 (14 left, the drummer's view), reverb on. */
export interface KitKey { t: Timbre; level: number; pan: number; reverb: boolean }
const k = (name: string, wave: number, semis: number, pan: number, level = 100, len = 0.6, reverb = true): KitKey => ({ t: drumhit(name, wave, semis, len), level, pan, reverb });
const two = (name: string, a: [number, number], b: [number, number], pan: number, len = 1.6): KitKey => ({ t: t(name, [S.pcmPcm, pcm(a[0], env([[0.001, 100], [len, 0]], len / 2), { semis: a[1], kf: 3, velo: 80 }), pcm(b[0], env([[0.001, 100], [len, 0]], len / 2), { semis: b[1], kf: 3, level: 80, velo: 80 })], none, true), level: 100, pan, reverb: true });
export const KIT_DESIGN: Record<number, KitKey> = {
  35: k("Kick 2", 54, -2, 7, 100, 0.5, false), 36: k("Kick", 54, 0, 7, 100, 0.5, false), 37: k("Side Stick", 63, 0, 8, 90, 0.3),
  38: k("Snare", 55, 0, 8, 100, 0.5), 39: k("Clap", 64, 0, 6, 90, 0.4), 40: k("Snare 2", 56, 0, 8, 100, 0.5),
  41: k("Floor Tom", 57, -10, 3, 100, 0.8), 42: k("Hat", 58, 0, 10, 80, 0.25), 43: k("Low Tom", 57, -8, 4, 100, 0.8),
  44: k("Pedal Hat", 58, -1, 10, 70, 0.15), 45: k("Mid Tom", 57, -5, 6, 100, 0.7), 46: two("Open Hat", [59, 0], [58, 0], 10, 1),
  47: k("Mid Tom 2", 57, -3, 7, 100, 0.7), 48: k("High Tom", 57, -1, 9, 100, 0.6), 49: two("Crash", [60, 0], [61, 0], 11, 2.4),
  50: k("High Tom 2", 57, 1, 10, 100, 0.6), 51: k("Ride", 62, 0, 4, 90, 1.6), 52: k("China", 60, -3, 3, 90, 1.8),
  53: k("Ride Bell", 62, 4, 4, 90, 1.2), 54: k("Tambourine", 69, 0, 11, 90, 0.6), 55: k("Splash", 60, 4, 12, 80, 1),
  56: k("Cowbell", 68, 0, 5, 90, 0.5), 57: two("Crash 2", [60, 1], [61, 1], 3, 2.4), 58: two("Vibraslap", [82, 0], [83, 0], 9, 1.2),
  59: k("Ride 2", 62, -1, 3, 90, 1.6), 60: k("Bongo", 67, 2, 2, 90, 0.4), 61: k("Low Bongo", 67, -3, 3, 90, 0.5),
  62: k("Mute Conga", 65, 0, 4, 90, 0.3), 63: k("Conga", 66, 0, 5, 90, 0.6), 64: k("Low Conga", 66, -4, 5, 90, 0.7),
  65: k("Timbale", 72, 0, 10, 90, 0.6), 66: k("Low Timbale", 72, -5, 11, 90, 0.7), 67: k("Agogo", 70, 0, 2, 90, 0.6),
  68: k("Low Agogo", 70, -4, 2, 90, 0.6), 69: k("Cabasa", 73, 0, 12, 80, 0.3), 70: k("Maracas", 73, 5, 12, 80, 0.2),
  71: { t: lead("Whistle", sq(52, env([[0.01, 100], [0.15, 0]], 0.03), { semis: 24, kf: 3 })), level: 80, pan: 6, reverb: true },
  72: { t: lead("Long Whistle", sq(52, env([[0.01, 100], [0.6, 0]], 0.05), { semis: 24, kf: 3 })), level: 80, pan: 6, reverb: true },
  73: k("Guiro", 73, -3, 9, 80, 0.35), 74: k("Long Guiro", 73, -4, 9, 80, 0.6), 75: k("Claves", 71, 0, 4, 90, 0.2),
  76: k("Wood Block", 71, -5, 10, 90, 0.2), 77: k("Low Block", 71, -9, 10, 90, 0.2),
  78: { t: t("Cuica", [S.synth, sq(66, HIT, { kf: 3, semis: 12, pitch: { depth: 6, start: 70, pts: [[0.1, 30]] } }), null], none, true), level: 80, pan: 5, reverb: true },
  79: { t: t("Low Cuica", [S.synth, sq(62, HIT, { kf: 3, pitch: { depth: 6, start: 30, pts: [[0.12, 70]] } }), null], none, true), level: 80, pan: 5, reverb: true },
  80: { t: t("Mute Triangle", [S.synthRing, sq(90, env([[0.001, 100], [0.2, 0]], 0.05), { semis: 36, kf: 3 }), sq(90, HIT, { semis: 43, kf: 3 })], none, true), level: 70, pan: 12, reverb: true },
  81: { t: t("Triangle", [S.synthRing, sq(90, env([[0.001, 100], [1.8, 0]], 0.8), { semis: 36, kf: 3 }), sq(90, BELL, { semis: 43, kf: 3 })], none, true), level: 70, pan: 12, reverb: true },
};

/** Programs whose role is louder than one pair reaches: their first pair is doubled (design.ts doubled). */
const LOUDER = new Set([16, 21, 24, 30, 51, 57, 58, 62, 66, 79, 80, 86, 92, 93, 97, 104, 110, 113, 114, 116, 120, 122]);
/** The bank and the kit as they play: doubled where needed, then the spectrum fit applied (fit.ts). */
export const UNLEVELLED: Timbre[] = DESIGN.map((x, i) => LOUDER.has(i) ? doubled(x) : x);
/** Programs the spectrum fit is not applied to: its reference had no sound we could reach there (Bird, P7). */
const UNFITTED = new Set([124]);
export const BANK: Timbre[] = UNLEVELLED.map((x, i) => UNFITTED.has(i) ? x : applyFit(x, FIT_PROGRAMS[i] ?? []));
export const KIT: Record<number, KitKey> = Object.fromEntries(Object.entries(KIT_DESIGN).map(([key, v]) => [key, { ...v, t: applyFit(v.t, FIT_KIT[+key] ?? []) }]));

/** The MT-32's rhythm timbres by number (64–93) have roles, as programs do: timbre 64+i is the sound of key
 *  KIT_ROLE[i] in its own kit (measured from its rhythm setup), so a song that sets up its kit by those numbers gets the
 *  right kind of drum. Our kit's timbres take those numbers first; the keys left over follow from 94. */
export const KIT_ROLE = [35, 38, 48, 45, 41, 40, 42, 46, 49, 51, 37, 39, 56, 62, 63, 64, 65, 66, 60, 61, 67, 68, 54, 75, 70, 72, 71, 69, 73, 44];
const KIT_KEYS = [...KIT_ROLE, ...Object.keys(KIT_DESIGN).map(Number).filter(key => !KIT_ROLE.includes(key))];
/** Our rhythm timbres, numbered from 64. */
export const KIT_TIMBRES: Timbre[] = KIT_KEYS.map(key => KIT[key].t);
/** The rhythm setup (keys 24–108): [timbre number, level, panpot, reverb on], or null for a silent key. */
export const KIT_SETUP: ([number, number, number, number] | null)[] = Array.from({ length: 85 }, (_, i) => { const key = i + 24, v = KIT[key]; return v ? [64 + KIT_KEYS.indexOf(key), v.level, v.pan, v.reverb ? 1 : 0] : null; });
