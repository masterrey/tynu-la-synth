// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II: one playing note of a timbre (C++ port of v2/src/voice.ts). Our own model, from curves measured on the
// format (docs: v2/docs/ESTUDO.md §4): envelopes ramp in the 0-100 level scale, levels map to dB by a measured table,
// the synth partials are an additive oscillator with the filter built into the harmonic amplitudes, the PCM partials
// play pcm.hpp's waves. A NoteVoice renders block by block and hears the key going up when it happens.
#pragma once
#include <algorithm>
#include <cmath>
#include <limits>
#include <map>
#include <memory>
#include <mutex>
#include <vector>
#include "pcm.hpp"
#include "timbre.hpp"

namespace mtynu64 {

namespace detail {

using Table = std::vector<std::pair<double, double>>;
inline double lerpTable(const Table& pts, double x) {
  if (x <= pts[0].first) return pts[0].second;
  for (size_t i = 1; i < pts.size(); i++) if (x <= pts[i].first) { const auto [x0, y0] = pts[i - 1]; const auto [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return pts.back().second;
}
inline Table logOf(const Table& t) { Table out; for (auto [a, b] : t) out.push_back({a, std::log(std::max(b, 1e-5))}); return out; }
/** Seconds of one envelope segment per time value; release has its own scale. */
inline const Table& timeTable() { static const Table t = {{0, 0.0045}, {1, 0.0045}, {3, 0.005}, {5, 0.006}, {8, 0.008}, {10, 0.0095}, {20, 0.0229}, {30, 0.052}, {40, 0.123}, {50, 0.292}, {60, 0.69}, {70, 1.64}, {80, 3.89}, {90, 9.27}, {100, 11.9}}; return t; }
inline const Table& releaseTable() { static const Table t = {{0, 0.0005}, {10, 0.0036}, {20, 0.009}, {30, 0.021}, {40, 0.052}, {50, 0.125}, {60, 0.307}, {70, 0.696}, {80, 1.63}, {90, 3.74}, {100, 8.6}}; return t; }
inline double logTime(double x) { static const Table t = logOf(timeTable()); return x <= 0 ? 0 : std::exp(lerpTable(t, x)); }
inline double logRelease(double x) { static const Table t = logOf(releaseTable()); return x <= 0 ? 0 : std::exp(lerpTable(t, x)); }
inline double jump(double from, double to) { return 0.65 + 0.35 * std::min(1.0, std::abs(to - from) / 30); }
/** The TVA level parameter 0-100 to gain (measured). */
inline double levelGain(double l) {
  static const Table t = {{10, -46.3}, {20, -32.7}, {30, -24.8}, {40, -18.8}, {50, -14.3}, {60, -10.5}, {70, -7.5}, {80, -4.5}, {90, -2.26}, {100, 0}};
  return l <= 0 ? 0 : l < 10 ? (l / 10) * std::pow(10.0, -46.3 / 20) : std::pow(10.0, lerpTable(t, l) / 20);
}
inline double veloDb(int sens, int vel) {
  static const Table t = {{0, -37.6}, {32, -28.5}, {64, -18.8}, {100, -8.3}, {127, 0}};
  const double k = std::abs(sens - 50) / 50.0, f = lerpTable(t, vel); return sens >= 50 ? k * f : k * (-37.6 - f);
}
constexpr int kBiasCoeff[13] = {255, 187, 137, 100, 74, 54, 40, 29, 21, 15, 10, 5, 0};
inline double biasDb(int point, int level, int note) {
  const int key = 33 + (point & 63); const double oct = point < 64 ? (key - note) / 12.0 : (note - key) / 12.0;
  return oct > 0 ? -kBiasCoeff[std::min(level, 12)] * 0.141 * oct : 0;
}
constexpr double kPitchKf[17] = {-1, -0.5, -0.25, 0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2, 1.00073, 1.00415};
inline double tvfKf(int i) { static const double t[15] = {-21, -10, -5, 0, 2, 5, 8, 10, 13, 16, 18, 21, 26, 32, 42}; return t[i] / 21; }
constexpr int kTvfBias[15] = {85, 42, 21, 16, 10, 5, 2, 0, -2, -5, -10, -16, -21, -74, -85};
/** TVF cutoff as log2 of the harmonic number, per filter units (55-122), fitted per waveform. */
inline double cutoffOct(double u, bool saw) {
  static const Table kSaw = {{55, -0.17}, {60, 0.18}, {65, 0.34}, {70, 0.79}, {75, 1.12}, {80, 1.34}, {85, 1.44}, {90, 1.84}, {95, 2.02}, {100, 2.42}, {122, 3.18}};
  static const Table kSquare = {{55, 1.4}, {60, 1.58}, {70, 1.98}, {80, 2.36}, {90, 2.88}, {100, 3.62}, {122, 4.38}};
  const Table& t = saw ? kSaw : kSquare; size_t i = 1; while (i < t.size() - 1 && u > t[i].first) i++;
  const auto [u0, c0] = t[i - 1]; const auto [u1, c1] = t[i]; return c0 + (c1 - c0) * (u - u0) / (u1 - u0);
}
/** Extra dB for a harmonic at a = frequency / sample rate (the LA32 keeps harmonics almost to Nyquist, folds the rest softly). */
inline double topRolloff(double a) { return a <= 0.344 ? 0 : a <= 0.5 ? -12 * std::pow((a - 0.344) / 0.147, 2) : -14 - 48 * (a - 0.5); }
/** The MT-32 vibrato is a triangle, starting at 0 and reaching the top over the first half cycle. */
inline double lfoTri(double p) { if (p < 0.5) return 2 * p; const double q = std::fmod(p - 0.5, 1.0); return q < 0.5 ? 1 - 4 * q : -3 + 4 * q; }

constexpr double kTvfOrder = 3.25;  // about 20 dB per octave past the cutoff
constexpr int kFtMin = -10, kFtSteps = 256, kFtLast = 20 * kFtSteps;
/** The filter's gain at x octaves from the cutoff (with its resonance peak), as a table per resonance (1/256 octave steps). */
inline const std::vector<double>& filterTable(double res) {
  static std::mutex lock; static std::map<double, std::unique_ptr<std::vector<double>>> tables;
  std::lock_guard<std::mutex> guard(lock); auto& t = tables[res];
  if (!t) { t = std::make_unique<std::vector<double>>(size_t(kFtLast + 1));
    for (int i = 0; i <= kFtLast; i++) { const double x = kFtMin + double(i) / kFtSteps; (*t)[size_t(i)] = std::pow(10.0, (-10 * std::log10(1 + std::pow(2.0, 2 * kTvfOrder * x)) + res * std::exp(-std::pow(x / 0.35, 2))) / 20); } }
  return *t;
}
inline const double* log2Half() { static const std::vector<double> t = [] { std::vector<double> v(1030); for (int j = 1; j < 1030; j++) v[size_t(j)] = std::log2(j / 2.0); return v; }(); return t.data(); }

constexpr double kDbToLn = 2.302585092994046 / 20, kSemiLn = 0.6931471805599453 / 12;

/** One envelope segment: its time (kind 0: base x jump; 1: base, or base x jump when the level moves; 2: base x from / 100,
 *  a last fall to silence at release speed) and the level it goes to. */
struct Seg { int kind; double base; double to; double secs(double from) const { return kind == 2 ? base * from / 100 : kind == 1 ? base * (from == to ? 1 : jump(from, to)) : base * jump(from, to); } };

/** An envelope over the 0-100 scale: a start level, then segments; sustains on the last unless told. */
class Env {
 public:
  Env() = default;
  Env(double start, std::vector<Seg> segs, bool sustain) : from_(start), value_(start), segs_(std::move(segs)), sustain_(sustain) {}
  double next(double dt) {
    if (rel_) { t_ += dt; const double k = relSecs_ <= 0 ? 1 : std::min(1.0, t_ / relSecs_); value_ = relFrom_ + (relTo_ - relFrom_) * k; return value_; }
    while (seg_ < segs_.size()) {
      const Seg& s = segs_[seg_]; if (!hasSs_) { ss_ = s.secs(from_); hasSs_ = true; } const double secs = ss_;
      if (t_ + dt < secs) { t_ += dt; value_ = from_ + (s.to - from_) * t_ / secs; return value_; }
      dt -= secs - t_; t_ = 0; from_ = value_ = s.to; seg_++; hasSs_ = false;
      if (seg_ == segs_.size() && !sustain_) release(0, 0);
    }
    return value_;
  }
  void release(double secs, double to) { if (rel_) return; rel_ = true; relSecs_ = secs; relFrom_ = value_; relTo_ = to; t_ = 0; }

 private:
  double ss_ = 0; bool hasSs_ = false; size_t seg_ = 0; double t_ = 0, from_ = 0, value_ = 0;
  bool rel_ = false; double relSecs_ = 0, relFrom_ = 0, relTo_ = 0; std::vector<Seg> segs_; bool sustain_ = true;
};

/** The TVA in dB, two models: `fresh` (PCM partials whose last level is 0: level 0 is −44 dB, a faint tail at 16 dB/s
 *  under it) and the round-6 one (a fall to level 0 aims at −80 dB; past 38 dB down a fall goes no faster than 16 dB/s). */
class TvaEnv {
 public:
  TvaEnv() = default;
  TvaEnv(std::vector<Seg> segs, bool sustain, bool fresh) : segs_(std::move(segs)), sustain_(sustain), fresh_(fresh) {}
  double next(double dt) { return fresh_ ? nextFresh(dt) : nextR6(dt); }
  /** secs: the release time for a 100-unit (36 dB) fall. */
  void release(double secs) { if (rel_) return; rel_ = true; rate_ = secs > 0 ? 36 / secs : 1e9; if (!fresh_) tail_ = out_ + kR6TailDb; }

 private:
  static constexpr double kZero = -44, kFloor = -90, kTailRate = 16, kR6Floor = -80, kR6TailDb = -38, kR6Tail = 16;
  double target(double u) const { return u > 0 ? -0.36 * (100 - u) : fresh_ ? kZero : kR6Floor; }
  static double stretch(double fromDb, double u) { return u > 0 ? 1 : std::max(1.0, (fromDb - kZero) / std::max(1e-6, fromDb + 36)); }
  double nextFresh(double dt) {
    if (rel_) db_ -= (db_ > kZero ? rate_ : kTailRate) * dt;
    else if (done_) { if (db_ <= kZero + 1e-9) db_ -= kTailRate * dt; }
    else while (seg_ < segs_.size()) {
      const Seg& s = segs_[seg_]; if (!hasSs_) { ss_ = s.secs(fromU_) * stretch(fromDb_, s.to); hasSs_ = true; } const double secs = ss_, to = target(s.to);
      if (t_ + dt < secs) { t_ += dt; db_ = fromDb_ + (to - fromDb_) * t_ / secs; break; }
      dt -= secs - t_; t_ = 0; fromU_ = s.to; fromDb_ = db_ = to; seg_++; hasSs_ = false;
      if (seg_ == segs_.size()) { if (sustain_) done_ = true; else release(0); }
    }
    if (db_ < kFloor) db_ = kFloor;
    return db_ <= kFloor ? 0 : std::exp(db_ * kDbToLn);
  }
  double nextR6(double dt) {
    if (rel_) db_ = std::max(kR6Floor, db_ - rate_ * dt);
    else while (seg_ < segs_.size()) {
      const Seg& s = segs_[seg_]; if (!hasSs_) { ss_ = s.secs(fromU_); hasSs_ = true; } const double secs = ss_, to = target(s.to);
      if (t_ + dt < secs) { t_ += dt; db_ = fromDb_ + (to - fromDb_) * t_ / secs; break; }
      dt -= secs - t_; t_ = 0; fromU_ = s.to; fromDb_ = db_ = to; seg_++; hasSs_ = false; tail_ = db_ + kR6TailDb;
      if (seg_ == segs_.size() && !sustain_) release(0);
    }
    // Falls below the tail level are slowed; rises follow at once.
    out_ = db_ >= out_ || out_ > tail_ ? db_ : std::max(db_, out_ - kR6Tail * dt);
    return out_ <= kR6Floor + 0.5 ? 0 : std::exp(out_ * kDbToLn);
  }
  std::vector<Seg> segs_; bool sustain_ = true, fresh_ = false;
  double ss_ = 0; bool hasSs_ = false; size_t seg_ = 0; double t_ = 0, fromU_ = 0, fromDb_ = -40, db_ = -40, out_ = -40, tail_ = -38;
  bool rel_ = false, done_ = false; double rate_ = 0;
};

/** One partial: a synth partial (additive oscillator, filter in the harmonic amplitudes) or a PCM partial (its wave). */
class PartialVoice {
 public:
  /** Pitch bend in semitones (the part's bender range × the wheel), heard only when the partial's bender switch is on. */
  double bend = 0;

  PartialVoice(const PartialParams& p, bool pcm, int note, int vel, double rate, bool sustain) : p_(p), note_(note), rate_(rate) {
    if (pcm) pcmVoice_ = makePcmVoice(p.wg.pcmWave, rate);
    const WG& wg = p.wg; const TVA& tva = p.tva; const TVF& tvf = p.tvf; const PitchEnv& pe = p.pitchEnv;
    // Envelope times: keyfollow speeds high notes by 2^(oct·e); time-velocity shortens only the attack.
    static const double kKfE[5] = {0, 0.077, 0.177, 0.36, 0.72};
    auto keyScale = [&](int kf) { return std::pow(2.0, -(note - 60) / 12.0 * kKfE[std::min(4, kf)]); };
    auto veloScale = [&](int velo) { return velo ? std::pow(2.0, -(vel - 64) / 64.0 * 0.39 * std::pow(2.27, velo - 2)) : 1.0; };
    const double tvaK = keyScale(tva.envTimeKeyfollow), tvfK = keyScale(tvf.envTimeKeyfollow), peK = keyScale(pe.timeKeyfollow);
    lfoStart_ = 0; for (int i = 0; i < 3; i++) lfoStart_ = lfoStart_ + logTime(pe.time[i]) * peK;
    // A TVA step that keeps its level is a plain wait of the full time, on synth partials of timbres without sustain.
    const int segKind = !pcm && !sustain ? 1 : 0;
    const bool fresh = pcm && tva.level4[3] == 0;
    std::vector<Seg> tvaSegs;
    for (int i = 0; i < 4; i++) {
      if (fresh && i == 3) tvaSegs.push_back({2, logRelease(tva.time[i]) * tvaK, double(tva.level4[i])});
      else tvaSegs.push_back({segKind, logTime(tva.time[i]) * (i ? tvaK : tvaK * veloScale(tva.envTimeVelo)), double(tva.level4[i])});
    }
    tva_ = TvaEnv(std::move(tvaSegs), sustain, fresh);
    std::vector<Seg> tvfSegs; for (int i = 0; i < 4; i++) tvfSegs.push_back({0, logTime(tvf.time[i]) * tvfK, double(tvf.level[i])});
    tvf_ = Env(0, std::move(tvfSegs), sustain);
    std::vector<Seg> peSegs; for (int i = 0; i < 3; i++) peSegs.push_back({0, logTime(pe.time[i]) * peK, double(pe.level[i + 1])});
    pitch_ = Env(pe.level[0], std::move(peSegs), !pcm || sustain);  // the pitch holds its last level without sustain
    const double db = veloDb(tva.velo, vel) + biasDb(tva.biasPoint1, tva.biasLevel1, note) + biasDb(tva.biasPoint2, tva.biasLevel2, note);
    gain_ = levelGain(tva.level) * std::pow(10.0, db / 20);
    baseSemis_ = (wg.coarse - 36) + (wg.fine - 50) / 100.0 + (note - 60) * kPitchKf[wg.keyfollow];
    double biasOct = 0;
    { const int key = 33 + (tvf.biasPoint & 63); const double oct = tvf.biasPoint < 64 ? (key - note) / 12.0 : (note - key) / 12.0; biasOct = oct > 0 ? -oct * kTvfBias[tvf.biasLevel] * 0.7 : 0; }
    cutoffBase_ = tvf.cutoff + biasOct;
    envUnits_ = 72 * std::pow(tvf.envDepth / 100.0, 1.17) * std::max(0.0, 1 + 0.93 * (tvf.envVelo / 100.0) * (vel - 64) / 64);
    // Pitch envelope: 0.1·2^(d−1) semitones for a full 50-unit swing; velocity sensitivity takes some away at low velocity.
    static const double kPeVelo[4] = {0, 0.24, 0.49, 0.99};
    pitchDepth_ = pe.depth ? (0.1 * std::pow(2.0, pe.depth - 1)) * (1 - kPeVelo[std::min(3, pe.velo)] * (127 - vel) / 127) : 0;
    // Pulse width 0-255 = PW·2.55 + (velocity − 64)·(PWVS − 7); above 128 the duty narrows and the saw drops an octave.
    const double w = std::max(0.0, std::min(255.0, wg.pulseWidth * 2.55 + (vel - 64) * (wg.pulseVelo - 7)));
    over_ = std::max(0.0, w - 127.5);
    if (!pcm) {
      const bool saw = (wg.waveform & 1) == 1;
      const double keyCut = note <= 72 ? 1 : note >= 84 ? 0 : note <= 78 ? 1 - 0.7 * (note - 72) / 6 : 0.3 * (84 - note) / 6;
      sub_ = saw ? std::min(1.0, over_ / 38) * keyCut : 0; duty_ = 0.5 * std::pow(0.762, over_ / 25.5);
      base_.assign(1030, 0.0);
      for (int j = 1; j < 1030; j++) { const double k = j / 2.0; const bool odd = (j & 1) == 1; const double low = j == 1 ? 1 : 0.9 * std::pow(k, -1.3);
        base_[size_t(j)] = saw ? (odd ? sub_ * low : (1 - sub_) / k + sub_ * low) : std::abs(std::sin(kPi * k * duty_)) * 2 / k; }
      const double res = tvf.resonance * 0.25 + (wg.pulseWidth >= 98 ? 1 * std::max(0, tvf.resonance - 20) : 0);
      ft_ = &filterTable(res);
      hg_.assign(1030, 0.0); hg0_.assign(1030, 0.0); hg1_.assign(1030, 0.0);
    }
  }

  void release() {
    tva_.release(logRelease(p_.tva.time[4]));
    tvf_.release(logRelease(p_.tvf.time[4]), 0);
    pitch_.release(logTime(p_.pitchEnv.time[3]), p_.pitchEnv.level[4]);
  }

  double next() {
    const LFO& lfo = p_.lfo; const WG& wg = p_.wg; const TVF& tvf = p_.tvf;
    // Control rate: envelopes, vibrato and pitch move every 4 samples; the loudness ramps between those points.
    const int tick = int(n_ & 3);
    if (tick == 0) {
      const double dt = 4 / rate_; amp0_ = amp1_; amp1_ = tva_.next(dt) * gain_; const double pv = pitch_.next(dt); fv_ = tvf_.next(dt);
      // The vibrato waits for the pitch envelope's T1-T3 at full time, even at depth 0.
      age_ += dt; if (age_ >= lfoStart_) { if (!hasLfoHz_) { lfoHz_ = 1.6 * std::pow(2.34, (lfo.rate - 50) / 10.0); hasLfoHz_ = true; } lfoPhase_ += lfoHz_ * dt; }
      const double semis = baseSemis_ + (wg.bender ? bend : 0) + pitchDepth_ * (pv - 50) / 50 + 0.0057 * lfo.depth * lfoTri(lfoPhase_);
      const double freq = 261.63 * std::exp(semis * kSemiLn);
      if (freq != freq_) { freq_ = freq; const double d = kPi * freq / rate_; rc_ = std::cos(d); rs_ = std::sin(d); }
    }
    const double amp = amp0_ + (amp1_ - amp0_) * (tick + 1) / 4, freq = freq_, fv = fv_;
    double s;
    if (pcmVoice_) s = pcmVoice_->next(freq);  // the TVF does not touch PCM partials (measured)
    else {
      if ((n_ & 15) == 0) block(freq, fv, tvf, wg);
      // Sum of the harmonics on the ramp from the last block's amplitudes: Σ(g0 + f·dg)·sin(jθ).
      const double f = double((n_ & 15) + 1) / 16; const double* g0 = hg0_.data(); const double* dg = hg_.data();
      double a0 = 0, a1 = 0;
      const double pc = pc_, ps = ps_; const bool odd = odd0_ || odd1_; const double cs = odd ? pc : 2 * pc * pc - 1, sn = odd ? ps : 2 * ps * pc, c2 = 2 * cs;
      if (still_) { const int step = odd ? 1 : 2; double s1 = 0, s0 = sn; for (int j = step; j <= hmax_; j += step) { a0 += g0[j] * s0; const double nx = c2 * s0 - s1; s1 = s0; s0 = nx; } }
      else if (odd) { double s1 = 0, s0 = sn; for (int j = 1; j <= hmax_; j++) { a0 += g0[j] * s0; a1 += dg[j] * s0; const double nx = c2 * s0 - s1; s1 = s0; s0 = nx; } }
      else { double s1 = 0, s0 = sn; for (int j = 2; j <= hmax_; j += 2) { a0 += g0[j] * s0; a1 += dg[j] * s0; const double nx = c2 * s0 - s1; s1 = s0; s0 = nx; } }
      s = (a0 + f * a1) * 0.6;
    }
    { const double c = pc_ * rc_ - ps_ * rs_, sn = ps_ * rc_ + pc_ * rs_;  // turn by 2π·(f/2)/rate
      if ((n_ & 255) == 255) { const double m = 1 / std::hypot(c, sn); pc_ = c * m; ps_ = sn * m; } else { pc_ = c; ps_ = sn; } }
    n_++;
    return s * amp;
  }

 private:
  void block(double freq, double fv, const TVF& tvf, const WG& wg) {
    const double units = cutoffBase_ + 0 + envUnits_ * fv / 100;
    // Cutoff in harmonics: set by the key and TVF keyfollow, moved against the pitch keyfollow.
    const double kfOct = (note_ - 60) / 12.0 * (tvfKf(tvf.keyfollow) - kPitchKf[wg.keyfollow]), u = units + kfOct / 0.0576;
    // Below about 55 units the cutoff sits under the fundamental: only a sine is left, 0.76 dB quieter per unit.
    const bool saw = (wg.waveform & 1) == 1; const double c = cutoffOct(std::max(55.0, u), saw), d55 = std::max(0.0, 55 - u);
    const double below = std::max(-42.0, -0.76 * d55 - (saw ? 4 : 1.5) * std::min(1.0, d55 / 3));
    // The saw's lower octave is gone at 52 units and below (fixed cutoff only).
    const double subCut = tvf.envDepth > 0 ? 0 : u <= 52 ? -90 : 0;
    const int max = freq < rate_ * 0.49 ? std::max(1, std::min(64, int(std::floor(rate_ * 0.81 / freq)))) : 0;
    const double sub = sub_;
    const int topJ = std::min(2 * max + 1, int(std::floor(0.688 * rate_ / freq))); const double topFreq = topJ <= 2 * max ? freq : 0;
    double* K = bk_;
    if (K[0] == c && K[1] == max && K[2] == topJ && K[3] == sub && K[4] == subCut && K[5] == d55 && K[6] == topFreq) {
      if (!still_) { std::copy(hg1_.begin(), hg1_.begin() + hiw_ + 1, hg0_.begin()); still_ = true; }
      return;
    }
    K[0] = c; K[1] = max; K[2] = topJ; K[3] = sub; K[4] = subCut; K[5] = d55; K[6] = topFreq; still_ = false;
    const int hiw = hiw_; std::copy(hg1_.begin(), hg1_.begin() + hiw + 1, hg0_.begin()); std::fill(hg1_.begin(), hg1_.begin() + hiw + 1, 0.0); hmax_ = 1; odd0_ = odd1_; odd1_ = sub > 0;
    const std::vector<double>& ft = *ft_; const double* lg = log2Half(); const double subG = std::pow(10.0, subCut / 20), topFrom = 0.344 * rate_ / freq;
    const double capLow = d55 != 0 ? std::pow(10.0, below / 20) : std::numeric_limits<double>::infinity(), rest = d55 != 0 ? std::pow(10.0, -4 * d55 / 20) : 1;
    for (int j = 1; j <= 2 * max; j++) {
      const bool odd = (j & 1) == 1; if (odd && !(sub != 0)) continue;
      const double x = lg[j] - c, fi = (x - kFtMin) * kFtSteps;
      double fg;
      if (fi <= 0) fg = ft[0]; else { const int i0 = int(fi); fg = i0 >= kFtLast ? ft[size_t(kFtLast)] : ft[size_t(i0)] + (ft[size_t(i0 + 1)] - ft[size_t(i0)]) * (fi - i0); }
      if (d55 != 0) fg = j <= 2 ? std::min(fg, capLow) : fg * rest;
      const double k = j / 2.0, g = base_[size_t(j)] * fg * (k > topFrom ? std::pow(10.0, topRolloff(k * freq / rate_) / 20) : 1) * (odd ? subG : 1);
      if (g < 1e-3 && x > 1) break; hg1_[size_t(j)] = g; hmax_ = j;
    }
    hmax_ = std::max(hmax_, hmax1_); hmax1_ = hmax_; if (hmax_ > hiw_) hiw_ = hmax_;
    for (int j = 1; j <= hmax_; j++) hg_[size_t(j)] = hg1_[size_t(j)] - hg0_[size_t(j)];
  }

  PartialParams p_; int note_; double rate_;
  std::unique_ptr<PcmPlayer> pcmVoice_;
  TvaEnv tva_; Env tvf_, pitch_;
  double gain_ = 1, baseSemis_ = 0, cutoffBase_ = 0, envUnits_ = 0, pitchDepth_ = 0, over_ = 0, sub_ = 0, duty_ = 0.5, lfoStart_ = 0;
  std::vector<double> base_, hg_, hg0_, hg1_; const std::vector<double>* ft_ = nullptr;
  double lfoPhase_ = 0, age_ = 0, lfoHz_ = 0; bool hasLfoHz_ = false;
  int hmax_ = 1, hmax1_ = 1, hiw_ = 1; bool odd0_ = false, odd1_ = false, still_ = false;
  double bk_[7] = {std::numeric_limits<double>::quiet_NaN(), 0, 0, 0, 0, 0, 0};
  double amp0_ = 0, amp1_ = 0, fv_ = 0, freq_ = 0, rc_ = 1, rs_ = 0, pc_ = 1, ps_ = 0; uint32_t n_ = 0;
};

}  // namespace detail

/** Absolute level of a timbre in dB: one gain for the whole timbre, the mean of its partials' fixes. */
inline double timbreLevelDb(const Timbre& t) {
  double sum = 0; int n = 0;
  for (int i = 0; i < 4; i++) if ((t.partialMask >> i) & 1) { const PartialParams& p = t.partials[i];
    sum += partialIsPcm(t, i) ? -pcmLevelFix(p.wg.pcmWave) : -(3.05 + 0.19 * std::min(24, p.tvf.resonance)); n++; }
  return n ? sum / n : 0;
}

/**
 * One playing note of a timbre, rendered block by block. Call render() as often as needed, release() when the key goes
 * up (a timbre without sustain ignores it and plays its envelope to the end, as measured), and drop the voice once
 * done(). `bend` is the pitch bend in semitones, read every 32 samples.
 */
class NoteVoice {
 public:
  double bend = 0;
  /** The panpot (0-14, 14 left) for stereo rendering: the part's, or the rhythm key's. */
  double pan = 7;

  NoteVoice(const Timbre& t, int note, int vel, double rate = 32000) : rate_(rate), noSus_(t.noSustain) {
    for (int i = 0; i < 4; i++) if ((t.partialMask >> i) & 1) voices_[i] = std::make_unique<detail::PartialVoice>(t.partials[i], partialIsPcm(t, i), note, vel, rate, !t.noSustain);
    level_ = std::pow(10.0, timbreLevelDb(t) / 20);
    mix12_ = kStructureMix[t.structure12]; mix34_ = kStructureMix[t.structure34];
    // Output treble: one high shelf (RBJ, slope 1, +7 dB at 7 kHz) on the note.
    const double A = std::pow(10.0, 7.0 / 40), w0 = 2 * kPi * 7000 / rate, cs = std::cos(w0), al = std::sin(w0) / 2 * std::sqrt(2.0), sq = 2 * std::sqrt(A) * al;
    const double a0 = (A + 1) - (A - 1) * cs + sq;
    b0_ = A * ((A + 1) + (A - 1) * cs + sq) / a0; b1_ = -2 * A * ((A - 1) + (A + 1) * cs) / a0; b2_ = A * ((A + 1) + (A - 1) * cs - sq) / a0;
    a1_ = 2 * ((A - 1) - (A + 1) * cs) / a0; a2_ = ((A + 1) - (A - 1) * cs - sq) / a0;
  }
  NoteVoice(const NoteVoice&) = delete; NoteVoice& operator=(const NoteVoice&) = delete;

  /** Key up. A timbre without sustain ignores it (an open hi-hat is the same held 0.05 s or 1.5 s). */
  void release() { if (released_) return; released_ = true; if (!noSus_) for (auto& v : voices_) if (v) v->release(); }
  bool released() const { return released_; }
  /** True once the key is up and the output has stayed under −80 dB for 50 ms: the voice can be dropped. */
  bool done() const { return released_ && quiet_ >= rate_ * 0.05; }
  /** Seconds since the note started. */
  double time() const { return n_ / rate_; }

  /** Writes `len` samples into out from `start` (it overwrites). With outR the note is stereo: out is the left side,
   *  outR the right, placed by `pan` on the MT-32's 8 places; a "stereo" pair spreads 5 panpots apart. */
  void render(float* out, int start, int len, float* outR = nullptr) {
    double cl = 1, cr = 1, al = 1, ar = 1, bl = 1, br = 1;
    if (outR) { panGains(panPlace(pan), cl, cr); panGains(panPlace(pan - 5), al, ar); panGains(panPlace(pan + 5), bl, br); }
    for (int o = start, end = start + len; o < end; o++) {
      const uint32_t n = n_++;
      if ((n & 31) == 0 && bend != applied_) { applied_ = bend; for (auto& v : voices_) if (v) v->bend = bend; }
      double sum = 0, sL = 0, sR = 0;
      for (int pair = 0; pair < 4; pair += 2) {
        detail::PartialVoice* pa = voices_[pair].get(); detail::PartialVoice* pb = voices_[pair + 1].get(); if (!pa && !pb) continue;
        const double a = pa ? pa->next() : 0, b = pb ? pb->next() : 0; const PairMix mix = pair ? mix34_ : mix12_;
        const double m = mix == PairMix::Ring ? a * b * 1.78 : mix == PairMix::RingMix ? a + a * b * 1.12 : a + b; sum += m;
        if (outR) { if (mix == PairMix::Stereo) { sL += a * al + b * bl; sR += a * ar + b * br; } else { sL += m * cl; sR += m * cr; } }
      }
      const double xin = (outR ? sL : sum) * 0.25 * level_, y = b0_ * xin + b1_ * x1_ + b2_ * x2_ - a1_ * y1_ - a2_ * y2_;
      x2_ = x1_; x1_ = xin; y2_ = y1_; y1_ = y; out[o] = float(y); double peak = std::abs(y);
      if (outR) { const double xr = sR * 0.25 * level_, yr = b0_ * xr + b1_ * r1_ + b2_ * r2_ - a1_ * q1_ - a2_ * q2_;
        r2_ = r1_; r1_ = xr; q2_ = q1_; q1_ = yr; outR[o] = float(yr); peak = std::max(peak, std::abs(yr)); }
      quiet_ = peak < 1e-4 ? quiet_ + 1 : 0;
    }
  }

 private:
  double rate_; bool noSus_; std::unique_ptr<detail::PartialVoice> voices_[4]; double level_ = 1; PairMix mix12_ = PairMix::Mix, mix34_ = PairMix::Mix;
  double b0_ = 1, b1_ = 0, b2_ = 0, a1_ = 0, a2_ = 0, x1_ = 0, x2_ = 0, y1_ = 0, y2_ = 0, r1_ = 0, r2_ = 0, q1_ = 0, q2_ = 0;
  uint32_t n_ = 0; double applied_ = 0; bool released_ = false; uint32_t quiet_ = 0;
};

}  // namespace mtynu64
