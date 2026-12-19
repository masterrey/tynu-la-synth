// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Plays Standard MIDI Files on MTynu64 II (synth.ts): channel 10 on the kit, program changes read as the MT-32's numbers
// (our bank is in its order) or as General MIDI (mapped to the nearest of our programs). Songs written for an MT-32 send
// its SysEx; "auto" mode uses that to choose. The MT-32 reverb SysEx is followed.
import { BANK_NAMES, TynuSynth, type WorkletSong } from "./synth.ts";

export type MidiEventType = "on" | "off" | "program" | "control" | "bend" | "sysex";
/** data: the whole message as bytes (for a SysEx, F0 ... F7). */
export interface MidiEvent { time: number; channel: number; type: MidiEventType; a: number; b: number; data: number[] }
/** mt32: the file sends Roland MT-32 SysEx (manufacturer 41h, model 16h), so it was written for an MT-32. */
export interface MidiSong { title: string; duration: number; events: MidiEvent[]; channels: number[]; mt32: boolean }
/** How program changes are read: General MIDI, MT-32 numbers, or "auto" (MT-32 when the song sends MT-32 SysEx). */
export type ProgramMode = "auto" | "gm" | "mt32";

/** Reads a Standard MIDI File (format 0, 1 or 2; ticks per quarter note). Times are in seconds. */
export function parseMidi(input: ArrayBuffer | Uint8Array): MidiSong {
  const d = input instanceof Uint8Array ? input : new Uint8Array(input);
  const be = (at: number, bytes: number) => { let v = 0; for (let i = 0; i < bytes; i++) v = v * 256 + (d[at + i] ?? 0); return v; };
  const text = (at: number, length: number) => String.fromCharCode(...d.subarray(at, at + length));
  if (d.length < 14 || text(0, 4) !== "MThd") throw new Error("This is not a MIDI file (no MThd header).");
  const format = be(8, 2), trackCount = be(10, 2), division = be(12, 2);
  if (division & 0x8000) throw new Error("MIDI files timed in SMPTE frames are not supported.");
  type Raw = { tick: number; order: number; status: number; a: number; b: number; tempo?: number; sysex?: number[] };
  const raw: Raw[] = []; let title = "", order = 0, at = 8 + be(4, 4), offset = 0, mt32 = false;
  for (let track = 0; track < trackCount && at + 8 <= d.length; track++) {
    const end = Math.min(d.length, at + 8 + be(at + 4, 4)); let p = at + 8, tick = offset, running = 0;
    const vlq = () => { let v = 0, byte: number; do { byte = d[p++] ?? 0; v = v * 128 + (byte & 0x7f); } while (byte & 0x80 && p < end); return v; };
    if (text(at, 4) === "MTrk") while (p < end) {
      tick += vlq(); if (p >= end) break;
      let status = d[p]!;
      if (status & 0x80) p++; else status = running;
      if (status === 0xff) {
        const type = d[p++]!, length = vlq();
        if (type === 0x51 && length === 3) raw.push({ tick, order: order++, status, a: 0, b: 0, tempo: be(p, 3) });
        if (type === 0x03 && !title && track === 0) title = text(p, length).trim();
        p += length; continue;
      }
      if (status === 0xf0 || status === 0xf7) { // (p += vlq() would add to the old p)
        const length = vlq(); if (status === 0xf0 && length >= 3 && d[p] === 0x41 && d[p + 2] === 0x16) mt32 = true;
        if (status === 0xf0) raw.push({ tick, order: order++, status, a: 0, b: 0, sysex: [0xf0, ...d.subarray(p, Math.min(end, p + length))] });
        p += length; continue;
      }
      if (status < 0x80) { p++; continue; } // data byte with no running status: skip it
      running = status; const kind = status & 0xf0, a = d[p++] ?? 0, b = kind === 0xc0 || kind === 0xd0 ? 0 : d[p++] ?? 0;
      raw.push({ tick, order: order++, status, a, b });
    }
    if (format === 2) offset = tick; // format 2: the tracks play one after another
    at = end;
  }
  raw.sort((x, y) => x.tick - y.tick || x.order - y.order);
  const events: MidiEvent[] = []; const used = new Set<number>(); let tempo = 500000, last = 0, seconds = 0;
  for (const e of raw) {
    seconds += (e.tick - last) * tempo / 1e6 / division; last = e.tick;
    if (e.tempo !== undefined) { tempo = e.tempo; continue; }
    if (e.sysex) { const data = e.sysex[e.sysex.length - 1] === 0xf7 ? e.sysex : [...e.sysex, 0xf7]; events.push({ time: seconds, channel: 0, type: "sysex", a: 0, b: 0, data }); continue; }
    const channel = e.status & 15, kind = e.status & 0xf0;
    const type: MidiEventType | undefined = kind === 0x90 && e.b > 0 ? "on" : kind === 0x80 || kind === 0x90 ? "off" : kind === 0xc0 ? "program" : kind === 0xb0 ? "control" : kind === 0xe0 ? "bend" : undefined;
    if (!type) continue;
    if (type === "on") used.add(channel);
    events.push({ time: seconds, channel, type, a: e.a, b: e.b, data: kind === 0xc0 ? [e.status, e.a] : [e.status, e.a, e.b] });
  }
  return { title, duration: seconds, events, channels: [...used].sort((x, y) => x - y), mt32 };
}

/** The name of what a channel plays: its program, or the kit on channel 10. */
export const channelSound = (channel: number, program: number) => channel === 9 ? "Drum kit" : BANK_NAMES[program] ?? `Program ${program + 1}`;

/** Plays a MidiSong on a TynuSynth; the worklet times every event to the sample. */
export class MidiPlayer {
  /** How program changes are read (see ProgramMode); takes effect at the next play(). */
  mode: ProgramMode = "auto";
  /** Called with a channel and what it plays whenever it starts a note (for meters and labels). */
  onNote?: (channel: number, sound: string) => void;
  /** Called when the song ends by itself. */
  onEnd?: () => void;
  #song?: MidiSong; #mt32 = false; #from = 0; #started = 0; #worklet?: WorkletSong;

  constructor(readonly synth: TynuSynth) {
    synth.onNotes = channels => { for (const c of channels) this.onNote?.(c, channelSound(c, synth.state.programs[c] ?? 0)); };
    synth.onEnd = () => this.onEnd?.();
  }
  get song() { return this.#song; }
  get playing() { return this.synth.state.playing; }
  /** True while the song plays in MT-32 mode. */
  get mt32() { return this.#mt32; }
  /** Seconds into the song (smooth: the worklet reports about every 100 ms, the clock fills in between). */
  get position() {
    if (!this.#song) return 0;
    if (!this.playing) return Math.min(this.#song.duration, this.synth.state.position);
    return Math.min(this.#song.duration, this.#from + Math.max(0, this.synth.context.currentTime - this.#started));
  }
  /** What each channel of the song plays now. */
  sounds(): Map<number, string> {
    const map = new Map<number, string>(); for (const c of this.#song?.channels ?? []) map.set(c, channelSound(c, this.synth.state.programs[c] ?? 0)); return map;
  }

  /** Starts the song from a time in seconds. Program and controller changes before that time are applied first. */
  async play(song: MidiSong, from = 0) {
    await this.synth.context.resume();
    if (song !== this.#song || !this.#worklet) this.#worklet = { times: song.events.map(e => e.time), messages: song.events.map(e => e.data), duration: song.duration + 3 };
    this.#song = song; this.#mt32 = this.mode === "mt32" || (this.mode === "auto" && song.mt32);
    this.#from = from; this.#started = this.synth.context.currentTime;
    this.synth.playSong(this.#worklet, from, !this.#mt32);
  }
  stop() { this.synth.stopSong(); }
}
