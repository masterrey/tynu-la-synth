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
export interface Phrase {
    step: number;
    lines: [wave: number, semis: number, pattern: string][];
}
export interface PcmSource {
    gm?: number;
    kit?: number;
    len?: number;
    gen?: "air" | "phrase";
    phrase?: Phrase;
    pick?: number;
    once?: boolean;
    key?: number;
    vel?: number;
    loopOf?: number;
    oct?: number;
    root?: number;
    with?: number[];
    lp?: number;
    trim?: number;
    tune?: number;
    db?: number;
    fix?: number;
    fade?: number[];
    note?: string;
}
/** Times (s) of `fade`: the wave level after the attack, in dB from `db`. */
export declare const PCM_FADE_T: readonly [0.025, 0.075, 0.15, 0.3, 0.6, 1.2, 2];
export declare const PCM_SOURCES: Record<number, PcmSource>;
