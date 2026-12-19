/**
 * The output stage (PLANO-MTYNU64-II §P5). Clean by default: the mix goes out as it is. Optional "retro": the stage the
 * v1 always had (web/src/la.ts LA_CHARACTER), two gentle lowpasses at 13.5 kHz (the old DAC filter) and a soft
 * saturation stepped to an 11-bit converter. Stereo, in place, block by block.
 */
export declare const RETRO: {
    readonly cutoff: 13500;
    readonly resonance: 0.6;
    readonly bits: 11;
    readonly drive: 1.15;
};
export declare class OutputStage {
    /** The v1 sound (filter, saturation, 11 bits); off by default. */
    retro: boolean;
    private lp;
    private readonly steps;
    private readonly norm;
    readonly rate: number;
    constructor(rate: number);
    /** Processes n samples of left (and right, if given) in place. */
    process(l: Float32Array, r: Float32Array | null, n?: number): void;
}
