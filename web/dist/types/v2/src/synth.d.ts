export declare class Synth {
    /** Master gain. */
    volume: number;
    /** Read program changes as General MIDI programs (mapped to the nearest of our programs, gm-map.ts). */
    gmPrograms: boolean;
    /** Bend range in semitones for channels whose RPN 0 has not set one. */
    bendRange: number;
    maxVoices: number;
    private parts;
    private voices;
    private order;
    private reverb;
    private reverbNow;
    private output;
    private tmpL;
    private tmpR;
    private send;
    constructor();
    setReverb(mode: number, time: number, level: number): void;
    get reverbSettings(): {
        mode: number;
        time: number;
        level: number;
    };
    get retro(): boolean;
    set retro(on: boolean);
    /** Every channel back to power-on (program 0, controllers, pans) and all notes off at once. */
    reset(): void;
    /** The program of every melodic channel (a host's program selector; a MIDI program change still sets one channel). */
    setProgramAll(p: number): void;
    /** One channel's program, our numbering, whatever gmPrograms says. */
    setProgram(ch: number, p: number): void;
    programOf(ch: number): number;
    get activeVoices(): number;
    noteOn(ch: number, key: number, vel: number): void;
    noteOff(ch: number, key: number): void;
    programChange(ch: number, p: number): void;
    /** Pitch bend, 14 bits (8192 is the middle). */
    pitchBend(ch: number, value: number): void;
    controlChange(ch: number, cc: number, value: number): void;
    allSoundOff(): void;
    /** One MIDI message: a channel message (status byte first) or a SysEx (F0 ... F7; the MT-32 reverb settings). */
    midi(m: ArrayLike<number>): void;
    /** Renders n stereo samples at 32 kHz into left and right (it overwrites): the notes, the reverb on what they send
     *  (the middle of the mix), the output stage. */
    render(left: Float32Array, right: Float32Array, n?: number): void;
    private bendOf;
    private applyBend;
    private steal;
}
