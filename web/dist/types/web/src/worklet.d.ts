/** A song as the worklet plays it: times in seconds, each with one MIDI message. */
export interface WorkletSong {
    times: number[];
    messages: number[][];
    duration: number;
}
export type ToWorklet = {
    type: "pack";
    bytes: ArrayBuffer;
} | {
    type: "midi";
    data: number[];
} | {
    type: "program";
    channel: number;
    program: number;
} | {
    type: "set";
    volume?: number;
    gm?: boolean;
    retro?: boolean;
    reverb?: [number, number, number];
} | {
    type: "play";
    song: WorkletSong;
    from: number;
    gm: boolean;
    reverb: [number, number, number];
} | {
    type: "stop";
};
export type FromWorklet = {
    type: "ready";
    credit: string;
} | {
    type: "error";
    message: string;
} | {
    type: "state";
    position: number;
    playing: boolean;
    programs: number[];
    voices: number;
    reverb: [number, number, number];
} | {
    type: "notes";
    channels: number[];
} | {
    type: "end";
};
