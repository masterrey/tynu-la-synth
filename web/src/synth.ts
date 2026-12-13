// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.

import { LA_CHARACTER, laCharacterCurve, laNoise, laRelease, renderLaAttack, type LaAttack, type LaPatch, type LaPoint } from "./la.js";

/** A playable MTynu64 timbre: an LA patch with its level, pan and suggested reverb send. */
export interface Timbre { id: string; name: string; category: string; volume: number; pan: number; reverb: number; la: LaPatch }
/** The drum kit: one generated drum per note (LA_DRUM_NOTES). */
export interface Kit { reverb: number; pieces: Record<string, { name: string; volume: number; pan: number; level: number; pitch: number }> }
export interface Bank { timbres: Timbre[]; kit: Kit }

interface Voice { midi: number; started: number; release(at: number): void; stop(): void; ends: number; held: boolean }

/**
 * MTynu64 on Web Audio: the same voice the Tynu engine plays in games (packages/audio/src/retro.ts), driven by
 * note-on and note-off instead of a sequencer. Every voice goes through the machine's output stage (two lowpasses and
 * 11-bit soft saturation) and a convolution reverb of decaying noise.
 */
export class LaSynth {
  readonly context: BaseAudioContext;
  readonly output: GainNode;
  #input: GainNode; #reverb: GainNode; #convolver: ConvolverNode;
  #attacks = new Map<string, AudioBuffer>(); #noise: AudioBuffer | undefined; #pulses = new Map<number, PeriodicWave>();
  #voices: Voice[] = []; #sustain = false; #bend = 0; #bendNodes = new Set<AudioParam>();
  timbre: Timbre | "kit"; reverbSend: number;
  /** Most notes sounding at once; the oldest is cut first. */
  polyphony = 32;

  constructor(readonly bank: Bank, context: BaseAudioContext = new AudioContext({ latencyHint: "interactive" })) {
    this.context = context;
    const c = context;
    this.output = c.createGain(); this.output.gain.value = 0.6; this.output.connect(c.destination);
    // The output stage of the machine (LA_CHARACTER).
    const first = c.createBiquadFilter(), second = c.createBiquadFilter(), shaper = c.createWaveShaper();
    for (const filter of [first, second]) { filter.type = "lowpass"; filter.frequency.value = Math.min(LA_CHARACTER.cutoff, c.sampleRate / 2 - 1); filter.Q.value = LA_CHARACTER.resonance; }
    shaper.curve = laCharacterCurve() as Float32Array<ArrayBuffer>;
    this.#input = c.createGain(); this.#input.connect(first); first.connect(second); second.connect(shaper); shaper.connect(this.output);
    this.#convolver = c.createConvolver(); this.reverbSeconds = 2; this.#reverb = c.createGain(); this.#reverb.connect(this.#convolver); this.#convolver.connect(this.output);
    this.timbre = bank.timbres[0]!; this.reverbSend = this.timbre.reverb;
  }

  /** Reverb length in seconds: decaying stereo noise reaching -60 dB at the end. */
  set reverbSeconds(seconds: number) {
    const c = this.context, length = Math.max(1, Math.round(seconds * c.sampleRate)), buffer = c.createBuffer(2, length, c.sampleRate);
    let seed = 0x5eed;
    const next = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let channel = 0; channel < 2; channel++) { const data = buffer.getChannelData(channel); for (let i = 0; i < length; i++) data[i] = (next() * 2 - 1) * Math.exp(-6.9 * i / length); }
    this.#convolver.buffer = buffer;
  }

  /** Picks a timbre (by id) or the drum kit, and its suggested reverb send. */
  select(id: string) {
    this.timbre = id === "drums-mt" ? "kit" : this.bank.timbres.find(timbre => timbre.id === id) ?? this.bank.timbres[0]!;
    this.reverbSend = this.timbre === "kit" ? this.bank.kit.reverb : this.timbre.reverb;
  }

  /** Starts a note: velocity 0-1. */
  noteOn(midi: number, velocity = 0.8, at = this.context.currentTime) {
    if (this.context instanceof AudioContext && this.context.state !== "running") void this.context.resume();
    for (const voice of this.#voices) if (voice.midi === midi && voice.held) voice.release(at);
    let patch: LaPatch, volume: number, pan: number, pitch = midi, send = this.reverbSend;
    if (this.timbre === "kit") {
      const notes = Object.keys(this.bank.kit.pieces).map(Number), note = notes.reduce((best, n) => Math.abs(n - midi) < Math.abs(best - midi) ? n : best, notes[0]!), piece = this.bank.kit.pieces[note]!;
      patch = { partials: [{ wave: "attack", attack: "drum", level: piece.level }] }; volume = piece.volume; pan = piece.pan; pitch = piece.pitch;
    } else { patch = this.timbre.la; volume = this.timbre.volume; pan = this.timbre.pan; }
    while (this.#voices.length >= this.polyphony) this.#voices.shift()!.stop();
    this.#voices.push(this.#voice(patch, pitch, midi, velocity * volume, pan, send, at));
  }

  /** Ends a note (held on while the sustain pedal is down). */
  noteOff(midi: number, at = this.context.currentTime) { if (this.#sustain) return; for (const voice of this.#voices) if (voice.midi === midi && voice.held) voice.release(at); }
  /** Sustain pedal: releasing it ends the notes whose keys are up. */
  sustain(down: boolean, keysDown: ReadonlySet<number> = new Set()) { this.#sustain = down; if (!down) for (const voice of this.#voices) if (voice.held && !keysDown.has(voice.midi)) voice.release(this.context.currentTime); }
  /** Pitch bend in semitones, for every sounding note. */
  bend(semitones: number) { this.#bend = semitones * 100; for (const param of this.#bendNodes) param.setTargetAtTime(this.#bend, this.context.currentTime, 0.01); }
  /** Stops everything at once. */
  panic() { for (const voice of this.#voices.splice(0)) voice.stop(); }

  #voice(patch: LaPatch, pitch: number, key: number, level: number, pan: number, send: number, at: number): Voice {
    const c = this.context, f0 = 440 * 2 ** ((pitch - 69) / 12), envelope = c.createGain(); envelope.gain.value = level;
    // As in the Tynu engine: a centered voice is upmixed at full level, a panned one goes through an equal-power panner.
    let panner: AudioNode = envelope;
    if (pan) { const node = c.createStereoPanner(); node.pan.value = pan; envelope.connect(node); panner = node; }
    panner.connect(this.#input);
    let sendGain: GainNode | undefined;
    if (send > 0) { sendGain = c.createGain(); sendGain.gain.value = send; panner.connect(sendGain); sendGain.connect(this.#reverb); }
    const sources: AudioScheduledSourceNode[] = [], nodes: AudioNode[] = [envelope, ...(panner !== envelope ? [panner] : []), ...(sendGain ? [sendGain] : [])], outs: AudioNode[] = [], held: { param: AudioParam; points: readonly LaPoint[]; scale: number; release: number }[] = [];
    const detunes: AudioParam[] = [], release = laRelease(patch);
    let ends = at + 0.05;
    for (const partial of patch.partials) {
      const gain = c.createGain(); nodes.push(gain);
      if (partial.wave === "attack") {
        const source = c.createBufferSource(); source.buffer = this.#attack(partial.attack ?? "click", pitch); source.detune.value = this.#bend; detunes.push(source.detune);
        gain.gain.value = partial.level; source.connect(gain); source.start(at); sources.push(source); ends = Math.max(ends, at + source.buffer.duration + 0.05);
      } else {
        const f = f0 * (partial.ratio ?? 1) * 2 ** (((partial.coarse ?? 0) * 100 + (partial.fine ?? 0)) / 1200);
        let oscillator: OscillatorNode | AudioBufferSourceNode, tone: OscillatorNode | undefined;
        // A noise partial has no pitch: looped seeded noise, coloured only by its filter (which follows the note).
        if (partial.wave === "noise") { const noise = c.createBufferSource(); noise.buffer = this.#noiseBuffer(); noise.loop = true; oscillator = noise; }
        else {
          tone = c.createOscillator(); oscillator = tone;
          if (partial.wave === "pulse") tone.setPeriodicWave(this.#pulse(partial.duty ?? 0.5)); else tone.type = partial.wave;
          tone.frequency.value = f; tone.detune.value = this.#bend; detunes.push(tone.detune);
        }
        if (tone && partial.vibrato && partial.vibrato.rate > 0 && partial.vibrato.depth > 0) {
          const lfo = c.createOscillator(), depth = c.createGain(), delay = partial.vibrato.delay ?? 0; lfo.frequency.value = partial.vibrato.rate;
          depth.gain.setValueAtTime(0, at); depth.gain.setValueAtTime(0, at + delay); depth.gain.linearRampToValueAtTime(f * (2 ** (partial.vibrato.depth / 12) - 1), at + delay + 0.4);
          lfo.connect(depth); depth.connect(tone.frequency); nodes.push(depth); lfo.start(at); sources.push(lfo);
        }
        let node: AudioNode = oscillator;
        if (partial.filter) {
          const settings = partial.filter, filter = c.createBiquadFilter(), top = Math.min(18000, c.sampleRate / 2 - 1);
          filter.type = settings.type ?? "lowpass"; filter.Q.value = settings.resonance;
          const cutoff = (octaves: number) => Math.min(top, Math.max(30, settings.hz !== undefined ? settings.hz * 2 ** octaves : f0 * 2 ** ((settings.octaves ?? 0) + octaves)));
          const points: LaPoint[] = settings.envelope ?? [[0, 0]];
          filter.frequency.setValueAtTime(cutoff(points[0]![1]), at);
          for (let i = 1; i < points.length; i++) { const [time, octaves] = points[i]!; if (time > points[i - 1]![0]) filter.frequency.exponentialRampToValueAtTime(cutoff(octaves), at + time); else filter.frequency.setValueAtTime(cutoff(octaves), at + time); }
          oscillator.connect(filter); nodes.push(filter); node = filter;
        }
        const amp = partial.amp ?? { envelope: [[0, 1]] as LaPoint[], release: 0.05 };
        gain.gain.setValueAtTime(amp.envelope[0]![1] * partial.level, at);
        for (let i = 1; i < amp.envelope.length; i++) gain.gain.linearRampToValueAtTime(amp.envelope[i]![1] * partial.level, at + amp.envelope[i]![0]);
        held.push({ param: gain.gain, points: amp.envelope, scale: partial.level, release: amp.release });
        node.connect(gain); oscillator.start(at); sources.push(oscillator);
      }
      if (partial.tremolo && partial.tremolo.rate > 0 && partial.tremolo.depth > 0) {
        const tremolo = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
        tremolo.gain.value = 1 - partial.tremolo.depth / 2; depth.gain.value = partial.tremolo.depth / 2; lfo.frequency.value = partial.tremolo.rate;
        lfo.connect(depth); depth.connect(tremolo.gain); gain.connect(tremolo); nodes.push(tremolo, depth); lfo.start(at); sources.push(lfo); outs.push(tremolo);
      } else outs.push(gain);
    }
    for (let pair = 0; pair < 2; pair++) {
      const a = outs[2 * pair], b = outs[2 * pair + 1]; if (!a) continue;
      if (b && patch.pairs?.[pair] === "ring") { const ring = c.createGain(), boost = c.createGain(); ring.gain.value = 0; a.connect(ring); b.connect(ring.gain); boost.gain.value = patch.ringGain ?? 2; ring.connect(boost); boost.connect(envelope); nodes.push(ring, boost); }
      else { a.connect(envelope); b?.connect(envelope); }
    }
    for (const param of detunes) this.#bendNodes.add(param);
    const cleanup = () => { for (const source of sources) { try { source.stop(); } catch { /* already stopped */ } source.disconnect(); } for (const node of nodes) node.disconnect(); for (const param of detunes) this.#bendNodes.delete(param); this.#voices = this.#voices.filter(item => item !== voice); };
    const voice: Voice = {
      midi: key, started: at, held: true, ends,
      // The envelope stops where it is (as on the engine, which cuts it at the note's end), then fades over the release.
      release: end => {
        if (!voice.held) return; voice.held = false; end = Math.max(end, c.currentTime);
        for (const { param, points, scale, release: seconds } of held) {
          // cancelScheduledValues alone would drop a ramp in progress and jump back to its start value.
          if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(end); else param.cancelScheduledValues(end);
          param.setValueAtTime(envelopeAt(points, end - at) * scale, end); param.setTargetAtTime(0, end, Math.max(0.001, seconds / 3));
        }
        const stopAt = Math.max(voice.ends, end + release * 1.6 + 0.05);
        for (const source of sources) if (!(source instanceof AudioBufferSourceNode)) source.stop(stopAt);
        setTimeout(cleanup, (stopAt - c.currentTime) * 1000 + 100);
      },
      stop: () => { envelope.gain.cancelScheduledValues(c.currentTime); envelope.gain.setTargetAtTime(0, c.currentTime, 0.005); setTimeout(cleanup, 50); voice.held = false; }
    };
    return voice;
  }

  #noiseBuffer(): AudioBuffer {
    const c = this.context;
    if (!this.#noise) { const data = laNoise(c.sampleRate); this.#noise = c.createBuffer(1, data.length, c.sampleRate); this.#noise.getChannelData(0).set(data); }
    return this.#noise;
  }
  #attack(kind: LaAttack, midi: number): AudioBuffer {
    const c = this.context, key = `${kind}:${midi}`;
    let buffer = this.#attacks.get(key);
    if (!buffer) { const data = renderLaAttack(kind, midi, c.sampleRate); buffer = c.createBuffer(1, Math.max(1, data.length), c.sampleRate); buffer.getChannelData(0).set(data); this.#attacks.set(key, buffer); }
    return buffer;
  }
  /** A band-limited pulse wave of `duty` (63 harmonics). */
  #pulse(duty: number): PeriodicWave {
    const key = Math.round(duty * 1000) / 1000; let wave = this.#pulses.get(key);
    if (!wave) { const real = new Float32Array(64), imag = new Float32Array(64); for (let n = 1; n < 64; n++) { real[n] = Math.sin(2 * Math.PI * n * key) / (Math.PI * n); imag[n] = (1 - Math.cos(2 * Math.PI * n * key)) / (Math.PI * n); } wave = this.context.createPeriodicWave(real, imag); this.#pulses.set(key, wave); }
    return wave;
  }
}

/** An envelope's value `time` seconds after the note start: linear between points, held after the last. */
function envelopeAt(points: readonly LaPoint[], time: number): number {
  if (time <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) { const [b, vb] = points[i]!; if (time <= b) { const [a, va] = points[i - 1]!; return va + (vb - va) * (time - a) / ((b - a) || 1); } }
  return points[points.length - 1]![1];
}
