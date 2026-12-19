import { BANK_NAMES } from "../../v2/src/bank-names.ts";
import { GM_PROGRAM } from "../../v2/src/gm-map.ts";
import type { WorkletSong } from "./worklet.ts";
export { BANK_NAMES, GM_PROGRAM };
export type { WorkletSong };
/** The bank's families: the first program of each, in the MT-32's order. */
export declare const FAMILIES: readonly {
    first: number;
    name: string;
}[];
/** The family (index into FAMILIES) of a program. */
export declare const familyOf: (program: number) => number;
/** The MT-32's reverb modes. */
export declare const REVERB_MODES: readonly ["Room", "Hall", "Plate", "Tap delay"];
/** The engine's rate: a context at this rate plays the worklet's output as it is. */
export declare const SYNTH_RATE = 32000;
export interface TynuSynthOptions {
    /** The worklet module; by default web/dist/worklet.js, next to this file. */
    worklet?: string | URL;
    /** The sample pack (a URL, or its bytes); by default v2/pack/mtynu64-pcm.bin from this file's place in the repository. */
    pack?: string | URL | ArrayBuffer;
}
/** The synth's state, as the worklet last reported it (about every 100 ms). */
export interface SynthState {
    position: number;
    playing: boolean;
    programs: number[];
    voices: number;
    reverb: [number, number, number];
}
export declare class TynuSynth {
    #private;
    readonly context: AudioContext;
    readonly node: AudioWorkletNode;
    readonly credit: string;
    /** Its output: connected to the context's destination; its gain is the master volume. */
    readonly output: GainNode;
    /** Called with the channels (0-15) that started a note, about every 30 ms. */
    onNotes?: (channels: number[]) => void;
    /** Called when a song plays to its end. */
    onEnd?: () => void;
    /** The last state the worklet sent. */
    state: SynthState;
    private constructor();
    /**
     * Makes the synth: loads the worklet and the sample pack. With no context it makes one at 32 kHz (the browser
     * resamples to the device); a context at another rate works too (the worklet resamples).
     */
    static create(context?: AudioContext, options?: TynuSynthOptions): Promise<TynuSynth>;
    private static send;
    /** Velocity 1-127. Channel 10 (index 9) plays the kit. */
    noteOn(channel: number, key: number, velocity?: number): void;
    noteOff(channel: number, key: number): void;
    /** A MIDI program change: MT-32 numbering, or General MIDI while gmPrograms is on. */
    programChange(channel: number, program: number): void;
    /** One of our programs on a channel, whatever gmPrograms says. */
    setProgram(channel: number, program: number): void;
    controlChange(channel: number, controller: number, value: number): void;
    /** Pitch bend, -1..1 of the channel's range (2 semitones unless RPN 0 sets it). */
    pitchBend(channel: number, amount: number): void;
    /** Any MIDI message: channel messages, or a SysEx (F0 ... F7; the MT-32 reverb settings are followed). */
    midi(data: ArrayLike<number>): void;
    /** All notes off at once. */
    panic(): void;
    /** Master volume (a gain; 1 is the engine's level). */
    get volume(): number;
    set volume(v: number);
    /** Read program changes as General MIDI (mapped to the nearest of our programs). */
    get gmPrograms(): boolean;
    set gmPrograms(on: boolean);
    /** The "machine" output stage of version 1 (two lowpasses at 13.5 kHz, 11-bit steps). */
    get retro(): boolean;
    set retro(on: boolean);
    /** Reverb mode (0-3, REVERB_MODES), time (0-7) and level (0-7), as on the MT-32. A song's SysEx changes it too. */
    setReverb(mode: number, time: number, level: number): void;
    get reverb(): [number, number, number];
    /** Plays a song from `from` seconds: every channel back to power-on, then what the song sets before that time. */
    playSong(song: WorkletSong, from?: number, gm?: boolean): void;
    stopSong(): void;
}
