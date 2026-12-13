// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Plays Standard MIDI Files (General MIDI) on MTynu64: one LaSynth per channel, channel 10 on the drum kit, each GM
// program mapped to the nearest MTynu64 timbre (data/programs.json, the same maps as tools/render-midi.cpp). MT-32 mode
// reads program changes as the Roland MT-32's own 128 preset tones, for the music of old PC games.
import { GM_PROGRAMS, MT32_PROGRAMS } from "./programs.js";
import { LaSynth } from "./synth.js";
export { GM_PROGRAMS, MT32_PROGRAMS };
/** The MTynu64 timbre for a General MIDI program, 0-127. */
export function gmTimbre(program) { return GM_PROGRAMS[program & 127]; }
/** The MTynu64 timbre for an MT-32 preset tone, 0-127. */
export function mt32Timbre(program) { return MT32_PROGRAMS[program & 127]; }
/** Reads a Standard MIDI File (format 0, 1 or 2; ticks per quarter note). Times are in seconds. */
export function parseMidi(input) {
    const d = input instanceof Uint8Array ? input : new Uint8Array(input);
    const be = (at, bytes) => { let v = 0; for (let i = 0; i < bytes; i++)
        v = v * 256 + (d[at + i] ?? 0); return v; };
    const text = (at, length) => String.fromCharCode(...d.subarray(at, at + length));
    if (d.length < 14 || text(0, 4) !== "MThd")
        throw new Error("This is not a MIDI file (no MThd header).");
    const format = be(8, 2), trackCount = be(10, 2), division = be(12, 2);
    if (division & 0x8000)
        throw new Error("MIDI files timed in SMPTE frames are not supported.");
    const raw = [];
    let title = "", order = 0, at = 8 + be(4, 4), offset = 0, mt32 = false;
    for (let track = 0; track < trackCount && at + 8 <= d.length; track++) {
        const end = Math.min(d.length, at + 8 + be(at + 4, 4));
        let p = at + 8, tick = offset, running = 0;
        const vlq = () => { let v = 0, byte; do {
            byte = d[p++] ?? 0;
            v = v * 128 + (byte & 0x7f);
        } while (byte & 0x80 && p < end); return v; };
        if (text(at, 4) === "MTrk")
            while (p < end) {
                tick += vlq();
                if (p >= end)
                    break;
                let status = d[p];
                if (status & 0x80)
                    p++;
                else
                    status = running;
                if (status === 0xff) {
                    const type = d[p++], length = vlq();
                    if (type === 0x51 && length === 3)
                        raw.push({ tick, order: order++, status, a: 0, b: 0, tempo: be(p, 3) });
                    if (type === 0x03 && !title && track === 0)
                        title = text(p, length).trim();
                    p += length;
                    continue;
                }
                if (status === 0xf0 || status === 0xf7) { // (p += vlq() would add to the old p)
                    const length = vlq();
                    if (status === 0xf0 && length >= 3 && d[p] === 0x41 && d[p + 2] === 0x16)
                        mt32 = true;
                    p += length;
                    continue;
                }
                if (status < 0x80) {
                    p++;
                    continue;
                } // data byte with no running status: skip it
                running = status;
                const kind = status & 0xf0, a = d[p++] ?? 0, b = kind === 0xc0 || kind === 0xd0 ? 0 : d[p++] ?? 0;
                raw.push({ tick, order: order++, status, a, b });
            }
        if (format === 2)
            offset = tick; // format 2: the tracks play one after another
        at = end;
    }
    raw.sort((x, y) => x.tick - y.tick || x.order - y.order);
    const events = [];
    const used = new Set();
    let tempo = 500000, last = 0, seconds = 0;
    for (const e of raw) {
        seconds += (e.tick - last) * tempo / 1e6 / division;
        last = e.tick;
        if (e.tempo !== undefined) {
            tempo = e.tempo;
            continue;
        }
        const channel = e.status & 15, kind = e.status & 0xf0;
        const type = kind === 0x90 && e.b > 0 ? "on" : kind === 0x80 || kind === 0x90 ? "off" : kind === 0xc0 ? "program" : kind === 0xb0 ? "control" : kind === 0xe0 ? "bend" : undefined;
        if (!type)
            continue;
        if (type === "on")
            used.add(channel);
        events.push({ time: seconds, channel, type, a: e.a, b: e.b });
    }
    return { title, duration: seconds, events, channels: [...used].sort((x, y) => x - y), mt32 };
}
/** Plays a MidiSong live, scheduling a little ahead on the audio clock. */
export class MidiPlayer {
    bank;
    context;
    output;
    /** Called with the channel and its timbre whenever a channel starts a note (for meters and labels). */
    onNote;
    /** Called when the song ends by itself. */
    onEnd;
    /** How program changes are read (see ProgramMode); takes effect at the next play(). */
    mode = "auto";
    #mt32 = false;
    #channels = new Map();
    #song;
    #index = 0;
    #start = 0;
    #timer;
    #from = 0;
    constructor(bank, context, destination = context.destination) {
        this.bank = bank;
        this.context = context;
        this.output = context.createGain();
        this.output.gain.value = 0.8;
        this.output.connect(destination);
    }
    get playing() { return this.#timer !== undefined; }
    /** Seconds into the song. */
    get position() { return this.#song ? Math.min(this.#song.duration, Math.max(0, this.context.currentTime - this.#start)) : 0; }
    get song() { return this.#song; }
    /** True while the song plays in MT-32 mode. */
    get mt32() { return this.#mt32; }
    /** The timbre a program plays in the current mode. */
    timbreFor(program) { return this.#mt32 ? mt32Timbre(program) : gmTimbre(program); }
    /** The timbre each channel is playing now. */
    timbres() { const map = new Map(); for (const [n, c] of this.#channels)
        map.set(n, n === 9 ? "drums-mt" : this.timbreFor(c.program)); return map; }
    /** Starts the song from a time in seconds. Program and controller changes before that time are applied first. */
    async play(song, from = 0) {
        this.stop();
        await this.context.resume();
        this.#song = song;
        this.#from = from;
        this.#mt32 = this.mode === "mt32" || (this.mode === "auto" && song.mt32);
        // A new song (or mode) starts every channel back on program 0.
        for (const [n, c] of this.#channels) {
            c.program = 0;
            if (n !== 9)
                c.synth.select(this.timbreFor(0));
        }
        this.#start = this.context.currentTime + 0.12 - from;
        this.#index = 0;
        for (; this.#index < song.events.length && song.events[this.#index].time < from; this.#index++) {
            const e = song.events[this.#index];
            if (e.type === "program" || e.type === "control")
                this.#apply(e, this.context.currentTime, true);
        }
        this.#timer = setInterval(() => this.#pump(), 25);
        this.#pump();
    }
    stop() {
        if (this.#timer !== undefined)
            clearInterval(this.#timer);
        this.#timer = undefined;
        for (const c of this.#channels.values()) {
            c.synth.panic();
            c.synth.output.disconnect();
            c.panner.disconnect();
        }
        this.#channels.clear();
    }
    #channel(n) {
        let c = this.#channels.get(n);
        if (!c) {
            const synth = new LaSynth(this.bank, this.context), panner = this.context.createStereoPanner();
            synth.output.disconnect();
            synth.output.connect(panner);
            panner.connect(this.output);
            synth.select(n === 9 ? "drums-mt" : this.timbreFor(0));
            c = { synth, panner, volume: 100 / 127, expression: 1, pedal: false, held: new Set(), sustained: new Set(), program: 0, bendRange: 2, rpn: -1 };
            this.#gain(c, this.context.currentTime);
            this.#channels.set(n, c);
        }
        return c;
    }
    // Each synth's output gain is 0.6 by default: CC7 volume and CC11 expression scale it (squared, as GM suggests).
    #gain(c, at) { c.synth.output.gain.setValueAtTime(0.6 * (c.volume * c.expression) ** 2 * 1.6, at); }
    #pump() {
        const song = this.#song;
        if (!song)
            return;
        const horizon = this.context.currentTime + 0.3;
        while (this.#index < song.events.length) {
            const e = song.events[this.#index], at = this.#start + e.time;
            if (at > horizon)
                break;
            this.#index++;
            this.#apply(e, Math.max(at, this.context.currentTime), false);
        }
        if (this.#index >= song.events.length && this.context.currentTime > this.#start + song.duration + 3) {
            this.stop();
            this.onEnd?.();
        }
    }
    #apply(e, at, silent) {
        const c = this.#channel(e.channel), delay = Math.max(0, (at - this.context.currentTime) * 1000);
        switch (e.type) {
            case "on":
                c.sustained.delete(e.a);
                c.held.add(e.a);
                c.synth.noteOn(e.a, e.b / 127, at);
                if (this.onNote) {
                    const timbre = e.channel === 9 ? "drums-mt" : this.timbreFor(c.program);
                    setTimeout(() => this.onNote?.(e.channel, timbre), delay);
                }
                break;
            case "off":
                c.held.delete(e.a);
                if (c.pedal)
                    c.sustained.add(e.a);
                else
                    c.synth.noteOff(e.a, at);
                break;
            case "program":
                if (e.channel !== 9) {
                    c.program = e.a;
                    c.synth.select(this.timbreFor(e.a));
                }
                break;
            case "bend": {
                const semitones = ((e.b << 7 | e.a) - 8192) / 8192 * c.bendRange;
                if (silent)
                    c.synth.bend(semitones);
                else
                    setTimeout(() => c.synth.bend(semitones), delay);
                break;
            }
            case "control":
                if (e.a === 7) {
                    c.volume = e.b / 127;
                    this.#gain(c, at);
                }
                else if (e.a === 11) {
                    c.expression = e.b / 127;
                    this.#gain(c, at);
                }
                else if (e.a === 10)
                    c.panner.pan.setValueAtTime((e.b - 64) / 64, at);
                else if (e.a === 64) {
                    c.pedal = e.b >= 64;
                    if (!c.pedal) {
                        for (const note of c.sustained)
                            c.synth.noteOff(note, at);
                        c.sustained.clear();
                    }
                }
                else if (e.a === 101 || e.a === 100)
                    c.rpn = e.a === 101 ? (e.b << 7) | (c.rpn & 127) : (c.rpn & ~127) | e.b;
                else if (e.a === 6 && c.rpn === 0)
                    c.bendRange = e.b; // RPN 0: pitch bend range in semitones
                else if (e.a === 120 || e.a === 123) {
                    if (!silent) {
                        for (const note of [...c.held, ...c.sustained])
                            c.synth.noteOff(note, at);
                        c.held.clear();
                        c.sustained.clear();
                    }
                }
                else if (e.a === 121) {
                    c.volume = 100 / 127;
                    c.expression = 1;
                    c.pedal = false;
                    c.bendRange = 2;
                    this.#gain(c, at);
                }
                break;
        }
    }
}
