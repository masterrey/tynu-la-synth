// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
export const LA_WAVES = ["square", "pulse", "triangle", "sawtooth", "sine", "attack"];
export const LA_ATTACKS = ["hammer", "breath", "mallet", "pop", "click", "timp", "hit", "pluck", "drum"];
export const LA_LIMITS = { partials: 4, points: 8, time: { min: 0, max: 10 }, level: { min: 0, max: 1 }, duty: { min: 0.05, max: 0.95 }, ratio: { min: 0.25, max: 16 }, coarse: { min: -48, max: 48 }, fine: { min: -100, max: 100 }, octaves: { min: -8, max: 8 }, hz: { min: 20, max: 20000 }, resonance: { min: 0.1, max: 30 }, release: { min: 0, max: 5 }, vibratoRate: { min: 0, max: 20 }, vibratoDepth: { min: 0, max: 2 }, vibratoDelay: { min: 0, max: 5 }, tremoloRate: { min: 0, max: 20 }, tremoloDepth: { min: 0, max: 1 }, ringGain: { min: 0, max: 8 } };
/** Notes of the LA drum kit (attack "drum"), in the usual drum-map layout. */
export const LA_DRUM_NOTES = [36, 37, 38, 39, 42, 45, 46, 48, 49, 50, 51, 54, 56, 63, 64];
/**
 * The machine's output stage, put after every song that plays LA voices: two gentle lowpasses (the old DAC filter)
 * and a soft saturation stepped to an 11-bit converter. It is part of the MTynu64 sound the user approved by ear.
 */
export const LA_CHARACTER = { cutoff: 13500, resonance: 0.6, bits: 11, drive: 1.15 };
const isObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
const inRange = (value, range) => typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max;
const PARTIAL_KEYS = ["wave", "attack", "duty", "ratio", "coarse", "fine", "level", "filter", "amp", "vibrato", "tremolo"];
/** Problems of an LA patch, each prefixed with label (empty when valid). */
export function validateLaPatch(value, label = "la") {
    const errors = [], L = LA_LIMITS, check = (ok, message) => { if (!ok)
        errors.push(`${label}${message}`); };
    if (!isObject(value))
        return [`${label} must be an object`];
    const extra = Object.keys(value).filter(key => !["pairs", "ringGain", "partials"].includes(key));
    check(!extra.length, ` has unknown fields: ${extra.join(", ")}`);
    if (value.pairs !== undefined)
        check(Array.isArray(value.pairs) && value.pairs.length === 2 && value.pairs.every(pair => pair === "mix" || pair === "ring"), ".pairs must be two of mix|ring");
    check(value.ringGain === undefined || inRange(value.ringGain, L.ringGain), `.ringGain must be from ${L.ringGain.min} to ${L.ringGain.max}`);
    const partials = value.partials;
    if (!Array.isArray(partials) || !partials.length || partials.length > L.partials)
        return [...errors, `${label}.partials must be 1 to ${L.partials} partials`];
    const points = (field, list, range) => {
        const ok = Array.isArray(list) && list.length >= 1 && list.length <= L.points && list.every((point, index) => Array.isArray(point) && point.length === 2 && inRange(point[0], L.time) && inRange(point[1], range) && (index === 0 || point[0] >= list[index - 1][0]));
        check(ok, `${field} must be 1 to ${L.points} [seconds 0-10 ascending, value ${range.min}..${range.max}] points`);
    };
    partials.forEach((item, index) => {
        const field = `.partials[${index}]`;
        if (!isObject(item)) {
            check(false, `${field} must be an object`);
            return;
        }
        const p = item, unknown = Object.keys(item).filter(key => !PARTIAL_KEYS.includes(key));
        check(!unknown.length, `${field} has unknown fields: ${unknown.join(", ")}`);
        check(LA_WAVES.includes(p.wave), `${field}.wave must be ${LA_WAVES.join("|")}`);
        check(p.wave === "attack" ? LA_ATTACKS.includes(p.attack) : p.attack === undefined, `${field}.attack is required for wave attack (${LA_ATTACKS.join("|")}) and only for it`);
        check(p.duty === undefined || p.wave === "pulse" && inRange(p.duty, L.duty), `${field}.duty is only for wave pulse, from ${L.duty.min} to ${L.duty.max}`);
        check(p.ratio === undefined || inRange(p.ratio, L.ratio), `${field}.ratio must be from ${L.ratio.min} to ${L.ratio.max}`);
        check(p.coarse === undefined || Number.isInteger(p.coarse) && inRange(p.coarse, L.coarse), `${field}.coarse must be an integer from ${L.coarse.min} to ${L.coarse.max}`);
        check(p.fine === undefined || inRange(p.fine, L.fine), `${field}.fine must be from ${L.fine.min} to ${L.fine.max} cents`);
        check(inRange(p.level, L.level), `${field}.level must be from 0 to 1`);
        const oscillator = p.wave !== "attack";
        for (const key of ["filter", "amp", "vibrato", "tremolo"])
            if (p[key] !== undefined && !isObject(p[key]))
                check(false, `${field}.${key} must be an object`);
        if (isObject(p.filter)) {
            const f = p.filter, keys = Object.keys(f).filter(key => !["type", "octaves", "hz", "resonance", "envelope"].includes(key));
            check(oscillator, `${field}.filter is only for oscillator partials`);
            check(!keys.length, `${field}.filter has unknown fields: ${keys.join(", ")}`);
            check(f.type === undefined || ["lowpass", "highpass", "bandpass"].includes(f.type), `${field}.filter.type must be lowpass|highpass|bandpass`);
            check((f.octaves === undefined) !== (f.hz === undefined), `${field}.filter needs octaves or hz (one of them)`);
            check(f.octaves === undefined || inRange(f.octaves, L.octaves), `${field}.filter.octaves must be from ${L.octaves.min} to ${L.octaves.max}`);
            check(f.hz === undefined || inRange(f.hz, L.hz), `${field}.filter.hz must be from ${L.hz.min} to ${L.hz.max}`);
            check(inRange(f.resonance, L.resonance), `${field}.filter.resonance must be from ${L.resonance.min} to ${L.resonance.max}`);
            if (f.envelope !== undefined)
                points(`${field}.filter.envelope`, f.envelope, L.octaves);
        }
        if (isObject(p.amp)) {
            const keys = Object.keys(p.amp).filter(key => !["envelope", "release"].includes(key));
            check(oscillator, `${field}.amp is only for oscillator partials`);
            check(!keys.length, `${field}.amp has unknown fields: ${keys.join(", ")}`);
            points(`${field}.amp.envelope`, p.amp.envelope, L.level);
            check(inRange(p.amp.release, L.release), `${field}.amp.release must be from ${L.release.min} to ${L.release.max}`);
        }
        if (isObject(p.vibrato)) {
            check(oscillator, `${field}.vibrato is only for oscillator partials`);
            check(inRange(p.vibrato.rate, L.vibratoRate) && inRange(p.vibrato.depth, L.vibratoDepth) && (p.vibrato.delay === undefined || inRange(p.vibrato.delay, L.vibratoDelay)), `${field}.vibrato must be {rate 0-20, depth 0-2 semitones, delay? 0-5}`);
        }
        if (isObject(p.tremolo))
            check(inRange(p.tremolo.rate, L.tremoloRate) && inRange(p.tremolo.depth, L.tremoloDepth), `${field}.tremolo must be {rate 0-20, depth 0-1}`);
    });
    return errors;
}
/** Value of an envelope at `time` (seconds from the note start): linear between points, held after the last. */
export function laEnvelopeAt(points, time) {
    if (!points.length)
        return 0;
    if (time <= points[0][0])
        return points[0][1];
    for (let i = 1; i < points.length; i++) {
        const [b, vb] = points[i];
        if (time <= b) {
            const [a, va] = points[i - 1];
            return va + (vb - va) * (time - a) / ((b - a) || 1);
        }
    }
    return points[points.length - 1][1];
}
/** Sources a note of the patch starts (oscillators, attack players, vibrato and tremolo LFOs): its cost against the voice limit. */
export const laSources = (patch) => patch.partials.reduce((sum, p) => sum + 1 + (p.vibrato ? 1 : 0) + (p.tremolo ? 1 : 0), 0);
/** The longest release of the patch's partials: how long a note rings past its end. */
export const laRelease = (patch) => Math.max(0.05, ...patch.partials.map(p => p.amp?.release ?? 0.05));
// ---------------------------------------------------------------- generated attacks and drums
/** A seeded generator (mulberry32), so every host renders the same attacks. */
function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
/** Two-pole resonator at `frequency` with pole radius r, excited by `source`. */
function resonate(out, rate, source, frequency, r) { const w = 2 * Math.PI * Math.min(frequency, rate * 0.45) / rate, a1 = 2 * r * Math.cos(w), a2 = r * r; let y1 = 0, y2 = 0; for (let i = 0; i < out.length; i++) {
    const y = source(i) + a1 * y1 - a2 * y2;
    y2 = y1;
    y1 = y;
    out[i] = y;
} }
const ATTACK_SECONDS = { hammer: 0.3, breath: 0.14, mallet: 0.6, pop: 0.08, click: 0.03, timp: 2, hit: 0.4, pluck: 1.6 };
const DRUM_SECONDS = { 36: 0.5, 37: 0.08, 38: 0.35, 39: 0.3, 42: 0.09, 45: 0.5, 46: 0.6, 48: 0.45, 49: 2.2, 50: 0.4, 51: 1.4, 54: 0.35, 56: 0.3, 63: 0.35, 64: 0.4 };
/** The drum kit piece a note plays: its own, or the nearest one. */
export const laDrumNote = (midi) => LA_DRUM_NOTES.reduce((best, note) => Math.abs(note - midi) < Math.abs(best - midi) ? note : best, LA_DRUM_NOTES[0]);
/**
 * Renders a generated attack for a note (or, for "drum", the kit piece nearest the note) at `rate` samples per second,
 * normalized to a 0.9 peak. Pure and deterministic: hosts cache it by kind, note and rate.
 */
export function renderLaAttack(kind, midi, rate) {
    if (kind === "drum")
        return renderLaDrum(laDrumNote(midi), rate);
    const f = hz(midi), d = new Float32Array(Math.floor(rate * ATTACK_SECONDS[kind]));
    switch (kind) {
        case "hammer": {
            const r = random(midi);
            let lp = 0;
            for (let i = 0; i < d.length; i++) {
                const t = i / rate;
                lp += ((r() * 2 - 1) - lp) * 0.35;
                let s = lp * Math.exp(-t / 0.004) * 0.9;
                for (let k = 1; k <= 7; k++)
                    s += Math.sin(2 * Math.PI * k * f * (1 + 0.0005 * k * k) * t) * Math.exp(-t / (0.12 / k)) / k;
                d[i] = s * Math.min(1, t / 0.0008);
            }
            break;
        }
        case "breath": {
            const r = random(midi + 3);
            resonate(d, rate, i => { const t = i / rate; return (r() * 2 - 1) * Math.min(1, t / 0.012) * Math.exp(-t / 0.04); }, f * 2.5, 0.985);
            break;
        }
        case "mallet": {
            const r = random(midi + 5);
            for (let i = 0; i < d.length; i++) {
                const t = i / rate;
                d[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.3) + 0.6 * Math.sin(2 * Math.PI * f * 3.93 * t) * Math.exp(-t / 0.06) + 0.4 * (r() * 2 - 1) * Math.exp(-t / 0.0015);
            }
            break;
        }
        case "pop": {
            const r = random(midi + 13);
            resonate(d, rate, i => (r() * 2 - 1) * Math.exp(-i / rate / 0.0025), Math.min(f * 8, 5000), 0.97);
            break;
        }
        case "click": {
            const r = random(midi + 17);
            let lp = 0;
            for (let i = 0; i < d.length; i++) {
                const t = i / rate;
                lp += ((r() * 2 - 1) - lp) * 0.5;
                d[i] = lp * Math.exp(-t / 0.003) + Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t / 0.006) * 0.5;
            }
            break;
        }
        case "timp": {
            const r = random(midi + 19);
            let phase = 0, lp = 0;
            for (let i = 0; i < d.length; i++) {
                const t = i / rate;
                phase += 2 * Math.PI * f * (1 + 0.04 * Math.exp(-t / 0.08)) / rate;
                lp += ((r() * 2 - 1) - lp) * 0.08;
                d[i] = (Math.sin(phase) + 0.35 * Math.sin(phase * 1.5) * Math.exp(-t / 0.3)) * Math.exp(-t / 0.7) + lp * Math.exp(-t / 0.05) * 2;
            }
            break;
        }
        case "hit": {
            const r = random(midi + 23), a = new Float32Array(d.length), b = new Float32Array(d.length), source = (i) => (r() * 2 - 1) * Math.exp(-i / rate / 0.06);
            resonate(d, rate, source, f * 2, 0.995);
            resonate(a, rate, source, f * 3, 0.995);
            resonate(b, rate, source, f * 4, 0.993);
            for (let i = 0; i < d.length; i++)
                d[i] = d[i] + a[i] * 0.8 + b[i] * 0.6;
            break;
        }
        case "pluck": {
            // Karplus-Strong: one period of filtered noise, averaged around a loop that loses a little each pass.
            const r = random(midi + 9), period = Math.max(2, Math.round(rate / f));
            let lp = 0;
            for (let i = 0; i < period && i < d.length; i++) {
                lp += ((r() * 2 - 1) - lp) * 0.6;
                d[i] = lp;
            }
            for (let i = period; i < d.length; i++)
                d[i] = 0.5 * (d[i - period] + d[i - period + 1]) * 0.9965;
            for (let i = 0; i < d.length; i++)
                d[i] = d[i] * Math.min(1, i / (rate * 0.0005));
            break;
        }
    }
    return normalize(d);
}
/** One piece of the LA drum kit (a note of LA_DRUM_NOTES), generated: kick, rim, snare, clap, hi-hats, toms, cymbals, tambourine, cowbell, congas. */
export function renderLaDrum(note, rate) {
    const d = new Float32Array(Math.floor(rate * (DRUM_SECONDS[note] ?? 0.3))), r = random(note * 7);
    const metal = (t) => { let s = 0; for (const f of [317, 421, 567, 723, 889, 1117])
        s += Math.sin(2 * Math.PI * f * 2.7 * t) > 0 ? 1 : -1; return s / 6; };
    let x1 = 0, h1 = 0;
    const highpass = (x) => { const y = x - x1; x1 = x; const z = y - h1; h1 = y; return z; };
    let phase = 0;
    for (let i = 0; i < d.length; i++) {
        const t = i / rate;
        let s = 0;
        if (note === 36) {
            phase += 2 * Math.PI * (46 + 115 * Math.exp(-t / 0.032)) / rate;
            s = Math.tanh(1.6 * Math.sin(phase) * Math.exp(-t / 0.24)) + (r() * 2 - 1) * Math.exp(-t / 0.0018) * 0.5;
        }
        else if (note === 38)
            s = Math.sin(2 * Math.PI * 188 * t) * Math.exp(-t / 0.05) * 0.6 + Math.sin(2 * Math.PI * 331 * t) * Math.exp(-t / 0.035) * 0.3 + highpass(r() * 2 - 1) * Math.exp(-t / 0.085) * 0.9;
        else if (note === 42 || note === 46)
            s = highpass(metal(t) * 0.6 + (r() * 2 - 1) * 0.5) * Math.exp(-t / (note === 42 ? 0.02 : 0.17));
        else if (note === 37)
            s = Math.sin(2 * Math.PI * 1650 * t) * Math.exp(-t / 0.012) * 0.7 + highpass(r() * 2 - 1) * Math.exp(-t / 0.004);
        else if (note === 39) {
            const burst = [0, 0.011, 0.022, 0.034].reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) / (at === 0.034 ? 0.07 : 0.006)) : 0), 0);
            s = highpass(r() * 2 - 1) * burst * 0.8;
        }
        else if (note === 51)
            s = highpass(metal(t * 1.7) * 0.7 + (r() * 2 - 1) * 0.25) * Math.exp(-t / 0.5) * 0.7 + Math.sin(2 * Math.PI * 3100 * t) * Math.exp(-t / 0.3) * 0.15;
        else if (note === 54) {
            const shake = [0, 0.045].reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) / 0.05) : 0), 0);
            s = highpass(r() * 2 - 1) * shake * 0.6 + metal(t * 2.3) * Math.exp(-t / 0.08) * 0.15;
        }
        else if (note === 56) {
            const square = (f) => Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1;
            s = (square(562) + square(845)) * 0.5 * Math.exp(-t / 0.08);
        }
        else if (note === 63 || note === 64) {
            phase += 2 * Math.PI * (note === 63 ? 330 : 220) * (1 + 0.15 * Math.exp(-t / 0.01)) / rate;
            s = Math.sin(phase) * Math.exp(-t / (note === 63 ? 0.09 : 0.13)) + (r() * 2 - 1) * Math.exp(-t / 0.004) * 0.3;
        }
        else if (note === 49)
            s = highpass(metal(t * 1.13) * 0.5 + (r() * 2 - 1) * 0.7) * Math.exp(-t / 0.7) * Math.min(1, t / 0.002);
        else {
            phase += 2 * Math.PI * ({ 45: 98, 48: 128, 50: 160 }[note] ?? 120) * (1 + 0.5 * Math.exp(-t / 0.04)) / rate;
            s = Math.sin(phase) * Math.exp(-t / 0.22) + (r() * 2 - 1) * Math.exp(-t / 0.01) * 0.25;
        }
        d[i] = s;
    }
    return normalize(d);
}
function normalize(d) { let peak = 0; for (const v of d)
    peak = Math.max(peak, Math.abs(v)); if (peak > 0)
    for (let i = 0; i < d.length; i++)
        d[i] = d[i] * 0.9 / peak; return d; }
/** The output stage's transfer curve (LA_CHARACTER): soft saturation stepped to `bits`. */
export function laCharacterCurve(bits = LA_CHARACTER.bits, size = 1 << 15) {
    const curve = new Float32Array(size), steps = 2 ** (bits - 1), k = Math.tanh(LA_CHARACTER.drive);
    for (let i = 0; i < size; i++) {
        const x = i / (size - 1) * 2 - 1;
        curve[i] = Math.round(Math.tanh(LA_CHARACTER.drive * x) / k * steps) / steps;
    }
    return curve;
}
