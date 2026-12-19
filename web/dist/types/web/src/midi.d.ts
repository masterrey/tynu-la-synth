import { TynuSynth } from "./synth.ts";
export type MidiEventType = "on" | "off" | "program" | "control" | "bend" | "sysex";
/** data: the whole message as bytes (for a SysEx, F0 ... F7). */
export interface MidiEvent {
    time: number;
    channel: number;
    type: MidiEventType;
    a: number;
    b: number;
    data: number[];
}
/** mt32: the file sends Roland MT-32 SysEx (manufacturer 41h, model 16h), so it was written for an MT-32. */
export interface MidiSong {
    title: string;
    duration: number;
    events: MidiEvent[];
    channels: number[];
    mt32: boolean;
}
/** How program changes are read: General MIDI, MT-32 numbers, or "auto" (MT-32 when the song sends MT-32 SysEx). */
export type ProgramMode = "auto" | "gm" | "mt32";
/** Reads a Standard MIDI File (format 0, 1 or 2; ticks per quarter note). Times are in seconds. */
export declare function parseMidi(input: ArrayBuffer | Uint8Array): MidiSong;
/** The name of what a channel plays: its program, or the kit on channel 10. */
export declare const channelSound: (channel: number, program: number) => string;
/** Plays a MidiSong on a TynuSynth; the worklet times every event to the sample. */
export declare class MidiPlayer {
    #private;
    readonly synth: TynuSynth;
    /** How program changes are read (see ProgramMode); takes effect at the next play(). */
    mode: ProgramMode;
    /** Called with a channel and what it plays whenever it starts a note (for meters and labels). */
    onNote?: (channel: number, sound: string) => void;
    /** Called when the song ends by itself. */
    onEnd?: () => void;
    constructor(synth: TynuSynth);
    get song(): MidiSong | undefined;
    get playing(): boolean;
    /** True while the song plays in MT-32 mode. */
    get mt32(): boolean;
    /** Seconds into the song (smooth: the worklet reports about every 100 ms, the clock fills in between). */
    get position(): number;
    /** What each channel of the song plays now. */
    sounds(): Map<number, string>;
    /** Starts the song from a time in seconds. Program and controller changes before that time are applied first. */
    play(song: MidiSong, from?: number): Promise<void>;
    stop(): void;
}
