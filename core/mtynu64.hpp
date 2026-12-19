// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II, the C++ engine: header-only, C++17, no dependencies. Our own LA-style synthesis (synth partials computed
// live, PCM partials from a pack of short samples cut from GeneralUser GS), with our own bank of 128 programs in the
// MT-32's order and a drum kit. Ported from the TypeScript engine in v2/src, and kept equal to it (tests/dump-voices.cpp,
// tests/check-voices.ts).
//
//   #include "core/mtynu64.hpp"
//   mtynu64::installPcmPack(bytes, size);          // once: v2/pack/mtynu64-pcm.bin (or the copy built into the plugin)
//   mtynu64::Synth synth(48000);                     // 16 MIDI channels; channel 10 plays the kit
//   synth.midi(message, size);                       // notes, program changes, controllers, pitch bend, reverb SysEx
//   synth.render(left, right, frames);
//
// One note on its own: mtynu64::renderNote(mtynu64::program(n), key, velocity, seconds) (stereo, at 32 kHz).
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <memory>
#include <vector>
#include "mtynu64-data.hpp"
#include "pcm.hpp"
#include "reverb.hpp"
#include "timbre.hpp"
#include "voice.hpp"

namespace mtynu64 {

/** The engine's own rate: notes render at 32 kHz, as on the MT-32. */
constexpr double kNoteRate = 32000;
constexpr int kPrograms = 128;

/** Rhythm level 0-100 to gain (measured on the format: level 100 is 0 dB, 50 about -14 dB). */
inline double rhythmGain(double level) {
  static const double t[8][2] = {{100, 0}, {90, -2.3}, {80, -4.5}, {70, -7.5}, {60, -10.5}, {50, -14.3}, {40, -18.8}, {20, -32.7}};
  if (level <= 0) return 0;
  for (int i = 1; i < 8; i++) if (level >= t[i][0]) { const double x0 = t[i - 1][0], y0 = t[i - 1][1], x1 = t[i][0], y1 = t[i][1]; return std::pow(10.0, (y1 + (y0 - y1) * (level - x1) / (x0 - x1)) / 20); }
  return std::pow(10.0, t[7][1] / 20) * level / 20;
}

/** Program 0-127 of our bank. */
inline const Timbre& program(int n) {
  static const std::vector<Timbre> all = [] { std::vector<Timbre> v; for (int i = 0; i < kPrograms; i++) v.push_back(parseTimbre(data::kBank + i * kTimbreBytes)); return v; }();
  return all[size_t(std::max(0, std::min(kPrograms - 1, n)))];
}
inline const char* programName(int n) { return data::kNames[std::max(0, std::min(kPrograms - 1, n))]; }
/** The kit piece on a key (24-108): its timbre, level as a gain, panpot (0-14, 14 left), reverb; null where the kit is silent. */
struct Drum { const Timbre* timbre; double gain; int pan; bool reverb; };
inline bool drum(int key, Drum& out) {
  static const std::vector<Timbre> kit = [] { std::vector<Timbre> v; for (int i = 0; i < data::kKitTimbres; i++) v.push_back(parseTimbre(data::kKit + i * kTimbreBytes)); return v; }();
  const int i = key - 24; if (i < 0 || i >= 85) return false;
  const int8_t* s = data::kKitSetup[i]; if (s[0] < 0 || s[0] >= data::kKitTimbres) return false;
  out = {&kit[size_t(s[0])], rhythmGain(s[1]), s[2], s[3] == 1}; return true;
}

/** One note, stereo, at kNoteRate: the key held for `hold` seconds at velocity 1-127, then released, rendered until it
 *  is silent (or `maxTail` seconds after the release). Pan is the panpot 0-14 (7 is the middle). */
inline void renderNote(const Timbre& t, int key, double velocity, double hold, std::vector<float>& left, std::vector<float>& right, double pan = 7, double maxTail = 6, double rate = kNoteRate) {
  NoteVoice voice(t, key, int(std::max(1.0, std::min(127.0, jsRound(velocity)))), rate); voice.pan = pan;
  const int on = int(std::max(1.0, jsRound(hold * rate))), max = on + int(jsRound(maxTail * rate)), block = 512; int n = 0;
  left.assign(size_t(max), 0.f); right.assign(size_t(max), 0.f);
  while (n < on) { const int len = std::min(block, on - n); voice.render(left.data(), n, len, right.data()); n += len; }
  voice.release();
  while (n < max && !voice.done()) { const int len = std::min(block, max - n); voice.render(left.data(), n, len, right.data()); n += len; }
  left.resize(size_t(n)); right.resize(size_t(n));
}

/** Windowed-sinc resampling from the engine's 32 kHz to the output rate (stereo, streaming). */
class Resampler {
 public:
  static constexpr int kHalf = 16, kPhases = 256;
  void setRates(double in, double out) {
    step_ = in / out; bypass_ = std::abs(step_ - 1) < 1e-12;
    const double fc = 0.5 * std::min(1.0, 1 / step_) * 0.92;  // cycles per input sample
    table_.assign(size_t((kPhases + 1) * 2 * kHalf), 0.0);
    for (int p = 0; p <= kPhases; p++) {
      const double frac = double(p) / kPhases; double sum = 0; double* h = &table_[size_t(p * 2 * kHalf)];
      for (int k = 0; k < 2 * kHalf; k++) {
        const double x = (k - kHalf + 1) - frac, u = x / kHalf;
        const double sinc = x == 0 ? 2 * fc : std::sin(2 * kPi * fc * x) / (kPi * x);
        const double w = std::abs(u) >= 1 ? 0 : 0.35875 + 0.48829 * std::cos(kPi * u) + 0.14128 * std::cos(2 * kPi * u) + 0.01168 * std::cos(3 * kPi * u);
        h[k] = sinc * w; sum += h[k];
      }
      for (int k = 0; k < 2 * kHalf; k++) h[k] /= sum;
    }
    reset();
  }
  void reset() { inL_.assign(size_t(kHalf), 0.f); inR_.assign(size_t(kHalf), 0.f); pos_ = kHalf - 1; }
  /** Fills `frames` output samples, asking `source(l, r, n)` for more input as it needs it. */
  template <class Source> void process(float* outL, float* outR, int frames, Source&& source) {
    if (bypass_) { source(outL, outR, frames); return; }
    for (int f = 0; f < frames; f++) {
      const int i = int(pos_); const double frac = pos_ - i;
      while (int(inL_.size()) <= i + kHalf) { const size_t at = inL_.size(); inL_.resize(at + 64); inR_.resize(at + 64); source(&inL_[at], &inR_[at], 64); }
      const double pf = frac * kPhases; const int p = std::min(kPhases - 1, int(pf)); const double t = pf - p;
      const double* h0 = &table_[size_t(p * 2 * kHalf)]; const double* h1 = h0 + 2 * kHalf; double l = 0, r = 0;
      for (int k = 0; k < 2 * kHalf; k++) { const double h = h0[k] + (h1[k] - h0[k]) * t; const size_t j = size_t(i - kHalf + 1 + k); l += h * inL_[j]; r += h * inR_[j]; }
      outL[f] = float(l); outR[f] = float(r); pos_ += step_;
    }
    const int drop = int(pos_) - kHalf; if (drop > 256) { inL_.erase(inL_.begin(), inL_.begin() + drop); inR_.erase(inR_.begin(), inR_.begin() + drop); pos_ -= drop; }
  }

 private:
  double step_ = 1, pos_ = 0; bool bypass_ = true; std::vector<double> table_; std::vector<float> inL_, inR_;
};

/**
 * A 16-part MIDI synth on MTynu64 II: each channel plays a program of our bank (MIDI program change; the MT-32's
 * numbering, or General MIDI with gmPrograms), channel 10 plays the kit. Volume (CC 7), expression (CC 11), pan (CC 10;
 * on the MT-32 127 is left), sustain (CC 64), pitch bend and its range (RPN 0), all-notes-off, and the MT-32 reverb
 * SysEx. Up to 32 notes. Not thread-safe: call it from the audio thread. installPcmPack() before the first note.
 */
class Synth {
 public:
  /** Master gain. */
  double volume = 1;
  /** Read program changes as General MIDI programs (mapped to the nearest of our programs). */
  bool gmPrograms = false;
  /** Bend range in semitones for channels whose RPN 0 has not set one. */
  double bendRange = 2;
  int maxVoices = 32;

  explicit Synth(double outputRate = 48000) : reverb_(kNoteRate), output_(kNoteRate) { setOutputRate(outputRate); reset(); }
  void setOutputRate(double rate) { resampler_.setRates(kNoteRate, rate > 0 ? rate : 48000); }
  void setReverb(int mode, int time, int level) { reverb_.set(mode, time, level); }
  ReverbSettings reverb() const { return reverb_.settings(); }
  void setRetro(bool on) { output_.retro = on; }
  bool retro() const { return output_.retro; }

  /** Every channel back to power-on (program 0, controllers, pans) and all notes off at once. */
  void reset() {
    for (int c = 0; c < 16; c++) { parts_[c] = Part(); parts_[c].pan = c < 8 ? kPartPanDefault[c] : kPanCenter; }
    voices_.clear(); resampler_.reset();
  }
  /** The program of every melodic channel (a host's program selector; a MIDI program change still sets one channel). */
  void setProgramAll(int p) { for (int c = 0; c < 16; c++) if (c != 9) parts_[c].program = std::max(0, std::min(127, p)); }
  int programOf(int channel) const { return parts_[channel & 15].program; }

  void noteOn(int ch, int key, int vel) {
    ch &= 15; if (vel <= 0) { noteOff(ch, key); return; }
    for (Voice& v : voices_) if (v.ch == ch && v.key == key && v.keyDown) { v.keyDown = false; v.note->release(); }
    Voice v; v.ch = ch; v.key = key; v.order = order_++;
    if (ch == 9) {
      Drum d; if (!drum(key, d)) return;
      v.note = std::make_unique<NoteVoice>(*d.timbre, key, std::min(127, vel), kNoteRate); v.note->pan = d.pan; v.gain = d.gain; v.reverb = d.reverb;
    } else {
      v.note = std::make_unique<NoteVoice>(program(parts_[ch].program), key, std::min(127, vel), kNoteRate); v.note->pan = parts_[ch].pan; v.note->bend = bendOf(ch);
    }
    if (int(voices_.size()) >= maxVoices) steal();
    voices_.push_back(std::move(v));
  }
  void noteOff(int ch, int key) {
    ch &= 15;
    for (Voice& v : voices_) if (v.ch == ch && v.key == key && v.keyDown) { v.keyDown = false; if (parts_[ch].sustain) v.sustained = true; else v.note->release(); }
  }
  void programChange(int ch, int p) { ch &= 15; if (ch == 9) return; p &= 127; parts_[ch].program = gmPrograms ? data::kGmProgram[p] : p; }
  /** Pitch bend, 14 bits (8192 is the middle). */
  void pitchBend(int ch, int value) { ch &= 15; parts_[ch].wheel = (std::max(0, std::min(16383, value)) - 8192) / 8192.0; applyBend(ch); }
  void controlChange(int ch, int cc, int value) {
    ch &= 15; Part& p = parts_[ch]; value &= 127;
    switch (cc) {
      case 7: p.volume = value; break;
      case 11: p.expression = value; break;
      case 10: p.pan = panFromCc(value); break;
      case 64: p.sustain = value >= 64; if (!p.sustain) for (Voice& v : voices_) if (v.ch == ch && v.sustained) { v.sustained = false; v.note->release(); } break;
      case 101: p.rpnMsb = value; break;
      case 100: p.rpnLsb = value; break;
      case 6: if (p.rpnMsb == 0 && p.rpnLsb == 0) { p.range = value; applyBend(ch); } break;
      case 120: for (size_t i = voices_.size(); i-- > 0;) if (voices_[i].ch == ch) voices_.erase(voices_.begin() + long(i)); break;
      case 121: p.expression = 127; p.wheel = 0; p.sustain = false; p.rpnMsb = p.rpnLsb = 127; applyBend(ch); controlChange(ch, 64, 0); break;
      case 123: for (Voice& v : voices_) if (v.ch == ch && (v.keyDown || v.sustained)) { v.keyDown = v.sustained = false; v.note->release(); } break;
    }
  }
  void allSoundOff() { voices_.clear(); }
  /** One MIDI message: a channel message (status byte first) or a SysEx (F0 ... F7; the MT-32 reverb settings). */
  void midi(const uint8_t* m, size_t size) {
    if (!size) return;
    if (m[0] == 0xF0) { ReverbSettings s = reverb_.settings(); if (reverbSysex(m, size, s)) reverb_.set(s.mode, s.time, s.level); return; }
    const int status = m[0] & 0xF0, ch = m[0] & 15, a = size > 1 ? m[1] & 127 : 0, b = size > 2 ? m[2] & 127 : 0;
    switch (status) {
      case 0x90: noteOn(ch, a, b); break;
      case 0x80: noteOff(ch, a); break;
      case 0xB0: controlChange(ch, a, b); break;
      case 0xC0: programChange(ch, a); break;
      case 0xE0: pitchBend(ch, a | b << 7); break;
    }
  }
  int activeVoices() const { return int(voices_.size()); }

  /** Renders `frames` stereo samples at the output rate (it overwrites). */
  void render(float* left, float* right, int frames) {
    resampler_.process(left, right, frames, [this](float* l, float* r, int n) { renderEngine(l, r, n); });
  }

 private:
  struct Part {
    int program = 0, volume = 100, expression = 127, pan = kPanCenter, rpnMsb = 127, rpnLsb = 127; double wheel = 0, range = -1; bool sustain = false;
    double gain() const { const double v = volume / 100.0, e = expression / 127.0; return v * v * e * e; }
  };
  struct Voice { std::unique_ptr<NoteVoice> note; int ch = 0, key = 0; bool keyDown = true, sustained = false, reverb = true; double gain = 1; uint64_t order = 0; };

  double bendOf(int ch) const { return parts_[ch].wheel * (parts_[ch].range >= 0 ? parts_[ch].range : bendRange); }
  void applyBend(int ch) { if (ch == 9) return; const double b = bendOf(ch); for (Voice& v : voices_) if (v.ch == ch) v.note->bend = b; }
  void steal() {
    size_t best = voices_.size();
    for (size_t i = 0; i < voices_.size(); i++) if (voices_[i].note->released() && (best == voices_.size() || voices_[i].order < voices_[best].order)) best = i;
    if (best == voices_.size()) for (size_t i = 0; i < voices_.size(); i++) if (best == voices_.size() || voices_[i].order < voices_[best].order) best = i;
    if (best < voices_.size()) voices_.erase(voices_.begin() + long(best));
  }
  /** The mix at 32 kHz: the notes, the reverb on what they send (the middle of the mix), the output stage. */
  void renderEngine(float* left, float* right, int n) {
    for (int at = 0; at < n; at += 64) {
      const int len = std::min(64, n - at); float* l = left + at; float* r = right + at;
      std::fill(l, l + len, 0.f); std::fill(r, r + len, 0.f); std::fill(send_, send_ + len, 0.f);
      for (size_t i = 0; i < voices_.size();) {
        Voice& v = voices_[i]; v.note->render(tmpL_, 0, len, tmpR_);
        const double g = v.gain * parts_[v.ch].gain() * volume;
        for (int s = 0; s < len; s++) { const double a = tmpL_[s] * g, b = tmpR_[s] * g; l[s] += float(a); r[s] += float(b); if (v.reverb) send_[s] += float((a + b) * 0.5); }
        if (v.note->done()) voices_.erase(voices_.begin() + long(i)); else i++;
      }
      reverb_.process(send_, l, r, len); output_.process(l, r, len);
    }
  }

  Part parts_[16]; std::vector<Voice> voices_; uint64_t order_ = 0;
  Reverb reverb_; OutputStage output_; Resampler resampler_;
  float tmpL_[64] = {}, tmpR_[64] = {}, send_[64] = {};
};

}  // namespace mtynu64
