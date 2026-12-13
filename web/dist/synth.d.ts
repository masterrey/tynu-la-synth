import { type LaPatch } from "./la.js";
/** A playable MTynu64 timbre: an LA patch with its level, pan and suggested reverb send. */
export interface Timbre {
    id: string;
    name: string;
    category: string;
    volume: number;
    pan: number;
    reverb: number;
    la: LaPatch;
}
/** The drum kit: one generated drum per note (LA_DRUM_NOTES). */
export interface Kit {
    reverb: number;
    pieces: Record<string, {
        name: string;
        volume: number;
        pan: number;
        level: number;
        pitch: number;
    }>;
}
export interface Bank {
    timbres: Timbre[];
    kit: Kit;
}
/**
 * MTynu64 on Web Audio: the same voice the Tynu engine plays in games (packages/audio/src/retro.ts), driven by
 * note-on and note-off instead of a sequencer. Every voice goes through the machine's output stage (two lowpasses and
 * 11-bit soft saturation) and a convolution reverb of decaying noise.
 */
export declare class LaSynth {
    #private;
    readonly bank: Bank;
    readonly context: BaseAudioContext;
    readonly output: GainNode;
    timbre: Timbre | "kit";
    reverbSend: number;
    /** Most notes sounding at once; the oldest is cut first. */
    polyphony: number;
    constructor(bank: Bank, context?: BaseAudioContext);
    /** Reverb length in seconds: decaying stereo noise reaching -60 dB at the end. */
    set reverbSeconds(seconds: number);
    /** Picks a timbre (by id) or the drum kit, and its suggested reverb send. */
    select(id: string): void;
    /** Starts a note: velocity 0-1. */
    noteOn(midi: number, velocity?: number, at?: number): void;
    /** Ends a note (held on while the sustain pedal is down). */
    noteOff(midi: number, at?: number): void;
    /** Sustain pedal: releasing it ends the notes whose keys are up. */
    sustain(down: boolean, keysDown?: ReadonlySet<number>): void;
    /** Pitch bend in semitones, for every sounding note. */
    bend(semitones: number): void;
    /** Stops everything at once. */
    panic(): void;
}
