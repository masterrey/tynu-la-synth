/**
 * The reverb: mono in, stereo out, always on as on the MT-32, where it is what gives the mix its width.
 * Our own design, a feedback delay network (8 lines, Householder feedback, damped more in the treble) after a short
 * allpass diffuser, with orthogonal left and right mixes and an allpass on each side;
 * the "tap delay" mode is a ping-pong echo. The controls are the MT-32's system area (SysEx 10 00 01-03):
 * mode 0 room, 1 hall, 2 plate, 3 tap delay; time 0-7; level 0-7. Power-on default: room, time 5, level 3.
 * The times and levels behind each step are ours, by ear.
 */
export declare const REVERB_DEFAULT: {
    readonly mode: 0;
    readonly time: 5;
    readonly level: 3;
};
export declare const MODE_GAIN: number[];
export declare class LaReverb {
    private rate;
    private mode;
    private time;
    private wet;
    private lines;
    private len;
    private fbB;
    private fbA;
    private lp;
    private outAp;
    private outLen;
    private ap;
    private apLen;
    private apG;
    private pre;
    private preLen;
    private hpK;
    private hpS;
    private echo;
    private echoLen;
    private echoFb;
    constructor(rate: number);
    /** The MT-32 controls; values are clamped. Changing mode or time clears the tail, as a new setting does. */
    set(mode: number, time: number, level: number): void;
    /** Adds the reverb of `input` (mono) into `outL` / `outR`, for n samples. */
    process(input: ArrayLike<number>, outL: Float32Array | Float64Array, outR: Float32Array | Float64Array, n?: number): void;
}
/** Reverb settings written by a SysEx message (Roland DT1 to the system area, 10 00 01-03), or null. */
export declare function reverbSysex(sx: ArrayLike<number>, now: {
    mode: number;
    time: number;
    level: number;
}): {
    mode: number;
    time: number;
    level: number;
} | null;
