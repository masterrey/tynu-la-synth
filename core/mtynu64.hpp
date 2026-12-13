// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 DSP core: a header-only C++17 port of the Web Audio voice in web/src/synth.ts (and of the Tynu engine's
// packages/audio/src/retro.ts). No ROM, no recorded audio: oscillators, filters, envelopes and generated attacks.
//
//   mtynu64::Synth synth(48000);
//   synth.setProgram(0);              // a timbre of patches.hpp, or kDrumProgram
//   synth.noteOn(60, 100); ...; synth.noteOff(60);
//   synth.render(left, right, frames); // adds nothing: writes the block
//
// The filters follow the Web Audio BiquadFilterNode formulas (lowpass/highpass Q in dB), envelopes follow its
// automation curves, and the output stage is the same 11-bit soft saturation, so a patch sounds the same here and in
// the browser. The reverb is algorithmic (Freeverb-style) instead of the browser's convolution.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <functional>
#include <map>
#include <memory>
#include <vector>

namespace mtynu64 {

constexpr double kPi = 3.14159265358979323846;

// ------------------------------------------------------------------------------------------------ patch format

enum class Wave : uint8_t { Square, Pulse, Triangle, Sawtooth, Sine, Attack, Noise };
enum class AttackKind : uint8_t { None, Hammer, Breath, Mallet, Pop, Click, Timp, Hit, Pluck, Drum };
enum class FilterType : uint8_t { Lowpass, Highpass, Bandpass };
struct Point { float t, v; };

/** One partial (see web/src/la.ts LaPartial). Unused fields keep their defaults. */
struct Partial {
  Wave wave = Wave::Sine;
  AttackKind attack = AttackKind::None;
  float duty = 0.5f, ratio = 1.f, coarse = 0.f, fine = 0.f, level = 1.f;
  bool hasFilter = false; FilterType filterType = FilterType::Lowpass; bool filterHz = false;
  float octaves = 0.f, hz = 1000.f, resonance = 1.f;
  int filterPoints = 0; Point filterEnvelope[8] = {};
  bool hasAmp = false; int ampPoints = 0; Point amp[8] = {}; float release = 0.05f;
  float vibratoRate = 0.f, vibratoDepth = 0.f, vibratoDelay = 0.f;
  float tremoloRate = 0.f, tremoloDepth = 0.f;
};
/** A timbre: up to four partials in two pairs (summed or ring-modulated), its level, pan and reverb send. */
struct Patch {
  const char* id; const char* name; const char* category;
  float volume, pan, reverb;
  bool ring[2]; float ringGain;
  int partialCount; Partial partials[4];
};
/** A piece of the drum kit: one generated drum. */
struct DrumPiece { int note; const char* name; float volume, pan, level; };

// ------------------------------------------------------------------------------------------------ generated attacks

/** mulberry32, bit-exact with the JavaScript version, so attacks are the same on every host. */
struct Random {
  uint32_t a;
  explicit Random(uint32_t seed) : a(seed) {}
  double operator()() {
    a += 0x6D2B79F5u; uint32_t t = a;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return double(t ^ (t >> 14)) / 4294967296.0;
  }
};
inline double hz(double midi) { return 440.0 * std::pow(2.0, (midi - 69.0) / 12.0); }

/** The kit covers the whole General MIDI drum map: notes 35 to 81. */
constexpr int kFirstDrum = 35, kLastDrum = 81;
/** The kit piece a note plays: its own, or the nearest one. */
inline int drumNote(int midi) { return std::clamp(midi, kFirstDrum, kLastDrum); }
/** White noise for Noise partials: two seconds at `rate`, looped (laNoise in web/src/la.ts). */
inline std::vector<float> renderNoise(double rate) {
  Random r{0x0153u}; std::vector<float> d(std::max<size_t>(1, size_t(std::floor(rate * 2))));
  for (auto& v : d) v = float(r() * 2 - 1);
  return d;
}

namespace detail {
inline void resonate(std::vector<float>& out, double rate, const std::function<double(size_t)>& source, double frequency, double r) {
  const double w = 2 * kPi * std::min(frequency, rate * 0.45) / rate, a1 = 2 * r * std::cos(w), a2 = r * r;
  double y1 = 0, y2 = 0;
  for (size_t i = 0; i < out.size(); i++) { const double y = source(i) + a1 * y1 - a2 * y2; y2 = y1; y1 = y; out[i] = float(y); }
}
inline std::vector<float> normalize(std::vector<float> d) {
  float peak = 0; for (float v : d) peak = std::max(peak, std::fabs(v));
  if (peak > 0) for (float& v : d) v = float(double(v) * 0.9 / peak);
  return d;
}
inline double square(double x) { return std::sin(x) > 0 ? 1.0 : -1.0; }
}  // namespace detail

/** One piece of the drum kit (a note from kFirstDrum to kLastDrum), rendered at `rate`. */
inline std::vector<float> renderDrum(int note, double rate) {
  static const std::map<int, double> seconds = {{35, 0.5}, {36, 0.5}, {37, 0.08}, {38, 0.35}, {39, 0.3}, {40, 0.3}, {41, 0.55}, {42, 0.09}, {43, 0.5}, {44, 0.08}, {45, 0.5}, {46, 0.6}, {47, 0.45}, {48, 0.45}, {49, 2.2}, {50, 0.4}, {51, 1.4}, {52, 1.8}, {53, 1.2}, {54, 0.35}, {55, 1}, {56, 0.3}, {57, 2.2}, {58, 0.6}, {59, 1.4}, {60, 0.2}, {61, 0.25}, {62, 0.15}, {63, 0.35}, {64, 0.4}, {65, 0.4}, {66, 0.45}, {67, 0.5}, {68, 0.5}, {69, 0.15}, {70, 0.12}, {71, 0.15}, {72, 0.5}, {73, 0.15}, {74, 0.4}, {75, 0.1}, {76, 0.12}, {77, 0.12}, {78, 0.2}, {79, 0.4}, {80, 0.25}, {81, 1.6}};
  const auto found = seconds.find(note);
  std::vector<float> d(size_t(std::floor(rate * (found == seconds.end() ? 0.3 : found->second))));
  Random r{uint32_t(note * 7)};
  auto metal = [](double t) { double s = 0; for (double f : {317.0, 421.0, 567.0, 723.0, 889.0, 1117.0}) s += std::sin(2 * kPi * f * 2.7 * t) > 0 ? 1 : -1; return s / 6; };
  double x1 = 0, h1 = 0;
  auto highpass = [&](double x) { const double y = x - x1; x1 = x; const double z = y - h1; h1 = y; return z; };
  double phase = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const double t = double(i) / rate; double s = 0;
    if (note == 36) { phase += 2 * kPi * (46 + 115 * std::exp(-t / 0.032)) / rate; s = std::tanh(1.6 * std::sin(phase) * std::exp(-t / 0.24)) + (r() * 2 - 1) * std::exp(-t / 0.0018) * 0.5; }
    else if (note == 38) { const double a = std::sin(2 * kPi * 188 * t) * std::exp(-t / 0.05) * 0.6 + std::sin(2 * kPi * 331 * t) * std::exp(-t / 0.035) * 0.3; s = a + highpass(r() * 2 - 1) * std::exp(-t / 0.085) * 0.9; }
    else if (note == 42 || note == 46) { const double m = metal(t) * 0.6; s = highpass(m + (r() * 2 - 1) * 0.5) * std::exp(-t / (note == 42 ? 0.02 : 0.17)); }
    else if (note == 37) { const double a = std::sin(2 * kPi * 1650 * t) * std::exp(-t / 0.012) * 0.7; s = a + highpass(r() * 2 - 1) * std::exp(-t / 0.004); }
    else if (note == 39) { double burst = 0; for (double at : {0.0, 0.011, 0.022, 0.034}) burst += t >= at ? std::exp(-(t - at) / (at == 0.034 ? 0.07 : 0.006)) : 0; s = highpass(r() * 2 - 1) * burst * 0.8; }
    else if (note == 51) { const double m = metal(t * 1.7) * 0.7; s = highpass(m + (r() * 2 - 1) * 0.25) * std::exp(-t / 0.5) * 0.7 + std::sin(2 * kPi * 3100 * t) * std::exp(-t / 0.3) * 0.15; }
    else if (note == 54) { double shake = 0; for (double at : {0.0, 0.045}) shake += t >= at ? std::exp(-(t - at) / 0.05) : 0; s = highpass(r() * 2 - 1) * shake * 0.6 + metal(t * 2.3) * std::exp(-t / 0.08) * 0.15; }
    else if (note == 56) { s = (detail::square(2 * kPi * 562 * t) + detail::square(2 * kPi * 845 * t)) * 0.5 * std::exp(-t / 0.08); }
    else if (note == 63 || note == 64) { phase += 2 * kPi * (note == 63 ? 330 : 220) * (1 + 0.15 * std::exp(-t / 0.01)) / rate; s = std::sin(phase) * std::exp(-t / (note == 63 ? 0.09 : 0.13)) + (r() * 2 - 1) * std::exp(-t / 0.004) * 0.3; }
    else if (note == 49) { const double m = metal(t * 1.13) * 0.5; s = highpass(m + (r() * 2 - 1) * 0.7) * std::exp(-t / 0.7) * std::min(1.0, t / 0.002); }
    // The rest of the General MIDI drum map (35-81).
    else if (note == 35) { phase += 2 * kPi * (40 + 85 * std::exp(-t / 0.04)) / rate; s = std::tanh(1.4 * std::sin(phase) * std::exp(-t / 0.3)) + (r() * 2 - 1) * std::exp(-t / 0.0012) * 0.3; }
    else if (note == 40) { const double a = std::sin(2 * kPi * 225 * t) * std::exp(-t / 0.035) * 0.5; s = a + highpass(r() * 2 - 1) * std::exp(-t / 0.06) * 1.1; }
    else if (note == 44) { const double m = metal(t) * 0.5; s = highpass(m + (r() * 2 - 1) * 0.4) * std::exp(-t / 0.012) * std::min(1.0, t / 0.004); }
    else if (note == 52) { const double m = metal(t * 0.87) * 0.8; s = highpass(m + (r() * 2 - 1) * 0.5) * std::exp(-t / 0.45) * std::min(1.0, t / 0.002); }
    else if (note == 53) { const double a = (std::sin(2 * kPi * 1240 * t) + 0.5 * std::sin(2 * kPi * 1860 * t) + 0.3 * std::sin(2 * kPi * 3110 * t)) * std::exp(-t / 0.35) * 0.5; s = a + highpass(metal(t * 1.7)) * std::exp(-t / 0.05) * 0.2; }
    else if (note == 55) { const double m = metal(t * 1.41) * 0.5; s = highpass(m + (r() * 2 - 1) * 0.6) * std::exp(-t / 0.25) * std::min(1.0, t / 0.001); }
    else if (note == 57) { const double m = metal(t * 0.97) * 0.5; s = highpass(m + (r() * 2 - 1) * 0.7) * std::exp(-t / 0.85) * std::min(1.0, t / 0.002); }
    else if (note == 59) { const double m = metal(t * 1.52) * 0.7; s = highpass(m + (r() * 2 - 1) * 0.25) * std::exp(-t / 0.6) * 0.7 + std::sin(2 * kPi * 2700 * t) * std::exp(-t / 0.35) * 0.15; }
    else if (note == 58) { const double h = highpass(r() * 2 - 1); s = h * std::exp(-t / 0.3) * (0.55 + 0.45 * std::sin(2 * kPi * 31 * t)) + metal(t * 3.1) * std::exp(-t / 0.2) * 0.1; }
    else if (note >= 60 && note <= 62) {
      const double f = note == 60 ? 470 : note == 61 ? 350 : 330, decay = note == 60 ? 0.06 : note == 61 ? 0.08 : 0.035;
      phase += 2 * kPi * f * (1 + 0.12 * std::exp(-t / 0.008)) / rate; s = std::sin(phase) * std::exp(-t / decay) + (r() * 2 - 1) * std::exp(-t / 0.003) * 0.35;
    }
    else if (note == 65 || note == 66) { const double f = note == 65 ? 420 : 300, a = (std::sin(2 * kPi * f * t) + 0.3 * std::sin(2 * kPi * f * 2.41 * t)) * std::exp(-t / 0.16); s = a + highpass(r() * 2 - 1) * std::exp(-t / 0.02) * 0.5; }
    else if (note == 67 || note == 68) { const double f = note == 67 ? 910 : 680; s = (std::sin(2 * kPi * f * t) + 0.4 * std::sin(2 * kPi * f * 2.65 * t)) * std::exp(-t / 0.17); }
    else if (note == 69) s = highpass(r() * 2 - 1) * std::min(1.0, t / 0.012) * std::exp(-t / 0.04) * 0.8;
    else if (note == 70) s = highpass(r() * 2 - 1) * std::min(1.0, t / 0.004) * std::exp(-t / 0.025) * 0.8;
    else if (note == 71 || note == 72) s = std::sin(2 * kPi * 2350 * t + 0.9 * std::sin(2 * kPi * 55 * t)) * std::min(1.0, t / 0.01) * (note == 71 ? std::exp(-t / 0.05) : std::min(1.0, std::max(0.0, (0.45 - t) / 0.05)));
    else if (note == 73 || note == 74) { const double scrape = std::fmod(t * (note == 73 ? 95 : 60), 1.0) < 0.35 ? 1 : 0.15; s = highpass(r() * 2 - 1) * scrape * std::min(1.0, std::max(0.0, ((note == 73 ? 0.13 : 0.38) - t) / 0.03)) * 0.8; }
    else if (note == 75) s = std::sin(2 * kPi * 2500 * t) * std::exp(-t / 0.02);
    else if (note == 76 || note == 77) { const double f = note == 76 ? 1300 : 900; s = (std::sin(2 * kPi * f * t) + 0.25 * std::sin(2 * kPi * f * 2.8 * t)) * std::exp(-t / 0.025) + (r() * 2 - 1) * std::exp(-t / 0.002) * 0.3; }
    else if (note == 78 || note == 79) { phase += 2 * kPi * (note == 78 ? 700 - 300 * std::min(1.0, t / 0.15) : 320 + 300 * std::min(1.0, t / 0.3)) / rate; s = std::sin(phase) * std::min(1.0, t / 0.01) * std::exp(-t / (note == 78 ? 0.07 : 0.15)) + (r() * 2 - 1) * std::exp(-t / 0.01) * 0.1; }
    else if (note == 80 || note == 81) s = (std::sin(2 * kPi * 4410 * t) + 0.5 * std::sin(2 * kPi * 5590 * t) + 0.3 * std::sin(2 * kPi * 7120 * t)) * std::exp(-t / (note == 80 ? 0.04 : 0.5)) * std::min(1.0, t / 0.0005);
    else { const double f = note == 41 ? 82 : note == 43 ? 90 : note == 45 ? 98 : note == 47 ? 113 : note == 48 ? 128 : note == 50 ? 160 : 120; phase += 2 * kPi * f * (1 + 0.5 * std::exp(-t / 0.04)) / rate; s = std::sin(phase) * std::exp(-t / 0.22) + (r() * 2 - 1) * std::exp(-t / 0.01) * 0.25; }
    d[i] = float(s);
  }
  return detail::normalize(std::move(d));
}

/** A generated attack tuned to `midi` (or, for Drum, the nearest kit piece), normalized to a 0.9 peak. */
inline std::vector<float> renderAttack(AttackKind kind, int midi, double rate) {
  if (kind == AttackKind::Drum) return renderDrum(drumNote(midi), rate);
  double seconds = 0.03;
  switch (kind) {
    case AttackKind::Hammer: seconds = 0.3; break; case AttackKind::Breath: seconds = 0.14; break; case AttackKind::Mallet: seconds = 0.6; break;
    case AttackKind::Pop: seconds = 0.08; break; case AttackKind::Click: seconds = 0.03; break; case AttackKind::Timp: seconds = 2; break;
    case AttackKind::Hit: seconds = 0.4; break; case AttackKind::Pluck: seconds = 1.6; break; default: break;
  }
  const double f = hz(midi);
  std::vector<float> d(size_t(std::floor(rate * seconds)));
  switch (kind) {
    case AttackKind::Hammer: {
      Random r{uint32_t(midi)}; double lp = 0;
      for (size_t i = 0; i < d.size(); i++) {
        const double t = double(i) / rate; lp += ((r() * 2 - 1) - lp) * 0.35; double s = lp * std::exp(-t / 0.004) * 0.9;
        for (int k = 1; k <= 7; k++) s += std::sin(2 * kPi * k * f * (1 + 0.0005 * k * k) * t) * std::exp(-t / (0.12 / k)) / k;
        d[i] = float(s * std::min(1.0, t / 0.0008));
      }
      break;
    }
    case AttackKind::Breath: { Random r{uint32_t(midi + 3)}; detail::resonate(d, rate, [&](size_t i) { const double t = double(i) / rate; return (r() * 2 - 1) * std::min(1.0, t / 0.012) * std::exp(-t / 0.04); }, f * 2.5, 0.985); break; }
    case AttackKind::Mallet: {
      Random r{uint32_t(midi + 5)};
      for (size_t i = 0; i < d.size(); i++) { const double t = double(i) / rate; const double a = std::sin(2 * kPi * f * t) * std::exp(-t / 0.3) + 0.6 * std::sin(2 * kPi * f * 3.93 * t) * std::exp(-t / 0.06); d[i] = float(a + 0.4 * (r() * 2 - 1) * std::exp(-t / 0.0015)); }
      break;
    }
    case AttackKind::Pop: { Random r{uint32_t(midi + 13)}; detail::resonate(d, rate, [&](size_t i) { return (r() * 2 - 1) * std::exp(-double(i) / rate / 0.0025); }, std::min(f * 8, 5000.0), 0.97); break; }
    case AttackKind::Click: {
      Random r{uint32_t(midi + 17)}; double lp = 0;
      for (size_t i = 0; i < d.size(); i++) { const double t = double(i) / rate; lp += ((r() * 2 - 1) - lp) * 0.5; d[i] = float(lp * std::exp(-t / 0.003) + std::sin(2 * kPi * f * 4 * t) * std::exp(-t / 0.006) * 0.5); }
      break;
    }
    case AttackKind::Timp: {
      Random r{uint32_t(midi + 19)}; double phase = 0, lp = 0;
      for (size_t i = 0; i < d.size(); i++) {
        const double t = double(i) / rate; phase += 2 * kPi * f * (1 + 0.04 * std::exp(-t / 0.08)) / rate; lp += ((r() * 2 - 1) - lp) * 0.08;
        d[i] = float((std::sin(phase) + 0.35 * std::sin(phase * 1.5) * std::exp(-t / 0.3)) * std::exp(-t / 0.7) + lp * std::exp(-t / 0.05) * 2);
      }
      break;
    }
    case AttackKind::Hit: {
      // The three resonators read the same noise source one after another, as in JavaScript.
      Random r{uint32_t(midi + 23)}; std::vector<float> a(d.size()), b(d.size());
      auto source = [&](size_t i) { return (r() * 2 - 1) * std::exp(-double(i) / rate / 0.06); };
      detail::resonate(d, rate, source, f * 2, 0.995); detail::resonate(a, rate, source, f * 3, 0.995); detail::resonate(b, rate, source, f * 4, 0.993);
      for (size_t i = 0; i < d.size(); i++) d[i] = float(double(d[i]) + double(a[i]) * 0.8 + double(b[i]) * 0.6);
      break;
    }
    case AttackKind::Pluck: {
      Random r{uint32_t(midi + 9)}; const size_t period = size_t(std::max(2.0, std::round(rate / f))); double lp = 0;
      for (size_t i = 0; i < period && i < d.size(); i++) { lp += ((r() * 2 - 1) - lp) * 0.6; d[i] = float(lp); }
      for (size_t i = period; i < d.size(); i++) d[i] = float(0.5 * (double(d[i - period]) + double(d[i - period + 1])) * 0.9965);
      for (size_t i = 0; i < d.size(); i++) d[i] = float(double(d[i]) * std::min(1.0, double(i) / (rate * 0.0005)));
      break;
    }
    default: break;
  }
  return detail::normalize(std::move(d));
}

// ------------------------------------------------------------------------------------------------ building blocks

/** Web Audio BiquadFilterNode (Audio EQ Cookbook; lowpass and highpass take Q in dB, bandpass a plain Q). */
struct Biquad {
  double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  void set(FilterType type, double frequency, double q, double rate) {
    const double w0 = 2 * kPi * std::clamp(frequency, 1.0, rate / 2 - 1) / rate, cosw = std::cos(w0), sinw = std::sin(w0);
    double nb0, nb1, nb2, na0, na1, na2;
    if (type == FilterType::Bandpass) {
      const double alpha = sinw / (2 * std::max(q, 1e-4));
      nb0 = alpha; nb1 = 0; nb2 = -alpha; na0 = 1 + alpha; na1 = -2 * cosw; na2 = 1 - alpha;
    } else {
      const double alpha = sinw / (2 * std::pow(10.0, q / 20));
      if (type == FilterType::Lowpass) { nb0 = (1 - cosw) / 2; nb1 = 1 - cosw; nb2 = (1 - cosw) / 2; }
      else { nb0 = (1 + cosw) / 2; nb1 = -(1 + cosw); nb2 = (1 + cosw) / 2; }
      na0 = 1 + alpha; na1 = -2 * cosw; na2 = 1 - alpha;
    }
    b0 = nb0 / na0; b1 = nb1 / na0; b2 = nb2 / na0; a1 = na1 / na0; a2 = na2 / na0;
  }
  double process(double x) { const double y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }
};

inline double polyBlep(double t, double dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
/**
 * Web Audio normalizes its band-limited waves to a peak of 1, Gibbs overshoot included, so its square and sawtooth
 * play at about 0.845 of the ideal wave (measured in Chrome: -1.46 dB) and a pulse at idealPeak / bandLimitedPeak.
 */
constexpr double kBuiltinScale = 0.8453;
/** The Web Audio scale of a pulse of `duty` built from 63 harmonics (as web/src/synth.ts builds it). */
inline double pulseScale(double duty) {
  double peak = 0;
  for (int i = 0; i < 4096; i++) {
    const double t = double(i) / 4096; double x = 0;
    for (int n = 1; n < 64; n++) x += std::sin(2 * kPi * n * duty) / (kPi * n) * std::cos(2 * kPi * n * t) + (1 - std::cos(2 * kPi * n * duty)) / (kPi * n) * std::sin(2 * kPi * n * t);
    peak = std::max(peak, std::fabs(x));
  }
  return std::max(1 - duty, duty) / peak;
}
/** One sample of a band-limited oscillator at `phase` (0-1) advancing `dt` per sample (peak 1, before kBuiltinScale). */
inline double oscillator(Wave wave, double phase, double dt, double duty) {
  switch (wave) {
    case Wave::Sine: return std::sin(2 * kPi * phase);
    // Same phase as the Web Audio waves (Fourier sine series): they start at 0 and rise. Two partials that sum
    // depend on it, so the phase is part of the sound.
    case Wave::Triangle: { const double p = std::fmod(phase + 0.25, 1.0); return 1 - 4 * std::fabs(p - 0.5); }
    case Wave::Sawtooth: { const double p = std::fmod(phase + 0.5, 1.0); return 2 * p - 1 - polyBlep(p, dt); }
    case Wave::Square: { double v = phase < 0.5 ? 1 : -1; v += polyBlep(phase, dt); v -= polyBlep(std::fmod(phase + 0.5, 1.0), dt); return v; }
    case Wave::Pulse: {
      // No DC and a peak of 1, like the normalized Web Audio periodic wave.
      double v = phase < duty ? 1 : -1; v += polyBlep(phase, dt); v -= polyBlep(std::fmod(phase + 1 - duty, 1.0), dt);
      return (v - (2 * duty - 1)) / std::max(2 - 2 * duty, 2 * duty);
    }
    default: return 0;
  }
}
/** Linear envelope: points [seconds, value], held after the last. */
inline double envelopeAt(const Point* points, int count, double time) {
  if (count <= 0) return 0;
  if (time <= points[0].t) return points[0].v;
  for (int i = 1; i < count; i++) if (time <= points[i].t) { const double span = points[i].t - points[i - 1].t; return points[i - 1].v + (points[i].v - points[i - 1].v) * (time - points[i - 1].t) / (span > 0 ? span : 1); }
  return points[count - 1].v;
}

/** The machine's output stage: two gentle lowpasses (13.5 kHz) and soft saturation stepped to 11 bits. */
class Character {
 public:
  void prepare(double rate) {
    for (auto& f : filters) f.set(FilterType::Lowpass, std::min(13500.0, rate / 2 - 1), 0.6, rate);
    const int steps = 1 << 10; const double drive = 1.15, k = std::tanh(drive);
    curve.resize(1 << 15);
    for (size_t i = 0; i < curve.size(); i++) { const double x = double(i) / double(curve.size() - 1) * 2 - 1; curve[i] = float(std::round(std::tanh(drive * x) / k * steps) / steps); }
  }
  double process(int channel, double x) {
    x = filters[channel * 2 + 1].process(filters[channel * 2].process(x));
    // WaveShaperNode: the input -1..1 indexes the curve, interpolated linearly; beyond it the ends hold.
    const double position = (std::clamp(x, -1.0, 1.0) + 1) / 2 * double(curve.size() - 1);
    const size_t index = std::min(size_t(position), curve.size() - 2); const double frac = position - double(index);
    return curve[index] + (curve[index + 1] - curve[index]) * frac;
  }
 private:
  std::array<Biquad, 4> filters;
  std::vector<float> curve;
};

/** A Freeverb-style stereo reverb (Jezar's public-domain design): 8 combs and 4 allpasses per side. */
class Reverb {
 public:
  void prepare(double rate) {
    static const int combs[8] = {1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617}, allpasses[4] = {556, 441, 341, 225};
    const double scale = rate / 44100.0;
    for (int side = 0; side < 2; side++) {
      for (int i = 0; i < 8; i++) comb[side][i].buffer.assign(size_t((combs[i] + side * 23) * scale), 0.f);
      for (int i = 0; i < 4; i++) allpass[side][i].buffer.assign(size_t((allpasses[i] + side * 23) * scale), 0.f);
    }
    setSeconds(seconds);
  }
  /** Decay time, roughly to -60 dB. */
  void setSeconds(double value) { seconds = value; feedback = std::clamp(0.7 + 0.28 * std::tanh((value - 0.5) / 2.5), 0.7, 0.985); }
  void process(double input, double& left, double& right) {
    const double in = input * 0.015;
    double out[2] = {0, 0};
    for (int side = 0; side < 2; side++) {
      for (auto& c : comb[side]) { float& slot = c.buffer[c.index]; const double y = slot; c.store = y * (1 - damp) + c.store * damp; slot = float(in + c.store * feedback); if (++c.index >= c.buffer.size()) c.index = 0; out[side] += y; }
      for (auto& a : allpass[side]) { float& slot = a.buffer[a.index]; const double buffered = slot; const double y = -out[side] + buffered; slot = float(out[side] + buffered * 0.5); if (++a.index >= a.buffer.size()) a.index = 0; out[side] = y; }
    }
    left = out[0]; right = out[1];
  }
 private:
  struct Line { std::vector<float> buffer; size_t index = 0; double store = 0; };
  std::array<std::array<Line, 8>, 2> comb; std::array<std::array<Line, 4>, 2> allpass;
  double seconds = 2, feedback = 0.84, damp = 0.25;
};

// ------------------------------------------------------------------------------------------------ the synthesizer

/**
 * Polyphonic MTynu64: timbres (patches) and the drum kit, note on/off with velocity, sustain pedal, pitch bend, a
 * reverb send per timbre and the output stage. Not thread-safe: call everything from the audio thread.
 */
class Synth {
 public:
  static constexpr int kMaxVoices = 32;

  Synth(const Patch* patches, int patchCount, const DrumPiece* kit, int kitCount, float kitReverb, double rate = 48000)
      : patches_(patches), patchCount_(patchCount), kit_(kit), kitCount_(kitCount), kitReverb_(kitReverb) { setSampleRate(rate); }

  void setSampleRate(double rate) { rate_ = rate; noise_ = renderNoise(rate); character_.prepare(rate); reverb_.prepare(rate); attacks_.clear(); allSoundOff(); }
  /** A timbre index, or patchCount() for the drum kit. */
  void setProgram(int program) { program_ = std::clamp(program, 0, patchCount_); }
  int program() const { return program_; }
  int patchCount() const { return patchCount_; }
  bool drums() const { return program_ == patchCount_; }
  /** Output level (linear). */
  float volume = 0.5f;
  /** Times each timbre's own reverb send (0 = dry). */
  float reverbAmount = 1.f;
  void setReverbSeconds(double seconds) { reverb_.setSeconds(seconds); }
  /** The output stage on or off. */
  bool character = true;
  /** Pitch bend range in semitones. */
  float bendRange = 2.f;

  void noteOn(int key, int velocity) {
    if (velocity <= 0) { noteOff(key); return; }
    for (auto& v : voices_) if (v.active && v.key == key && v.held) release(v);
    Voice* slot = nullptr;
    for (auto& v : voices_) if (!v.active) { slot = &v; break; }
    if (!slot) { slot = &voices_[0]; for (auto& v : voices_) if (v.age < slot->age) slot = &v; }
    start(*slot, key, velocity / 127.f);
  }
  void noteOff(int key) { for (auto& v : voices_) if (v.active && v.key == key && v.held) { if (sustain_) v.sustained = true; else release(v); } }
  void setSustain(bool down) { sustain_ = down; if (!down) for (auto& v : voices_) if (v.active && v.held && v.sustained) release(v); }
  /** Pitch bend, -1..1. */
  void setPitchBend(double amount) { bendCents_ = amount * bendRange * 100; }
  void allNotesOff() { for (auto& v : voices_) if (v.active && v.held) release(v); }
  void allSoundOff() { for (auto& v : voices_) v.active = false; }

  /** Renders `frames` stereo samples (overwrites). */
  void render(float* left, float* right, int frames) {
    const double bend = std::pow(2.0, bendCents_ / 1200);
    for (int i = 0; i < frames; i++) {
      double dryL = 0, dryR = 0, send = 0;
      for (auto& v : voices_) if (v.active) { double l, r; renderVoice(v, bend, l, r); dryL += l; dryR += r; send += (l + r) * v.send; }
      double wetL = 0, wetR = 0; reverb_.process(send, wetL, wetR);
      if (character) { dryL = character_.process(0, dryL); dryR = character_.process(1, dryR); }
      left[i] = float((dryL + wetL) * volume); right[i] = float((dryR + wetR) * volume);
    }
  }

 private:
  struct PartialState { size_t noisePos = 0; double phase = 0, vibratoPhase = 0, tremoloPhase = 0, releaseLevel = 0, attackPos = 0, scale = 1; Biquad filter; const std::vector<float>* attack = nullptr; };
  struct Voice {
    bool active = false, held = false, sustained = false; int key = 0; uint64_t age = 0;
    Patch patch{}; double f0 = 0, level = 0, gainL = 1, gainR = 1, send = 0;
    int64_t time = 0, releasedAt = -1, stopAt = 0;
    std::array<PartialState, 4> partials;
  };

  void start(Voice& v, int key, float velocity) {
    v = Voice{}; v.active = true; v.held = true; v.key = key; v.age = ++clock_;
    int pitch = key; float pan, gain, reverb;
    if (drums()) {
      const int note = drumNote(key); const DrumPiece* piece = &kit_[0];
      for (int i = 0; i < kitCount_; i++) if (kit_[i].note == note) piece = &kit_[i];
      Patch p{}; p.partialCount = 1; p.partials[0].wave = Wave::Attack; p.partials[0].attack = AttackKind::Drum; p.partials[0].level = piece->level;
      v.patch = p; pitch = piece->note; pan = piece->pan; gain = piece->volume; reverb = kitReverb_;
    } else { v.patch = patches_[program_]; pan = v.patch.pan; gain = v.patch.volume; reverb = v.patch.reverb; }
    v.f0 = hz(pitch); v.level = velocity * gain; v.send = reverb * reverbAmount;
    // Like Web Audio: a centered voice is upmixed at full level; a panned one goes through an equal-power panner.
    if (pan != 0) { const double x = (pan + 1) / 2 * kPi / 2; v.gainL = std::cos(x); v.gainR = std::sin(x); }
    double longest = 0.05;
    for (int i = 0; i < v.patch.partialCount; i++) {
      const Partial& p = v.patch.partials[i]; auto& s = v.partials[i];
      if (p.wave == Wave::Attack) { s.attack = &attack(p.attack, pitch); longest = std::max(longest, double(s.attack->size()) / rate_ * 1.5 + 0.05); }
      else {
        updateFilter(v, i, 0);
        if (p.wave == Wave::Square || p.wave == Wave::Sawtooth) s.scale = kBuiltinScale;
        else if (p.wave == Wave::Pulse) { const int duty = int(std::lround(p.duty * 1000)); auto found = pulseScales_.find(duty); if (found == pulseScales_.end()) found = pulseScales_.emplace(duty, pulseScale(duty / 1000.0)).first; s.scale = found->second; }
      }
    }
    v.stopAt = int64_t(longest * rate_);
  }
  void release(Voice& v) {
    v.held = false; v.sustained = false; v.releasedAt = v.time; double release = 0.05;
    for (int i = 0; i < v.patch.partialCount; i++) {
      const Partial& p = v.patch.partials[i]; if (p.wave == Wave::Attack) continue;
      release = std::max(release, double(p.hasAmp ? p.release : 0.05f));
      v.partials[i].releaseLevel = ampHeld(p, double(v.time) / rate_);
    }
    v.stopAt = std::max(v.stopAt, v.time + int64_t((release * 1.6 + 0.05) * rate_));
  }
  static double ampHeld(const Partial& p, double t) { return p.hasAmp ? envelopeAt(p.amp, p.ampPoints, t) * p.level : p.level; }
  double cutoff(const Voice& v, const Partial& p, double octaves) const {
    const double top = std::min(18000.0, rate_ / 2 - 1);
    return std::clamp(p.filterHz ? p.hz * std::pow(2.0, octaves) : v.f0 * std::pow(2.0, p.octaves + octaves), 30.0, top);
  }
  /** The filter cutoff at `t`: exponential ramps between the envelope's points (Web Audio exponentialRampToValueAtTime). */
  void updateFilter(Voice& v, int index, double t) {
    const Partial& p = v.patch.partials[index]; if (!p.hasFilter) return;
    double frequency;
    if (p.filterPoints == 0) frequency = cutoff(v, p, 0);
    else if (t <= p.filterEnvelope[0].t || p.filterPoints == 1) frequency = cutoff(v, p, p.filterEnvelope[0].v);
    else {
      frequency = cutoff(v, p, p.filterEnvelope[p.filterPoints - 1].v);
      for (int i = 1; i < p.filterPoints; i++) if (t <= p.filterEnvelope[i].t) {
        const Point a = p.filterEnvelope[i - 1], b = p.filterEnvelope[i];
        if (b.t <= a.t) { frequency = cutoff(v, p, b.v); break; }
        const double from = cutoff(v, p, a.v), to = cutoff(v, p, b.v);
        frequency = from * std::pow(to / from, (t - a.t) / (b.t - a.t)); break;
      }
    }
    v.partials[index].filter.set(p.filterType, frequency, p.resonance, rate_);
  }
  void renderVoice(Voice& v, double bend, double& left, double& right) {
    const double t = double(v.time) / rate_;
    double outs[4] = {0, 0, 0, 0};
    for (int i = 0; i < v.patch.partialCount; i++) {
      const Partial& p = v.patch.partials[i]; auto& s = v.partials[i]; double x = 0;
      if (p.wave == Wave::Attack) {
        const auto& data = *s.attack; const size_t at = size_t(s.attackPos);
        if (at + 1 < data.size()) { const double frac = s.attackPos - double(at); x = (data[at] + (data[at + 1] - data[at]) * frac) * p.level; }
        s.attackPos += bend;
      } else {
        double f = v.f0 * p.ratio * std::pow(2.0, (p.coarse * 100 + p.fine) / 1200);
        if (p.wave == Wave::Noise) {
          // No pitch: the looped noise plays at the sample rate, coloured by the filter (which follows the note).
          x = noise_[s.noisePos]; if (++s.noisePos >= noise_.size()) s.noisePos = 0;
        } else {
        if (p.vibratoRate > 0 && p.vibratoDepth > 0) {
          const double ramp = std::clamp((t - p.vibratoDelay) / 0.4, 0.0, 1.0);
          f += std::sin(2 * kPi * s.vibratoPhase) * f * (std::pow(2.0, p.vibratoDepth / 12) - 1) * ramp; s.vibratoPhase += p.vibratoRate / rate_;
        }
        const double dt = std::min(0.5, f * bend / rate_);
        x = oscillator(p.wave, s.phase, dt, p.duty) * s.scale; s.phase += dt; if (s.phase >= 1) s.phase -= 1;
        }
        if (p.hasFilter) { if ((v.time & 15) == 0 && p.filterPoints > 1) updateFilter(v, i, t); x = s.filter.process(x); }
        double amp;
        if (v.releasedAt < 0) amp = ampHeld(p, t);
        else amp = s.releaseLevel * std::exp(-(double(v.time - v.releasedAt) / rate_) / std::max(0.001, double(p.hasAmp ? p.release : 0.05f) / 3));
        x *= amp;
      }
      if (p.tremoloRate > 0 && p.tremoloDepth > 0) { x *= 1 - p.tremoloDepth / 2 + p.tremoloDepth / 2 * std::sin(2 * kPi * s.tremoloPhase); s.tremoloPhase += p.tremoloRate / rate_; }
      outs[i] = x;
    }
    double sum = 0;
    for (int pair = 0; pair < 2; pair++) {
      const int a = 2 * pair, b = a + 1; if (a >= v.patch.partialCount) continue;
      if (b < v.patch.partialCount && v.patch.ring[pair]) sum += outs[a] * outs[b] * v.patch.ringGain;
      else sum += outs[a] + (b < v.patch.partialCount ? outs[b] : 0);
    }
    const double out = sum * v.level; left = out * v.gainL; right = out * v.gainR;
    if (++v.time >= v.stopAt && !v.held) v.active = false;
    // A held voice whose attacks have all ended keeps sounding only through its oscillators.
  }
  const std::vector<float>& attack(AttackKind kind, int midi) {
    const int key = int(kind) * 256 + midi; auto found = attacks_.find(key);
    if (found == attacks_.end()) found = attacks_.emplace(key, renderAttack(kind, midi, rate_)).first;
    return found->second;
  }

  const Patch* patches_; int patchCount_; const DrumPiece* kit_; int kitCount_; float kitReverb_;
  double rate_ = 48000, bendCents_ = 0; int program_ = 0; bool sustain_ = false; uint64_t clock_ = 0;
  std::array<Voice, kMaxVoices> voices_{};
  std::map<int, std::vector<float>> attacks_; std::vector<float> noise_; std::map<int, double> pulseScales_;
  Character character_; Reverb reverb_;
};

}  // namespace mtynu64
