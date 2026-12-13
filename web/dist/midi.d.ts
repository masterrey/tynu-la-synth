import { type Bank } from "./synth.js";
export type MidiEventType = "on" | "off" | "program" | "control" | "bend";
export interface MidiEvent {
    time: number;
    channel: number;
    type: MidiEventType;
    a: number;
    b: number;
}
export interface MidiSong {
    title: string;
    duration: number;
    events: MidiEvent[];
    channels: number[];
}
/** The MTynu64 timbre (or "drums-mt") for a General MIDI program, 0-127. */
export declare function gmTimbre(program: number): string;
/** Reads a Standard MIDI File (format 0, 1 or 2; ticks per quarter note). Times are in seconds. */
export declare function parseMidi(input: ArrayBuffer | Uint8Array): MidiSong;
/** Plays a MidiSong live, scheduling a little ahead on the audio clock. */
export declare class MidiPlayer {
    #private;
    readonly bank: Bank;
    readonly context: AudioContext;
    readonly output: GainNode;
    /** Called with the channel and its timbre whenever a channel starts a note (for meters and labels). */
    onNote?: (channel: number, timbre: string) => void;
    /** Called when the song ends by itself. */
    onEnd?: () => void;
    constructor(bank: Bank, context: AudioContext, destination?: AudioNode);
    get playing(): boolean;
    /** Seconds into the song. */
    get position(): number;
    get song(): MidiSong | undefined;
    /** The timbre each channel is playing now. */
    timbres(): Map<number, string>;
    /** Starts the song from a time in seconds. Program and controller changes before that time are applied first. */
    play(song: MidiSong, from?: number): Promise<void>;
    stop(): void;
}
