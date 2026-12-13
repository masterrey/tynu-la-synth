import { GM_PROGRAMS, MT32_PROGRAMS } from "./programs.js";
import { type Bank } from "./synth.js";
export { GM_PROGRAMS, MT32_PROGRAMS };
export type MidiEventType = "on" | "off" | "program" | "control" | "bend";
export interface MidiEvent {
    time: number;
    channel: number;
    type: MidiEventType;
    a: number;
    b: number;
}
/** mt32: the file sends Roland MT-32 SysEx (manufacturer 41h, model 16h), so it was written for an MT-32. */
export interface MidiSong {
    title: string;
    duration: number;
    events: MidiEvent[];
    channels: number[];
    mt32: boolean;
}
/** How program changes are read: General MIDI, MT-32 preset tones, or "auto" (MT-32 when the song sends MT-32 SysEx). */
export type ProgramMode = "auto" | "gm" | "mt32";
/** The MTynu64 timbre for a General MIDI program, 0-127. */
export declare function gmTimbre(program: number): string;
/** The MTynu64 timbre for an MT-32 preset tone, 0-127. */
export declare function mt32Timbre(program: number): string;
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
    /** How program changes are read (see ProgramMode); takes effect at the next play(). */
    mode: ProgramMode;
    constructor(bank: Bank, context: AudioContext, destination?: AudioNode);
    get playing(): boolean;
    /** Seconds into the song. */
    get position(): number;
    get song(): MidiSong | undefined;
    /** True while the song plays in MT-32 mode. */
    get mt32(): boolean;
    /** The timbre a program plays in the current mode. */
    timbreFor(program: number): string;
    /** The timbre each channel is playing now. */
    timbres(): Map<number, string>;
    /** Starts the song from a time in seconds. Program and controller changes before that time are applied first. */
    play(song: MidiSong, from?: number): Promise<void>;
    stop(): void;
}
