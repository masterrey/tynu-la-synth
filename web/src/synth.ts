// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II in the browser: a 16-channel MIDI synth in an AudioWorklet (worklet.ts), the same engine as the C++ core
// and the plugin. The page sends it MIDI; the worklet plays it at 32 kHz, the engine's rate. The PCM sample pack
// (v2/pack/mtynu64-pcm.bin, about 0.9 MB, GeneralUser GS samples) is fetched once, when the synth is created.
import { BANK_NAMES } from "../../v2/src/bank-names.ts";
import { GM_PROGRAM } from "../../v2/src/gm-map.ts";
import type { FromWorklet, ToWorklet, WorkletSong } from "./worklet.ts";
export { BANK_NAMES, GM_PROGRAM };
export type { WorkletSong };

/** The bank's families: the first program of each, in the MT-32's order. */
export const FAMILIES: readonly { first: number; name: string }[] = [
  { first: 0, name: "Keys" }, { first: 24, name: "Synth" }, { first: 48, name: "Strings" }, { first: 64, name: "Bass" },
  { first: 72, name: "Wind" }, { first: 88, name: "Brass" }, { first: 96, name: "Mallets" }, { first: 112, name: "Perc & FX" },
];
/** The family (index into FAMILIES) of a program. */
export const familyOf = (program: number) => FAMILIES.reduce((f, x, i) => program >= x.first ? i : f, 0);
/** The MT-32's reverb modes. */
export const REVERB_MODES = ["Room", "Hall", "Plate", "Tap delay"] as const;
/** The engine's rate: a context at this rate plays the worklet's output as it is. */
export const SYNTH_RATE = 32000;

export interface TynuSynthOptions {
  /** The worklet module; by default web/dist/worklet.js, next to this file. */
  worklet?: string | URL;
  /** The sample pack (a URL, or its bytes); by default v2/pack/mtynu64-pcm.bin from this file's place in the repository. */
  pack?: string | URL | ArrayBuffer;
}

/** The synth's state, as the worklet last reported it (about every 100 ms). */
export interface SynthState { position: number; playing: boolean; programs: number[]; voices: number; reverb: [number, number, number] }

export class TynuSynth {
  /** Its output: connected to the context's destination; its gain is the master volume. */
  readonly output: GainNode;
  /** Called with the channels (0-15) that started a note, about every 30 ms. */
  onNotes?: (channels: number[]) => void;
  /** Called when a song plays to its end. */
  onEnd?: () => void;
  /** The last state the worklet sent. */
  state: SynthState = { position: 0, playing: false, programs: new Array(16).fill(0), voices: 0, reverb: [0, 5, 3] };
  #reverb: [number, number, number] = [0, 5, 3]; #retro = false; #gm = false;

  private constructor(readonly context: AudioContext, readonly node: AudioWorkletNode, readonly credit: string) {
    this.output = context.createGain(); node.connect(this.output); this.output.connect(context.destination);
    node.port.onmessage = ({ data }: MessageEvent<FromWorklet>) => {
      if (data.type === "notes") this.onNotes?.(data.channels);
      else if (data.type === "state") this.state = { position: data.position, playing: data.playing, programs: data.programs, voices: data.voices, reverb: data.reverb };
      else if (data.type === "end") { this.state = { ...this.state, playing: false }; this.onEnd?.(); }
    };
  }

  /**
   * Makes the synth: loads the worklet and the sample pack. With no context it makes one at 32 kHz (the browser
   * resamples to the device); a context at another rate works too (the worklet resamples).
   */
  static async create(context?: AudioContext, options: TynuSynthOptions = {}): Promise<TynuSynth> {
    const ctx = context ?? new AudioContext({ sampleRate: SYNTH_RATE, latencyHint: "interactive" });
    const packing = options.pack instanceof ArrayBuffer ? Promise.resolve(options.pack)
      : fetch(options.pack ?? new URL("../../v2/pack/mtynu64-pcm.bin", import.meta.url)).then(r => { if (!r.ok) throw new Error(`sample pack: ${r.status} ${r.statusText}`); return r.arrayBuffer(); });
    await ctx.audioWorklet.addModule(options.worklet ?? new URL("./worklet.js", import.meta.url));
    const node = new AudioWorkletNode(ctx, "mtynu64", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    const bytes = await packing;
    const credit = await new Promise<string>((resolve, reject) => {
      node.port.onmessage = ({ data }: MessageEvent<FromWorklet>) => { if (data.type === "ready") resolve(data.credit); else if (data.type === "error") reject(new Error(data.message)); };
      TynuSynth.send(node, { type: "pack", bytes }, [bytes]);
    });
    return new TynuSynth(ctx, node, credit);
  }
  private static send(node: AudioWorkletNode, m: ToWorklet, transfer: Transferable[] = []) { node.port.postMessage(m, transfer); }
  #send(m: ToWorklet) { TynuSynth.send(this.node, m); }

  /** Velocity 1-127. Channel 10 (index 9) plays the kit. */
  noteOn(channel: number, key: number, velocity = 100) { this.midi([0x90 | (channel & 15), key & 127, Math.max(1, Math.min(127, Math.round(velocity)))]); }
  noteOff(channel: number, key: number) { this.midi([0x80 | (channel & 15), key & 127, 0]); }
  /** A MIDI program change: MT-32 numbering, or General MIDI while gmPrograms is on. */
  programChange(channel: number, program: number) { this.midi([0xc0 | (channel & 15), program & 127]); }
  /** One of our programs on a channel, whatever gmPrograms says. */
  setProgram(channel: number, program: number) { this.#send({ type: "program", channel, program }); }
  controlChange(channel: number, controller: number, value: number) { this.midi([0xb0 | (channel & 15), controller & 127, value & 127]); }
  /** Pitch bend, -1..1 of the channel's range (2 semitones unless RPN 0 sets it). */
  pitchBend(channel: number, amount: number) { const v = Math.round(8192 + Math.max(-1, Math.min(1, amount)) * 8191); this.midi([0xe0 | (channel & 15), v & 127, v >> 7]); }
  /** Any MIDI message: channel messages, or a SysEx (F0 ... F7; the MT-32 reverb settings are followed). */
  midi(data: ArrayLike<number>) { this.#send({ type: "midi", data: Array.from(data) }); }
  /** All notes off at once. */
  panic() { for (let c = 0; c < 16; c++) this.controlChange(c, 120, 0); }

  /** Master volume (a gain; 1 is the engine's level). */
  get volume() { return this.output.gain.value; }
  set volume(v: number) { this.output.gain.value = v; }
  /** Read program changes as General MIDI (mapped to the nearest of our programs). */
  get gmPrograms() { return this.#gm; }
  set gmPrograms(on: boolean) { this.#gm = on; this.#send({ type: "set", gm: on }); }
  /** The "machine" output stage of version 1 (two lowpasses at 13.5 kHz, 11-bit steps). */
  get retro() { return this.#retro; }
  set retro(on: boolean) { this.#retro = on; this.#send({ type: "set", retro: on }); }
  /** Reverb mode (0-3, REVERB_MODES), time (0-7) and level (0-7), as on the MT-32. A song's SysEx changes it too. */
  setReverb(mode: number, time: number, level: number) { this.#reverb = [mode, time, level]; this.#send({ type: "set", reverb: this.#reverb }); }
  get reverb(): [number, number, number] { return [...this.#reverb]; }

  /** Plays a song from `from` seconds: every channel back to power-on, then what the song sets before that time. */
  playSong(song: WorkletSong, from = 0, gm = this.#gm) {
    this.#gm = gm; this.state = { ...this.state, playing: true, position: from };
    this.#send({ type: "play", song, from, gm, reverb: this.#reverb });
  }
  stopSong() { this.state = { ...this.state, playing: false }; this.#send({ type: "stop" }); }
}
