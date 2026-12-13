// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Writes the example songs as General MIDI files in demo/songs/, plus demo/songs/index.json for the web demo:
//   node tools/make-songs.mjs
// One song ("Castle Gate") is written for an MT-32 instead: MT-32 program numbers, and the SysEx a game sent to the
// module's display, which is how players recognize such files (web demo: Auto mode).
// The originals are free to use like the rest of the repository. The classics are arrangements of public-domain
// works (the composers died long ago); the arrangements here are original and under the same license.
import { mkdirSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url), ppq = 480;
mkdirSync(new URL("demo/songs/", root), { recursive: true });

// ---- Notation: "C#4:1.5" is C#4 for 1.5 beats; a note without a length keeps the previous one; "r" rests; "|" is a bar line.
const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name); if (!m) throw new Error(`bad note ${name}`);
  return 12 * (+m[3] + 1) + PITCH[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}
const QUALITY = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], m7b5: [0, 3, 6, 10], sus4: [0, 5, 7], dim7: [0, 3, 6, 9] };
/** Chord tones of "F#m7" etc., the root at or above `low`. */
export function chord(symbol, low = 52) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(symbol); const steps = QUALITY[m[3]]; if (!steps) throw new Error(`bad chord ${symbol}`);
  let r = PITCH[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0); while (r < low) r += 12; while (r >= low + 12) r -= 12;
  return steps.map(s => r + s);
}
const rootOf = (symbol, low) => chord(symbol, low)[0];

class Song {
  constructor(file, meta, { bpm, meter = 4, channels }) { Object.assign(this, { file, meta, meter, channels, notes: [], tempos: [[0, bpm]] }); }
  note(beat, channel, pitch, length, velocity = 96) { this.notes.push([beat, channel, pitch, length, velocity]); }
  /** Plays a melody string from a beat; returns the beat after it. */
  line(beat, channel, text, { velocity = 96, legato = 0.92, transpose = 0, accent = 0 } = {}) {
    let length = 1;
    for (const token of text.split(/\s+/).filter(t => t && t !== "|")) {
      const [name, l] = token.split(":"); if (l) length = +l;
      if (name !== "r") for (const n of name.split("+")) this.note(beat, channel, midi(n) + transpose, length * legato, Math.min(127, velocity + (beat % this.meter === 0 ? accent : 0)));
      beat += length;
    }
    return beat;
  }
  tempo(beat, bpm) { this.tempos.push([beat, bpm]); }
  /** Standard MIDI File, format 1: a tempo track, then one track per channel. */
  write() {
    const vlq = v => { const b = [v & 0x7f]; while ((v >>= 7)) b.unshift((v & 0x7f) | 0x80); return b; };
    const chunk = (id, body) => [...Buffer.from(id), ...[24, 16, 8, 0].map(s => (body.length >>> s) & 255), ...body];
    const text = (type, value) => [0xff, type, ...vlq(Buffer.byteLength(value)), ...Buffer.from(value)];
    const timed = events => { events.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const out = []; let last = 0; for (const [tick, , bytes] of events) { out.push(...vlq(tick - last), ...bytes); last = tick; } return out; };
    const conductor = [[0, 0, text(0x03, this.meta.title)], [0, 0, [0xff, 0x58, 4, this.meter, 2, 24, 8]]];
    if (this.meta.mt32) {
      // Roland DT1 to the MT-32 display (address 20 00 00): up to 20 characters, then the Roland checksum.
      const body = [0x20, 0, 0, ...Buffer.from(this.meta.title.slice(0, 20).padEnd(20), "ascii")];
      const sum = (128 - body.reduce((a, b) => a + b, 0) % 128) % 128, data = [0x41, 0x10, 0x16, 0x12, ...body, sum, 0xf7];
      conductor.push([0, 0, [0xf0, ...vlq(data.length), ...data]]);
    }
    for (const [beat, bpm] of this.tempos) conductor.push([Math.round(beat * ppq), 1, [0xff, 0x51, 3, ...[16, 8, 0].map(s => (Math.round(60e6 / bpm) >>> s) & 255)]]);
    const tracks = [chunk("MTrk", [...timed(conductor), 0, 0xff, 0x2f, 0])];
    for (const [channel, { program, name, volume = 100, pan = 64 }] of Object.entries(this.channels)) {
      const c = +channel, events = [[0, 0, text(0x03, name)], [0, 0, [0xb0 | c, 7, volume]], [0, 0, [0xb0 | c, 10, pan]]];
      if (c !== 9) events.push([0, 0, [0xc0 | c, program]]);
      for (const [beat, ch, pitch, length, velocity] of this.notes) if (ch === c) {
        events.push([Math.round(beat * ppq), 2, [0x90 | c, pitch, velocity]], [Math.round((beat + length) * ppq), 1, [0x80 | c, pitch, 0]]);
      }
      tracks.push(chunk("MTrk", [...timed(events), 0, 0xff, 0x2f, 0]));
    }
    const header = chunk("MThd", [0, 1, 0, tracks.length, (ppq >> 8) & 255, ppq & 255]);
    writeFileSync(new URL(`demo/songs/${this.file}`, root), Buffer.from([...header, ...tracks.flat()]));
    const end = Math.max(...this.notes.map(([b, , , l]) => b + l));
    let seconds = 0; for (let i = 0; i < this.tempos.length; i++) { const [b, bpm] = this.tempos[i], next = Math.min(end, this.tempos[i + 1]?.[0] ?? end); if (next > b) seconds += (next - b) * 60 / bpm; }
    console.log(`${this.file}: ${this.notes.length} notes, ${seconds.toFixed(0)} s`);
    return { file: this.file, ...this.meta, seconds: Math.round(seconds) };
  }
}
// Accompaniment helpers: chords as [symbol, beats] lists.
function pads(song, beat, channel, chords, { low = 55, velocity = 70 } = {}) { for (const [c, l] of chords) { for (const p of chord(c, low)) song.note(beat, channel, p, l * 0.98, velocity); beat += l; } return beat; }
function bars(symbols, beats) { return symbols.map(s => [s, beats]); }

const songs = [];
songs.push({ file: "amber-road.mid", title: "Amber Road", by: "Tynu", kind: "original", note: "Strings, bells, brass, choir, timpani and drums.", seconds: 52, path: "demo/amber-road.mid" });

// ======================================================================= Originals
{ // Castle Gate: a fanfare written for the MT-32 (its program numbers), as an old adventure game would ship it.
  const s = new Song("castle-gate-mt32.mid", { title: "Castle Gate", by: "Tynu", kind: "original · MT-32", mt32: true, note: "Written for an MT-32: trumpets, horns, strings, harp, tuba and timpani. Auto mode reads its programs as MT-32 tones." },
    { bpm: 96, channels: { 1: { program: 88, name: "Trumpet 1" }, 2: { program: 92, name: "Fr Horn 1", volume: 92 }, 3: { program: 48, name: "Str Sect 1", volume: 86 }, 4: { program: 57, name: "Harp 1", volume: 84 },
      5: { program: 94, name: "Tuba", volume: 100 }, 6: { program: 112, name: "Timpani", volume: 100 }, 7: { program: 72, name: "Flute 1", volume: 90 }, 9: { program: 0, name: "Rhythm", volume: 80 } } });
  const CH = ["Dm", "Bb", "C", "A", "Dm", "Gm", "A", "Dm"];
  const FANFARE = "D5:.75 D5:.25 D5:.5 F5 A5:1.5 F5:.5 | Bb5:1 A5:.5 G5 F5:1 D5 | E5:.75 E5:.25 E5:.5 G5 C6:1.5 Bb5:.5 | A5:3 r:1 | D5:.75 D5:.25 D5:.5 F5 A5:1 D6 | D6:1 C6:.5 Bb5 A5:1 G5 | E5:1 A5:.5 G5 F5:1 E5 | D5:3 r:1";
  const HYMN = "A4:2 Bb4:1 C5 | D5:2 Bb4 | C5:2 A4:1 G4 | A4:4 | F4:2 G4:1 A4 | Bb4:2 G4 | E4:2 A4 | D4:4";
  const march = (beat, full) => CH.forEach((c, i) => {
    const t0 = beat + i * 4, r = rootOf(c, 38), [a, b, d] = chord(c, 55);
    s.note(t0, 5, r, 1.8, 104); s.note(t0 + 2, 5, r + 7 > 50 ? r - 5 : r + 7, 1.8, 96);
    s.note(t0, 6, rootOf(c, 45) > 52 ? rootOf(c, 45) - 12 : rootOf(c, 45), 0.5, 112); if (full) for (const k of [2.5, 3, 3.5]) s.note(t0 + k, 6, rootOf(c, 45), 0.25, k === 2.5 ? 90 : 100);
    for (const p of [a, b, d]) s.note(t0, 3, p, 3.9, 74);
    [a, b, d, a + 12, d, b].forEach((p, k) => s.note(t0 + k * 0.66, 4, p, 0.6, 62));
    s.note(t0, 9, 38, 0.2, 90); s.note(t0 + 0.75, 9, 38, 0.1, 62); s.note(t0 + 1, 9, 38, 0.2, 84); s.note(t0 + 2, 9, 38, 0.2, 90); s.note(t0 + 3, 9, 38, 0.2, 84); s.note(t0 + 3.5, 9, 38, 0.1, 66);
  });
  for (const k of [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75]) s.note(k, 6, 38, 0.2, 60 + k * 30); s.note(2, 6, 38, 1.5, 116); s.note(2, 9, 49, 1, 100);
  s.line(2, 1, "A4:.5 A4 A4 D5:2.5", { velocity: 108 }); s.line(2, 2, "F4:.5 F4 F4 A4:2.5", { velocity: 96 });
  march(6, true); s.line(6, 1, FANFARE, { velocity: 110, legato: 0.85 }); s.line(6, 2, FANFARE, { velocity: 84, legato: 0.85, transpose: -5 });
  march(38, false); s.line(38, 7, HYMN, { velocity: 96 }); s.line(38, 2, HYMN, { velocity: 72, transpose: -12 });
  march(70, true); s.line(70, 1, FANFARE, { velocity: 114, legato: 0.85 }); s.line(70, 7, FANFARE, { velocity: 80, legato: 0.85, transpose: 12 }); s.line(70, 2, FANFARE, { velocity: 88, legato: 0.85, transpose: -5 });
  for (const p of chord("D", 50)) { s.note(102, 3, p, 4, 90); s.note(102, 2, p + 12, 4, 92); } s.note(102, 1, 74, 4, 116); s.note(102, 5, 38, 4, 110); s.note(102, 6, 38, 3, 116); s.note(102, 9, 49, 2, 110);
  songs.push(s.write());
}
{ // Lantern Town: a village waltz.
  const s = new Song("lantern-town.mid", { title: "Lantern Town", by: "Tynu", kind: "original", note: "A village waltz: accordion, kalimba, harp and pizzicato." },
    { bpm: 112, meter: 3, channels: { 0: { program: 108, name: "Kalimba" }, 1: { program: 46, name: "Harp", volume: 84 }, 2: { program: 45, name: "Pizzicato", volume: 96 }, 3: { program: 21, name: "Accordion", volume: 92 }, 9: { program: 0, name: "Drums", volume: 70 } } });
  const CH = ["F", "C", "Dm", "Bb", "F", "C", "Bb", "C", "Dm", "Bb", "F", "C", "Bb", "C", "F", "F"];
  const TUNE = "A4:1 C5 F5 | E5:2 C5:1 | D5:1.5 E5:.5 F5:1 | D5:3 | C5:1 A4 F4 | G4:2 A4:1 | Bb4:1 A4 G4 | C5:3 | D5:1 F5 A5 | G5:2 F5:1 | F5:1 E5 D5 | C5:2 G4:1 | Bb4:1 D5 C5 | Bb4:1 A4 G4 | F4:3 | F4:2 r:1";
  const accompany = (beat, symbols) => symbols.forEach((c, i) => {
    const b = beat + i * 3, [r, t, f] = chord(c, 53);
    s.note(b, 2, rootOf(c, 41), 0.6, 100); s.note(b + 1, 2, f - 12, 0.5, 70); s.note(b + 2, 2, t - 12, 0.5, 70);
    [r, f, t + 12, f + 12, t + 12, f].forEach((p, k) => s.note(b + k * 0.5, 1, p, 0.6, 58 + (k === 0 ? 12 : 0)));
    s.note(b + 1, 9, 54, 0.2, 50); s.note(b + 2, 9, 54, 0.2, 46);
  });
  accompany(0, ["F", "F"]);
  accompany(6, CH); s.line(6, 0, TUNE, { velocity: 104 });
  accompany(54, CH); s.line(54, 3, TUNE, { velocity: 96 }); s.line(54, 0, TUNE, { velocity: 70, transpose: 12, legato: 0.5 });
  for (const p of chord("F", 53)) s.note(102, 1, p, 3, 80); s.note(102, 2, 41, 3, 100); s.note(102, 0, 77, 3, 90);
  songs.push(s.write());
}
{ // Crystal Caves: a slow dungeon.
  const s = new Song("crystal-caves.mid", { title: "Crystal Caves", by: "Tynu", kind: "original", note: "A slow dungeon: glass pad, tubular bells, fretless bass and timpani." },
    { bpm: 72, channels: { 0: { program: 98, name: "Glass", volume: 92 }, 1: { program: 14, name: "Tubular bells", volume: 78 }, 2: { program: 35, name: "Fretless", volume: 104 }, 3: { program: 108, name: "Kalimba" }, 5: { program: 47, name: "Timpani", volume: 90 } } });
  const CH = ["Am", "F", "C", "G", "Am", "F", "E", "E"];
  const A = "E5:2 C5:2 | A4:3 r:1 | G4:2 C5:1 E5:1 | D5:4 | E5:2 F5:1 E5:1 | C5:2 A4:2 | B4:2 G#4:2 | B4:4";
  const B = "A5:2 G5:1 E5:1 | F5:2 C5:2 | E5:1 D5:1 C5:1 G4:1 | D5:4 | C5:2 B4:1 A4:1 | A4:1 C5:1 F5:2 | E5:2 G#4:1 B4:1 | A4:4";
  const bed = (beat, symbols) => symbols.forEach((c, i) => {
    const b = beat + i * 4; for (const p of chord(c, 57)) s.note(b, 0, p, 3.95, 72);
    s.note(b, 2, rootOf(c, 33), 3.8, 96);
    chord(c, 69).concat(chord(c, 81)).forEach((p, k) => s.note(b + k * 0.5 + (k > 2 ? 0.5 : 0), 1, p, 1.5, 44 + 6 * (k % 3)));
  });
  bed(0, ["Am", "Am"]); s.note(0, 5, 45, 2, 70);
  bed(8, CH); s.line(8, 3, A, { velocity: 100 }); bed(40, CH); s.line(40, 3, B, { velocity: 104 }); s.note(40, 5, 45, 2, 96);
  bed(72, ["Am"]); for (let i = 0; i < 8; i++) s.note(72 + i * 0.25, 5, 45, 0.25, 50 + i * 8);
  songs.push(s.write());
}
{ // Harbor Dawn: calypso by the docks.
  const s = new Song("harbor-dawn.mid", { title: "Harbor Dawn", by: "Tynu", kind: "original", note: "Calypso: steel drum, slap bass, nylon guitar and congas." },
    { bpm: 116, channels: { 0: { program: 114, name: "Steel drum" }, 1: { program: 36, name: "Slap bass", volume: 100 }, 2: { program: 24, name: "Nylon guitar", volume: 78, pan: 40 }, 9: { program: 0, name: "Drums", volume: 92 } } });
  const A = ["C", "F", "G", "C"], B = ["Am", "Dm", "G", "C", "F", "G", "C", "C"];
  const TUNE_A = "E5:.5 G5 r E5 C5:1 D5 | F5:.5 A5 r F5 D5:1 C5 | B4:.5 D5 r G5 F5:1 D5 | C5:3 r:1";
  const TUNE_A2 = "E5:.5 G5 r E5 C5:1 D5 | F5:.5 A5 r F5 D5:1 C5 | B4:.5 D5 r G5 F5:1 B4 | C5:2 E5:.5 G5 C6:1";
  const TUNE_B = "A4:.5 C5 E5:1 A5 E5 | D5:.5 F5 A5:1 F5 D5 | B4:.5 D5 G5:1 F5 D5 | E5:2 C5 | A5:.5 G5 F5:1 A5 F5 | G5:.5 F5 D5:1 B4 D5 | C5:1 E5 G5 E5 | C5:3 r:1";
  const groove = (beat, symbols) => symbols.forEach((c, i) => {
    const b = beat + i * 4, r = rootOf(c, 36), fifth = r + 7;
    [[0, r, 1.4], [1.5, r, 0.4], [2, fifth, 0.9], [3, r + 12, 0.4], [3.5, fifth, 0.4]].forEach(([t, p, l]) => s.note(b + t, 1, p, l, t ? 92 : 110));
    for (const t of [0.5, 1.5, 2.5, 3.5]) for (const p of chord(c, 60)) s.note(b + t, 2, p, 0.25, 74);
    [[0, 36, 100], [2, 36, 90], [1, 37, 70], [3, 37, 76], [0.5, 63, 70], [1.5, 64, 80], [2.5, 63, 70], [3, 63, 66], [3.5, 64, 84]].forEach(([t, p, v]) => s.note(b + t, 9, p, 0.2, v));
    for (let k = 0; k < 8; k++) s.note(b + k * 0.5, 9, 42, 0.2, k % 2 ? 50 : 64);
    if (i % 2 === 1) s.note(b + 3.5, 9, 56, 0.2, 60);
  });
  groove(0, ["C", "C"]);
  let b = 8; for (const [chords, tune] of [[A, TUNE_A], [A, TUNE_A2], [B, TUNE_B], [A, TUNE_A], [A, TUNE_A2]]) { groove(b, chords); s.line(b, 0, tune, { velocity: 104, legato: 0.85 }); b += chords.length * 4; }
  s.note(b, 0, 72, 2, 110); s.note(b, 1, 36, 2, 110); s.note(b, 9, 49, 2, 100); s.note(b, 9, 36, 0.3, 110);
  songs.push(s.write());
}
{ // Neon Chase: an action level.
  const s = new Song("neon-chase.mid", { title: "Neon Chase", by: "Tynu", kind: "original", note: "Action at 150 bpm: square lead, synth bass, synth brass stabs, sweep pad and hits." },
    { bpm: 150, channels: { 0: { program: 80, name: "Square lead" }, 1: { program: 38, name: "Synth bass", volume: 104 }, 2: { program: 62, name: "Synth brass", volume: 88 }, 3: { program: 55, name: "Hit", volume: 96 }, 4: { program: 95, name: "Sweep pad", volume: 70 }, 9: { program: 0, name: "Drums", volume: 100 } } });
  const CH = ["Em", "C", "D", "B"];
  const A = "E5:.5 G5 B5 G5 E5 G5 B5:1 | C6:.5 B5 A5 G5 E5:1 G5 | F#5:.5 A5 D6 A5 F#5 A5 D6:1 | D#6:1 B5 F#5 D#5";
  const A2 = "E5:1 r:.5 E5 G5:1 A5 | B5:1.5 A5:.5 G5:1 E5 | F#5:1 r:.5 F#5 A5:1 B5 | B5:2 D#6:2";
  const beat = (b, symbols, full) => symbols.forEach((c, i) => {
    const t0 = b + i * 4, r = rootOf(c, 28);
    for (let k = 0; k < 8; k++) s.note(t0 + k * 0.5, 1, r + (k % 4 === 3 ? 12 : 0), 0.4, k % 2 ? 90 : 112);
    for (let k = 0; k < 4; k++) { s.note(t0 + k, 9, 36, 0.2, 112); if (k % 2) s.note(t0 + k, 9, 38, 0.2, 108); }
    for (let k = 0; k < 8; k++) s.note(t0 + k * 0.5, 9, 42, 0.15, k % 2 ? 60 : 80);
    if (full) { for (const p of chord(c, 55)) { s.note(t0, 4, p, 3.9, 64); s.note(t0 + 2.5, 2, p + 12, 0.3, 100); s.note(t0 + 3.5, 2, p + 12, 0.3, 92); } }
  });
  beat(0, CH, false); s.note(0, 9, 49, 1, 110);
  beat(16, [...CH, ...CH], true); s.line(16, 0, A, { velocity: 100, legato: 0.85 }); s.line(32, 0, A2, { velocity: 104, legato: 0.85 }); s.note(16, 3, 64, 1, 110);
  beat(48, [...CH, ...CH], true); s.line(48, 0, A, { velocity: 104, legato: 0.85, transpose: 12 }); s.line(64, 0, A2, { velocity: 108, legato: 0.85 }); s.note(48, 9, 49, 1, 110);
  for (const t of [80, 80.75, 81.5]) { s.note(t, 3, 64, 0.5, 120); s.note(t, 9, 49, 0.5, 110); s.note(t, 1, 28, 0.5, 120); }
  for (const p of chord("Em", 52)) s.note(82, 4, p, 4, 80); s.note(82, 0, 76, 3, 100); s.note(82, 1, 28, 4, 110);
  songs.push(s.write());
}
{ // Rainy Library: a jazz ballad.
  const s = new Song("rainy-library.mid", { title: "Rainy Library", by: "Tynu", kind: "original", note: "A jazz ballad: electric piano, vibraphone, sax, upright bass and ride." },
    { bpm: 72, channels: { 0: { program: 4, name: "Electric piano", volume: 84 }, 1: { program: 32, name: "Upright bass", volume: 100 }, 2: { program: 11, name: "Vibraphone" }, 3: { program: 66, name: "Sax" }, 9: { program: 0, name: "Drums", volume: 72 } } });
  const CH = ["Fmaj7", "Dm7", "Gm7", "C7", "Am7", "D7", "Gm7", "C7", "Fmaj7", "Dm7", "Bbmaj7", "Am7", "Gm7", "C7", "Fmaj7", "Fmaj7"];
  const A = "A4:1.5 C5:.5 E5:2 | D5:1 C5:1 A4:2 | Bb4:1.5 D5:.5 F5:1 E5:1 | E5:4 | C5:1.5 E5:.5 G5:2 | F#5:1 E5:1 D5:2 | D5:1.5 C5:.5 Bb4:1 A4:1 | G4:4";
  const B = "A4:1.5 C5:.5 F5:2 | E5:1 D5:1 F5:2 | A5:2 G5:1 F5:1 | E5:2 D5:2 | D5:1.5 E5:.5 F5:2 | E5:1 C5:1 A4:2 | G4:1.5 A4:.5 Bb4:1 E4:1 | F4:4";
  CH.forEach((c, i) => {
    const b = i * 4, tones = chord(c, 53).slice(1);
    for (const t of [0, 2.5]) for (const p of tones) s.note(b + t, 0, p, t ? 1.4 : 2.3, t ? 56 : 66);
    const r = rootOf(c, 36); s.note(b, 1, r, 1.9, 96); s.note(b + 2, 1, r + 7 > 52 ? r - 5 : r + 7, 1.9, 84);
    for (const [t, v] of [[0, 56], [1, 50], [1.67, 40], [2, 52], [3, 50], [3.67, 40]]) s.note(b + t, 9, 51, 0.3, v);
    s.note(b + 1, 9, 42, 0.2, 40); s.note(b + 3, 9, 42, 0.2, 40);
  });
  s.line(0, 2, A, { velocity: 100 }); s.line(32, 3, B, { velocity: 98, legato: 0.96 });
  for (const p of chord("Fmaj7", 53)) s.note(64, 0, p, 4, 70); s.note(64, 1, 41, 4, 90); s.note(64, 2, 81, 4, 80); s.note(64, 9, 51, 2, 50);
  s.tempo(60, 64);
  songs.push(s.write());
}

// ======================================================================= Public-domain classics
{ // Bach: Prelude in C major, BWV 846 (1722). Each bar is one broken chord, played twice.
  const s = new Song("bach-prelude-in-c.mid", { title: "Prelude in C major, BWV 846", by: "J. S. Bach (1722)", kind: "public domain", note: "Arranged for the LA piano, with a shortened ending." },
    { bpm: 66, channels: { 0: { program: 0, name: "Piano" } } });
  const BARS = [
    "C4 E4 G4 C5 E5", "C4 D4 A4 D5 F5", "B3 D4 G4 D5 F5", "C4 E4 G4 C5 E5", "C4 E4 A4 E5 A5", "C4 D4 F#4 A4 D5", "B3 D4 G4 D5 G5", "B3 C4 E4 G4 C5",
    "A3 C4 E4 G4 C5", "D3 A3 D4 F#4 C5", "G3 B3 D4 G4 B4", "G3 Bb3 E4 G4 C#5", "F3 A3 D4 A4 D5", "F3 Ab3 D4 F4 B4", "E3 G3 C4 G4 C5", "E3 F3 A3 C4 F4",
    "D3 F3 A3 C4 F4", "G2 D3 G3 B3 F4", "C3 E3 G3 C4 E4", "C3 G3 Bb3 C4 E4", "F2 F3 A3 C4 E4", "F#2 C3 A3 C4 Eb4", "Ab2 F3 B3 C4 D4", "G2 F3 G3 B3 D4",
    "G2 E3 G3 C4 E4", "G2 D3 G3 C4 F4", "G2 D3 G3 B3 F4", "G2 Eb3 A3 C4 F#4", "G2 E3 G3 C4 G4", "G2 D3 G3 C4 F4", "G2 D3 G3 B3 F4", "C2 C3 G3 Bb3 E4"];
  BARS.forEach((bar, i) => {
    const [a, b, c, d, e] = bar.split(" ").map(midi);
    for (const half of [0, 2]) {
      const t = i * 4 + half; s.note(t, 0, a, 2, 70); s.note(t + 0.25, 0, b, 1.75, 62);
      [c, d, e, c, d, e].forEach((p, k) => s.note(t + 0.5 + k * 0.25, 0, p, 0.3, 66 + (k % 3 === 0 ? 8 : 0)));
    }
  });
  const end = BARS.length * 4;
  s.line(end, 0, "C2+C3:4", { velocity: 72, legato: 1 }); s.line(end + 0.25, 0, "F3:.25 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3:.5", { velocity: 64 });
  s.line(end + 4, 0, "C2+C3:4", { velocity: 72, legato: 1 }); s.line(end + 4.25, 0, "G4:.25 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4:.5", { velocity: 64 });
  s.line(end + 8, 0, "C2+C3+E4+G4+C5:4", { velocity: 74, legato: 1.2 });
  s.tempo(end, 58); s.tempo(end + 6, 50);
  songs.push(s.write());
}
{ // Pachelbel: Canon in D (c. 1680-1706), over its ground bass.
  const s = new Song("pachelbel-canon.mid", { title: "Canon in D", by: "Johann Pachelbel (c. 1700)", kind: "public domain", note: "Violin, strings, harpsichord, harp and flute over the cello's ground bass." },
    { bpm: 66, channels: { 0: { program: 49, name: "Strings", volume: 78 }, 1: { program: 42, name: "Cello", volume: 96 }, 2: { program: 6, name: "Harpsichord", volume: 82 }, 3: { program: 40, name: "Violin" }, 4: { program: 73, name: "Flute" }, 5: { program: 46, name: "Harp", volume: 80 } } });
  const CH = ["D", "A", "Bm", "F#m", "G", "D", "G", "A"], BASS = "D3:2 A2 B2 F#2 G2 D2 G2 A2";
  const V1 = "F#5:2 E5 D5 C#5 B4 A4 B4 C#5", V2 = "D5:2 C#5 B4 A4 G4 F#4 G4 E4", V3 = "D5:1 F#5 A5 G5 | F#5 D5 F#5 E5 | D5 B4 D5 A4 | G4 B4 A4 G4";
  for (let cycle = 0; cycle < 6; cycle++) {
    const b = cycle * 16; s.line(b, 1, BASS, { velocity: 96, legato: 0.98 });
    CH.forEach((c, i) => {
      const t = b + i * 2, tones = chord(c, 62);
      if (cycle !== 3) tones.forEach((p, k) => s.note(t + k * 0.5, 2, p, 0.45, 66 + (k ? 0 : 10)));
      if (cycle >= 2) for (const p of chord(c, 55)) s.note(t, 0, p, 1.95, 58);
      if (cycle >= 3) [...tones, tones[0] + 12].forEach((p, k) => s.note(t + k * 0.5, 5, p, 0.9, 60 + (k ? 0 : 8)));
    });
  }
  s.line(16, 3, V1, { velocity: 92, legato: 0.98 }); s.line(32, 3, V2, { velocity: 92, legato: 0.98 });
  s.line(48, 4, V3, { velocity: 96 }); s.line(48, 3, V1, { velocity: 78, legato: 0.98 });
  s.line(64, 4, V3, { velocity: 96, transpose: 12 }); s.line(64, 3, V2, { velocity: 82, legato: 0.98 });
  s.line(80, 3, V1, { velocity: 90, legato: 0.98 }); s.line(80, 4, V2, { velocity: 84, transpose: 12 });
  for (const p of chord("D", 50)) s.note(96, 0, p, 4, 74); s.note(96, 1, 38, 4, 96); s.note(96, 3, 74, 4, 86); s.note(96, 5, 62, 3, 70); s.note(96.5, 5, 66, 3, 64); s.note(97, 5, 69, 3, 60);
  s.tempo(88, 60); s.tempo(94, 54);
  songs.push(s.write());
}
{ // Beethoven: "Ode to Joy" from Symphony No. 9 (1824).
  const s = new Song("beethoven-ode-to-joy.mid", { title: "Ode to Joy", by: "Ludwig van Beethoven (1824)", kind: "public domain", note: "The theme twice: oboe, then brass and choir with timpani." },
    { bpm: 108, channels: { 0: { program: 68, name: "Oboe" }, 1: { program: 49, name: "Strings", volume: 82 }, 2: { program: 45, name: "Pizzicato", volume: 100 }, 3: { program: 61, name: "Brass" }, 4: { program: 52, name: "Choir", volume: 80 }, 5: { program: 47, name: "Timpani", volume: 92 } } });
  const A1 = "F#4:1 F#4 G4 A4 | A4 G4 F#4 E4 | D4 D4 E4 F#4 | F#4:1.5 E4:.5 E4:2", A2 = "F#4:1 F#4 G4 A4 | A4 G4 F#4 E4 | D4 D4 E4 F#4 | E4:1.5 D4:.5 D4:2";
  const B = "E4:1 E4 F#4 D4 | E4 F#4:.5 G4 F#4:1 D4 | E4 F#4:.5 G4 F#4:1 E4 | D4:1 E4 A3:2";
  const H1 = [["D", 4], ["A", 4], ["D", 4], ["A", 4]], H2 = [["D", 4], ["A", 4], ["D", 4], ["A", 2], ["D", 2]], HB = [["A", 4], ["A", 2], ["D", 2], ["A", 2], ["D", 2], ["D", 2], ["A", 2]];
  const verse = (b, melody, extra) => {
    let t = b;
    for (const [tune, harmony] of [[A1, H1], [A2, H2], [B, HB], [A2, H2]]) {
      s.line(t, melody, tune, { velocity: 100, transpose: 12 });
      if (extra) { s.line(t, 4, tune, { velocity: 72, legato: 1 }); }
      pads(s, t, 1, harmony, { low: 50, velocity: extra ? 74 : 62 });
      let h = t; for (const [c, l] of harmony) { for (let k = 0; k < l; k += 2) s.note(h + k, 2, rootOf(c, 38) + (k % 4 ? 7 : 0) - (k % 4 && rootOf(c, 38) + 7 > 50 ? 12 : 0), 0.5, 100); h += l; }
      if (extra) s.note(t, 5, rootOf(harmony[0][0], 38), 1, 96);
      t += 16;
    }
    return t;
  };
  const end = verse(verse(0, 0, false), 3, true);
  s.line(end, 3, "D5:4", { velocity: 110, legato: 1 }); pads(s, end, 1, [["D", 4]], { low: 50, velocity: 80 }); s.note(end, 2, 38, 1, 110);
  for (let i = 0; i < 12; i++) s.note(end + i * 0.25, 5, 38, 0.25, 64 + i * 4);
  for (const p of chord("D", 62)) s.note(end, 4, p, 4, 76);
  songs.push(s.write());
}
{ // Grieg: "In the Hall of the Mountain King" from Peer Gynt (1875), speeding up to the end.
  const s = new Song("grieg-mountain-king.mid", { title: "In the Hall of the Mountain King", by: "Edvard Grieg (1875)", kind: "public domain", note: "Pizzicato and bassoon creep in, then brass, strings and timpani rush to the end." },
    { bpm: 84, channels: { 0: { program: 45, name: "Pizzicato" }, 1: { program: 70, name: "Bassoon", volume: 100 }, 2: { program: 61, name: "Brass", volume: 96 }, 3: { program: 48, name: "Strings", volume: 90 }, 5: { program: 47, name: "Timpani", volume: 100 }, 6: { program: 55, name: "Hit" }, 9: { program: 0, name: "Drums", volume: 90 } } });
  const PHRASE = "B3:.5 C#4 D4 E4 F#4 D4 F#4:1 | F4:.5 C#4 F4:1 E4:.5 C4 E4:1 | B3:.5 C#4 D4 E4 F#4 D4 F#4 B4 | A4:.5 F#4 D4 F#4 A4:2";
  const ENDING = "B3:.5 C#4 D4 E4 F#4 D4 F#4:1 | F4:.5 C#4 F4:1 E4:.5 C4 E4:1 | B3:.5 C#4 D4 E4 F#4 D4 F#4 B4 | F#4:.5 D4 F#4 D4 F#4:2";
  const SECTIONS = [[0, PHRASE], [0, PHRASE], [7, PHRASE], [0, ENDING]];
  let b = 0, bpm = 84;
  for (let round = 0; round < 3; round++) for (const [shift, tune] of SECTIONS) {
    const octave = round === 0 ? -12 : 0;
    s.line(b, 0, tune, { velocity: 70 + round * 18, transpose: shift + octave, legato: 0.5 });
    if (round >= 1) s.line(b, 2, tune, { velocity: 84 + round * 10, transpose: shift - 12, legato: 0.8 });
    if (round >= 2) s.line(b, 3, tune, { velocity: 100, transpose: shift + 12, legato: 0.85 });
    const root = 35 + shift;
    for (let k = 0; k < 16; k++) s.note(b + k, 1, k % 2 ? root + 7 : root, 0.4, 76 + round * 14);
    if (round >= 1) for (let k = 0; k < 16; k += 2) s.note(b + k, 5, root + (k % 4 ? 7 : 0), 0.5, 80 + round * 12);
    if (round === 2) for (let k = 0; k < 16; k++) { s.note(b + k, 9, k % 2 ? 38 : 36, 0.2, 100); if (k % 4 === 0) s.note(b + k, 9, 49, 0.5, 90); }
    for (let bar = 0; bar < 4; bar++) { bpm = Math.min(200, bpm * 1.045); s.tempo(b + bar * 4, Math.round(bpm)); }
    b += 16;
  }
  for (const t of [0, 1, 2, 3]) { s.note(b + t, 6, 59, 0.5, 120); s.note(b + t, 5, 35, 0.5, 120); s.note(b + t, 1, 35, 0.5, 120); for (const p of chord("Bm", 59)) s.note(b + t, 2, p, 0.5, 120); }
  s.note(b + 4, 9, 49, 2, 120); s.note(b + 4, 6, 59, 1, 127); for (const p of chord("Bm", 47)) { s.note(b + 4, 3, p + 12, 3, 110); s.note(b + 4, 2, p, 3, 120); } s.note(b + 4, 1, 35, 3, 120);
  for (let i = 0; i < 12; i++) s.note(b + 4 + i * 0.25, 5, 35, 0.25, 80 + i * 3);
  songs.push(s.write());
}
{ // Greensleeves: English traditional (16th century).
  const s = new Song("greensleeves.mid", { title: "Greensleeves", by: "English traditional (16th c.)", kind: "public domain", note: "Flute over nylon guitar, strings and cello; celesta joins the second time." },
    { bpm: 100, meter: 3, channels: { 0: { program: 73, name: "Flute" }, 1: { program: 24, name: "Nylon guitar", volume: 84 }, 2: { program: 49, name: "Strings", volume: 70 }, 3: { program: 42, name: "Cello", volume: 96 }, 4: { program: 8, name: "Celesta", volume: 72 } } });
  const VERSE = "C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:2 A4:1 | C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3 | A4:3";
  const CHORUS = "G5:3 | G5:1.5 F#5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:3 | G5:3 | G5:1.5 F#5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3 | A4:2 r:1";
  const HV = ["Am", "C", "G", "Em", "Am", "E", "E", "E", "Am", "C", "G", "Em", "Am", "E", "Am", "Am"], HC = ["C", "G", "G", "Em", "Am", "E", "E", "E", "C", "G", "G", "Em", "Am", "E", "Am", "Am"];
  const bed = (b, symbols) => symbols.forEach((c, i) => {
    const t = b + i * 3, [r, th, f] = chord(c, 57);
    [r - 12, f - 12, th, f, th, f - 12].forEach((p, k) => s.note(t + k * 0.5, 1, p, 0.9, 60 + (k ? 0 : 10)));
    for (const p of chord(c, 52)) s.note(t, 2, p, 2.95, 56); s.note(t, 3, rootOf(c, 33), 2.9, 90);
  });
  s.line(0, 0, "r:2 A4:1", { velocity: 96 }); s.note(0, 1, 57, 1, 50);
  let b = 3;
  for (let pass = 0; pass < 2; pass++) {
    bed(b, HV); s.line(b, 0, VERSE, { velocity: 100 }); if (pass) s.line(b, 4, VERSE, { velocity: 70, transpose: 12, legato: 0.6 }); b += 48;
    bed(b, HC); s.line(b, 0, CHORUS, { velocity: 104 }); if (pass) s.line(b, 4, CHORUS, { velocity: 70, transpose: 12, legato: 0.6 }); b += 48;
    if (!pass) { s.line(b - 1, 0, "A4:1", { velocity: 96 }); }
  }
  s.tempo(b - 9, 90); s.tempo(b - 4, 76);
  songs.push(s.write());
}

writeFileSync(new URL("demo/songs/index.json", root), JSON.stringify(songs.map(({ file, path, ...rest }) => ({ path: path ?? `demo/songs/${file}`, ...rest })), null, 1) + "\n");
console.log(`demo/songs/index.json: ${songs.length} songs`);
