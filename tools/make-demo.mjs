// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Writes the demo song, "Amber Road" (an original piece, free to use like the rest of the repository), as
// demo/amber-road.mid (General MIDI: one program per channel, drums on channel 10) and demo/amber-road.json (the same
// notes, with the MTynu64 timbre of each channel, for the web demo):  node tools/make-demo.mjs
import { writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url), bpm = 96, ppq = 480;
// channel: [General MIDI program, MTynu64 timbre, name]
const CHANNELS = { 0: [48, "mt-strings", "Strings"], 1: [33, "mt-bass", "Bass"], 2: [14, "mt-bell", "Bells"], 3: [61, "mt-brass", "Brass"], 4: [52, "mt-choir", "Choir"], 5: [47, "mt-timpani", "Timpani"], 6: [55, "mt-orchhit", "Hit"], 9: [0, "drums-mt", "Drums"] };
const notes = []; // [beat, channel, midi, beats, velocity]
const add = (beat, channel, midi, length, velocity = 96) => notes.push([beat, channel, midi, length, velocity]);

// D minor: Dm Bb F C | Dm Bb Gm A
const CHORDS = [[50, 53, 57], [46, 50, 53], [48, 53, 57], [48, 52, 55], [50, 53, 57], [46, 50, 53], [50, 55, 58], [49, 52, 57]];
const ROOTS = [38, 34, 41, 36, 38, 34, 43, 45];
const MELODY = [[[69, 2], [74, 1], [76, 1]], [[77, 3], [76, 1]], [[72, 2], [77, 1], [79, 1]], [[76, 3], [72, 1]], [[74, 1], [76, 1], [77, 1], [81, 1]], [[79, 2], [77, 1], [74, 1]], [[76, 1], [77, 1], [79, 1], [82, 1]], [[81, 4]]];

let bar = 0;
const beat = () => bar * 4;
// Intro: strings swell over a timpani roll.
for (let b = 0; b < 2; b++, bar++) {
  for (const m of CHORDS[0]) add(beat(), 0, m, 4, 70 + b * 15);
  for (let i = 0; i < 8; i++) add(beat() + i * 0.5, 5, 38, 0.5, 50 + b * 20 + i * 3);
}
// A: pads, bass, bells and light drums.
for (let i = 0; i < 8; i++, bar++) {
  for (const m of CHORDS[i]) add(beat(), 0, m, 4, 80);
  for (let e = 0; e < 8; e++) add(beat() + e * 0.5, 1, ROOTS[i] + (e % 4 === 3 ? 12 : 0), 0.45, e % 2 ? 80 : 104);
  CHORDS[i].concat(CHORDS[i].map(m => m + 12)).forEach((m, e) => add(beat() + e * 0.5 + 1, 2, m + 24, 0.5, 64 + (e % 3) * 10));
  for (let q = 0; q < 4; q++) { add(beat() + q, 9, q % 2 ? 38 : 36, 0.25, q % 2 ? 90 : 110); add(beat() + q + 0.5, 9, 42, 0.25, 70); add(beat() + q, 9, 42, 0.25, 80); }
}
// B: brass melody with choir, full drums.
for (let i = 0; i < 8; i++, bar++) {
  if (i === 0) add(beat(), 9, 49, 1, 110);
  for (const m of CHORDS[i]) { add(beat(), 0, m, 4, 84); add(beat(), 4, m + 12, 4, 70); }
  for (let e = 0; e < 8; e++) add(beat() + e * 0.5, 1, ROOTS[i] + (e % 4 === 3 ? 12 : 0), 0.45, e % 2 ? 86 : 110);
  let at = beat(); for (const [m, length] of MELODY[i]) { add(at, 3, m, length * 0.95, 104); at += length; }
  for (let q = 0; q < 4; q++) { add(beat() + q, 9, q % 2 ? 38 : 36, 0.25, q % 2 ? 100 : 118); add(beat() + q + 0.5, 9, 51, 0.25, 72); if (q === 3 && i % 2) add(beat() + 3.5, 9, 50, 0.25, 90); }
}
// Ending: a hit and a held D minor with a roll.
add(beat(), 6, 62, 1, 120); add(beat(), 9, 49, 2, 120);
for (const m of CHORDS[0]) { add(beat(), 0, m, 7, 90); add(beat(), 4, m + 12, 7, 76); add(beat(), 3, m + 24, 6, 96); }
add(beat(), 1, 38, 6, 110);
for (let i = 0; i < 12; i++) add(beat() + i * 0.25, 5, 38, 0.25, 60 + i * 4);
add(beat() + 3, 5, 38, 2, 120);

// ---- Standard MIDI File, format 1: a tempo track and one track per channel.
const vlq = value => { const bytes = [value & 0x7F]; while ((value >>= 7)) bytes.unshift((value & 0x7F) | 0x80); return bytes; };
const chunk = (id, body) => [...Buffer.from(id), ...[24, 16, 8, 0].map(s => (body.length >>> s) & 255), ...body];
const text = (type, value) => [0xFF, type, ...vlq(Buffer.byteLength(value)), ...Buffer.from(value)];
const tempo = [0, ...text(0x03, "Amber Road"), 0, 0xFF, 0x51, 3, ...[16, 8, 0].map(s => (Math.round(60e6 / bpm) >>> s) & 255), 0, 0xFF, 0x58, 4, 4, 2, 24, 8, 0, 0xFF, 0x2F, 0];
const tracks = [chunk("MTrk", tempo)];
for (const [channel, [program, , name]] of Object.entries(CHANNELS)) {
  const events = [];
  for (const [at, ch, midi, length, velocity] of notes) if (ch === +channel) { events.push([Math.round(at * ppq), 1, [0x90 | ch, midi, velocity]]); events.push([Math.round((at + length) * ppq), 0, [0x80 | ch, midi, 0]]); }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const body = [0, ...text(0x03, name), 0, 0xC0 | +channel, program]; let last = 0;
  for (const [tick, , bytes] of events) { body.push(...vlq(tick - last), ...bytes); last = tick; }
  body.push(0, 0xFF, 0x2F, 0); tracks.push(chunk("MTrk", body));
}
const header = chunk("MThd", [0, 1, 0, tracks.length, (ppq >> 8) & 255, ppq & 255]);
writeFileSync(new URL("demo/amber-road.mid", root), Buffer.from([...header, ...tracks.flat()]));
writeFileSync(new URL("demo/amber-road.json", root), JSON.stringify({ title: "Amber Road", bpm, channels: Object.fromEntries(Object.entries(CHANNELS).map(([c, [, timbre, name]]) => [c, { timbre, name }])), notes }));
console.log(`demo/amber-road.mid: ${notes.length} notes, ${bar + 2} bars, ${((bar + 2) * 4 * 60 / bpm).toFixed(0)} s`);
