// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// The AudioWorklet side of the web player: MTynu64 II's Synth (v2/src/synth.ts, the same as the C++ core) playing live
// MIDI from the page and whole songs, sample-accurate, on the audio thread. It runs at 32 kHz, the engine's rate; in a
// context at another rate it resamples (linear). Bundled into web/dist/worklet.js (npm run build).
import { Synth } from "../../v2/src/synth.ts";
import { installPcmPack } from "../../v2/src/pcm-pack.ts";
import { NOTE_RATE } from "../../v2/src/player.ts";

declare const sampleRate: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort; }

// AudioWorkletGlobalScope has neither atob nor (in every browser) TextDecoder: the bank and the pack header need them.
const g = globalThis as { atob?: (s: string) => string; TextDecoder?: unknown };
g.atob ??= (s: string) => {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; let out = "", bits = 0, n = 0;
  for (const c of s) { const v = A.indexOf(c); if (v < 0) continue; bits = bits << 6 | v; n += 6; if (n >= 8) { n -= 8; out += String.fromCharCode(bits >> n & 255); } }
  return out;
};
g.TextDecoder ??= class {
  decode(b: Uint8Array) {
    let s = "";
    for (let i = 0; i < b.length;) {
      const c = b[i++]!; let u = c;
      if (c >= 0xf0) { u = (c & 7) << 18 | (b[i++]! & 63) << 12 | (b[i++]! & 63) << 6 | (b[i++]! & 63); }
      else if (c >= 0xe0) { u = (c & 15) << 12 | (b[i++]! & 63) << 6 | (b[i++]! & 63); }
      else if (c >= 0xc0) { u = (c & 31) << 6 | (b[i++]! & 63); }
      s += String.fromCodePoint(u);
    }
    return s;
  }
};

/** A song as the worklet plays it: times in seconds, each with one MIDI message. */
export interface WorkletSong { times: number[]; messages: number[][]; duration: number }
export type ToWorklet =
  | { type: "pack"; bytes: ArrayBuffer }
  | { type: "midi"; data: number[] }
  | { type: "program"; channel: number; program: number }
  | { type: "set"; volume?: number; gm?: boolean; retro?: boolean; reverb?: [number, number, number] }
  | { type: "play"; song: WorkletSong; from: number; gm: boolean; reverb: [number, number, number] }
  | { type: "stop" };
export type FromWorklet =
  | { type: "ready"; credit: string }
  | { type: "error"; message: string }
  | { type: "state"; position: number; playing: boolean; programs: number[]; voices: number; reverb: [number, number, number] }
  | { type: "notes"; channels: number[] }
  | { type: "end" };

const BLOCK = 128;
class Processor extends AudioWorkletProcessor {
  private synth = new Synth(); private ready = false;
  private song: WorkletSong | null = null; private next = 0; private frame = 0; // frame: the song's position, engine samples
  private hits = new Set<number>(); private sinceState = 0; private sinceNotes = 0;
  // Resampling, when the context is not at 32 kHz: engine samples in eL/eR, read at pos.
  private step = NOTE_RATE / sampleRate; private eL = new Float32Array(BLOCK + 2); private eR = new Float32Array(BLOCK + 2); private eLen = 0; private pos = 0;

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<ToWorklet>) => this.receive(data);
  }

  private receive(m: ToWorklet) {
    const s = this.synth;
    switch (m.type) {
      case "pack":
        try { const header = installPcmPack(new Uint8Array(m.bytes)); this.ready = true; this.post({ type: "ready", credit: header.credit }); }
        catch (error) { this.post({ type: "error", message: String((error as Error)?.message ?? error) }); }
        break;
      case "midi": s.midi(m.data); this.noteHit(m.data); break;
      case "program": s.setProgram(m.channel, m.program); break;
      case "set":
        if (m.volume !== undefined) s.volume = m.volume;
        if (m.gm !== undefined) s.gmPrograms = m.gm;
        if (m.retro !== undefined) s.retro = m.retro;
        if (m.reverb) s.setReverb(...m.reverb);
        break;
      case "play": {
        // A song starts from power-on; what it sets before `from` (programs, controllers, SysEx) is applied first.
        s.reset(); s.gmPrograms = m.gm; s.setReverb(...m.reverb);
        const song = m.song; let i = 0;
        for (; i < song.times.length && song.times[i]! < m.from; i++) { const msg = song.messages[i]!, k = msg[0]! & 0xf0; if (k !== 0x90 && k !== 0x80) s.midi(msg); }
        this.song = song; this.next = i; this.frame = Math.round(m.from * NOTE_RATE); this.sinceState = 1e9;
        break;
      }
      case "stop": this.song = null; s.allSoundOff(); this.sinceState = 1e9; break;
    }
  }
  private post(m: FromWorklet) { this.port.postMessage(m); }
  private noteHit(msg: ArrayLike<number>) { if ((msg[0]! & 0xf0) === 0x90 && (msg[2] ?? 0) > 0) this.hits.add(msg[0]! & 15); }

  /** n engine samples into l/r (n <= BLOCK), playing the song's events at their sample. */
  private engine(l: Float32Array, r: Float32Array, n: number) {
    let done = 0;
    while (done < n) {
      let len = n - done; const song = this.song;
      if (song) {
        while (this.next < song.times.length && Math.round(song.times[this.next]! * NOTE_RATE) <= this.frame) { const msg = song.messages[this.next++]!; this.synth.midi(msg); this.noteHit(msg); }
        if (this.next < song.times.length) len = Math.max(1, Math.min(len, Math.round(song.times[this.next]! * NOTE_RATE) - this.frame));
      }
      this.synth.render(l.subarray(done, done + len), r.subarray(done, done + len), len);
      done += len; if (song) this.frame += len;
    }
    if (this.song && this.next >= this.song.times.length && this.frame >= this.song.duration * NOTE_RATE) { this.song = null; this.post({ type: "end" }); this.sinceState = 1e9; }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0]; if (!out || !out[0]) return true;
    const L = out[0], R = out[1] ?? out[0], n = L.length;
    if (!this.ready) return true;
    if (this.step === 1) { this.engine(L, R, n); }
    else for (let i = 0; i < n; i++) { // linear: plenty for 32 kHz to 44.1/48 kHz, the engine has little above 14 kHz
      while (Math.floor(this.pos) + 1 >= this.eLen) {
        const keep = this.eLen > 0 ? 1 : 0;
        if (keep) { this.eL[0] = this.eL[this.eLen - 1]!; this.eR[0] = this.eR[this.eLen - 1]!; this.pos -= this.eLen - 1; }
        this.engine(this.eL.subarray(keep, keep + BLOCK), this.eR.subarray(keep, keep + BLOCK), BLOCK); this.eLen = keep + BLOCK;
      }
      const k = Math.floor(this.pos), f = this.pos - k;
      L[i] = this.eL[k]! + (this.eL[k + 1]! - this.eL[k]!) * f; R[i] = this.eR[k]! + (this.eR[k + 1]! - this.eR[k]!) * f; this.pos += this.step;
    }
    this.sinceNotes += n; this.sinceState += n;
    if (this.hits.size && this.sinceNotes >= sampleRate * 0.03) { this.post({ type: "notes", channels: [...this.hits] }); this.hits.clear(); this.sinceNotes = 0; }
    if (this.sinceState >= sampleRate * 0.1) {
      this.sinceState = 0; const s = this.synth.reverbSettings;
      this.post({ type: "state", position: this.frame / NOTE_RATE, playing: this.song !== null, programs: Array.from({ length: 16 }, (_, c) => this.synth.programOf(c)), voices: this.synth.activeVoices, reverb: [s.mode, s.time, s.level] });
    }
    return true;
  }
}
registerProcessor("mtynu64", Processor);
