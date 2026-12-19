// SPDX-License-Identifier: Apache-2.0
/**
 * A 16-part MIDI synth on MTynu64 II, the same as core/mtynu64.hpp's Synth (tests/check-voices.ts compares them): each
 * channel plays a program of our bank (MIDI program change; the MT-32's numbering, or General MIDI with gmPrograms),
 * channel 10 plays the kit. Volume (CC 7), expression (CC 11), pan (CC 10; on the MT-32 127 is left), sustain (CC 64),
 * pitch bend and its range (RPN 0), all-notes-off, and the MT-32 reverb SysEx. Up to 32 notes.
 * It runs at the engine's rate, 32 kHz (NOTE_RATE): a host resamples, or plays it in a 32 kHz AudioContext.
 * installPcmPack() (pcm-pack.ts) before the first note.
 */
import { NoteVoice } from "./voice.ts";
import { drum, program, NOTE_RATE } from "./player.ts";
import { PAN_CENTER, PART_PAN_DEFAULT, panFromCc } from "./mix.ts";
import { LaReverb, REVERB_DEFAULT, reverbSysex } from "./reverb.ts";
import { OutputStage } from "./output.ts";
import { GM_PROGRAM } from "./gm-map.ts";

interface Part { program: number; volume: number; expression: number; pan: number; rpnMsb: number; rpnLsb: number; wheel: number; range: number; sustain: boolean }
interface Voice { note: NoteVoice; ch: number; key: number; keyDown: boolean; sustained: boolean; released: boolean; reverb: boolean; gain: number; order: number }
const newPart = (pan: number): Part => ({ program: 0, volume: 100, expression: 127, pan, rpnMsb: 127, rpnLsb: 127, wheel: 0, range: -1, sustain: false });
const partGain = (p: Part) => { const v = p.volume / 100, e = p.expression / 127; return v * v * e * e; };
const BLOCK = 64;

export class Synth {
  /** Master gain. */
  volume = 1;
  /** Read program changes as General MIDI programs (mapped to the nearest of our programs, gm-map.ts). */
  gmPrograms = false;
  /** Bend range in semitones for channels whose RPN 0 has not set one. */
  bendRange = 2;
  maxVoices = 32;
  private parts: Part[] = []; private voices: Voice[] = []; private order = 0;
  private reverb = new LaReverb(NOTE_RATE); private reverbNow: { mode: number; time: number; level: number } = { ...REVERB_DEFAULT };
  private output = new OutputStage(NOTE_RATE);
  private tmpL = new Float32Array(BLOCK); private tmpR = new Float32Array(BLOCK); private send = new Float32Array(BLOCK);
  constructor() { this.reset(); }

  setReverb(mode: number, time: number, level: number) { this.reverb.set(mode, time, level); this.reverbNow = { mode: Math.max(0, Math.min(3, mode | 0)), time: Math.max(0, Math.min(7, time | 0)), level: Math.max(0, Math.min(7, level | 0)) }; }
  get reverbSettings() { return { ...this.reverbNow }; }
  get retro() { return this.output.retro; }
  set retro(on: boolean) { this.output.retro = on; }

  /** Every channel back to power-on (program 0, controllers, pans) and all notes off at once. */
  reset() { this.parts = Array.from({ length: 16 }, (_, c) => newPart(c < 8 ? PART_PAN_DEFAULT[c]! : PAN_CENTER)); this.voices = []; }
  /** The program of every melodic channel (a host's program selector; a MIDI program change still sets one channel). */
  setProgramAll(p: number) { for (let c = 0; c < 16; c++) if (c !== 9) this.parts[c]!.program = Math.max(0, Math.min(127, p | 0)); }
  /** One channel's program, our numbering, whatever gmPrograms says. */
  setProgram(ch: number, p: number) { ch &= 15; if (ch !== 9) this.parts[ch]!.program = Math.max(0, Math.min(127, p | 0)); }
  programOf(ch: number) { return this.parts[ch & 15]!.program; }
  get activeVoices() { return this.voices.length; }

  noteOn(ch: number, key: number, vel: number) {
    ch &= 15; if (vel <= 0) { this.noteOff(ch, key); return; }
    for (const v of this.voices) if (v.ch === ch && v.key === key && v.keyDown) { v.keyDown = false; v.released = true; v.note.release(); }
    let v: Voice;
    if (ch === 9) {
      const d = drum(key); if (!d) return;
      const note = new NoteVoice(d.timbre, key, Math.min(127, vel), NOTE_RATE); note.pan = d.pan;
      v = { note, ch, key, keyDown: true, sustained: false, released: false, reverb: d.reverb, gain: d.gain, order: this.order++ };
    } else {
      const note = new NoteVoice(program(this.parts[ch]!.program), key, Math.min(127, vel), NOTE_RATE); note.pan = this.parts[ch]!.pan; note.bend = this.bendOf(ch);
      v = { note, ch, key, keyDown: true, sustained: false, released: false, reverb: true, gain: 1, order: this.order++ };
    }
    if (this.voices.length >= this.maxVoices) this.steal();
    this.voices.push(v);
  }
  noteOff(ch: number, key: number) {
    ch &= 15;
    for (const v of this.voices) if (v.ch === ch && v.key === key && v.keyDown) { v.keyDown = false; if (this.parts[ch]!.sustain) v.sustained = true; else { v.released = true; v.note.release(); } }
  }
  programChange(ch: number, p: number) { ch &= 15; if (ch === 9) return; p &= 127; this.parts[ch]!.program = this.gmPrograms ? GM_PROGRAM[p]! : p; }
  /** Pitch bend, 14 bits (8192 is the middle). */
  pitchBend(ch: number, value: number) { ch &= 15; this.parts[ch]!.wheel = (Math.max(0, Math.min(16383, value)) - 8192) / 8192; this.applyBend(ch); }
  controlChange(ch: number, cc: number, value: number) {
    ch &= 15; const p = this.parts[ch]!; value &= 127;
    switch (cc) {
      case 7: p.volume = value; break;
      case 11: p.expression = value; break;
      case 10: p.pan = panFromCc(value); break;
      case 64: p.sustain = value >= 64; if (!p.sustain) for (const v of this.voices) if (v.ch === ch && v.sustained) { v.sustained = false; v.released = true; v.note.release(); } break;
      case 101: p.rpnMsb = value; break;
      case 100: p.rpnLsb = value; break;
      case 6: if (p.rpnMsb === 0 && p.rpnLsb === 0) { p.range = value; this.applyBend(ch); } break;
      case 120: this.voices = this.voices.filter(v => v.ch !== ch); break;
      case 121: p.expression = 127; p.wheel = 0; p.sustain = false; p.rpnMsb = p.rpnLsb = 127; this.applyBend(ch); this.controlChange(ch, 64, 0); break;
      case 123: for (const v of this.voices) if (v.ch === ch && (v.keyDown || v.sustained)) { v.keyDown = v.sustained = false; v.released = true; v.note.release(); } break;
    }
  }
  allSoundOff() { this.voices = []; }
  /** One MIDI message: a channel message (status byte first) or a SysEx (F0 ... F7; the MT-32 reverb settings). */
  midi(m: ArrayLike<number>) {
    if (!m.length) return;
    if (m[0] === 0xf0) { const s = reverbSysex(m, this.reverbNow); if (s) this.setReverb(s.mode, s.time, s.level); return; }
    const status = m[0]! & 0xf0, ch = m[0]! & 15, a = m.length > 1 ? m[1]! & 127 : 0, b = m.length > 2 ? m[2]! & 127 : 0;
    switch (status) {
      case 0x90: this.noteOn(ch, a, b); break;
      case 0x80: this.noteOff(ch, a); break;
      case 0xb0: this.controlChange(ch, a, b); break;
      case 0xc0: this.programChange(ch, a); break;
      case 0xe0: this.pitchBend(ch, a | b << 7); break;
    }
  }

  /** Renders n stereo samples at 32 kHz into left and right (it overwrites): the notes, the reverb on what they send
   *  (the middle of the mix), the output stage. */
  render(left: Float32Array, right: Float32Array, n = left.length) {
    const tl = this.tmpL, tr = this.tmpR, send = this.send;
    for (let at = 0; at < n; at += BLOCK) {
      const len = Math.min(BLOCK, n - at), l = left.subarray(at, at + len), r = right.subarray(at, at + len);
      l.fill(0); r.fill(0); send.fill(0);
      for (let i = 0; i < this.voices.length;) {
        const v = this.voices[i]!; v.note.render(tl, 0, len, tr);
        const g = v.gain * partGain(this.parts[v.ch]!) * this.volume;
        for (let s = 0; s < len; s++) { const a = tl[s]! * g, b = tr[s]! * g; l[s] = l[s]! + a; r[s] = r[s]! + b; if (v.reverb) send[s] = send[s]! + (a + b) * 0.5; }
        if (v.note.done) this.voices.splice(i, 1); else i++;
      }
      this.reverb.process(send, l, r, len); this.output.process(l, r, len);
    }
  }

  private bendOf(ch: number) { const p = this.parts[ch]!; return p.wheel * (p.range >= 0 ? p.range : this.bendRange); }
  private applyBend(ch: number) { if (ch === 9) return; const b = this.bendOf(ch); for (const v of this.voices) if (v.ch === ch) v.note.bend = b; }
  private steal() {
    let best = -1;
    for (let i = 0; i < this.voices.length; i++) if (this.voices[i]!.released && (best < 0 || this.voices[i]!.order < this.voices[best]!.order)) best = i;
    if (best < 0) for (let i = 0; i < this.voices.length; i++) if (best < 0 || this.voices[i]!.order < this.voices[best]!.order) best = i;
    if (best >= 0) this.voices.splice(best, 1);
  }
}
