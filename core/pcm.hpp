// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II: the PCM waves (C++ port of v2/src/pcm.ts, without the local measuring ruler). A PCM partial plays the
// pack's sample for its wave number (resampled with Hermite interpolation, band-limited copies above the sample's own
// rate), a sound made live (the "air" of wave 53, the rhythm phrases 120-127 played from the kit's samples), or, for a
// wave the pack does not cover, a neutral stand-in: a decaying harmonic tone with a little noise, designed here.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <memory>
#include <string>
#include <vector>
#include "mtynu64-data.hpp"
#include "pcm-pack.hpp"
#include "timbre.hpp"

namespace mtynu64 {

/** The level of every PCM wave next to the LA partials. */
constexpr double kPcmLevel = 0.35;
using data::PcmSource;

/** A pack wave with its band-limited copies (level L keeps what is under 1/2^L of its Nyquist; level 0 is the data). */
struct PcmWave {
  PackSample s; std::vector<float> mip[4];
  const std::vector<float>& level(int L) const { return L <= 0 ? s.data : mip[L]; }
};

/** The installed waves by number (shared by every voice and every synth in the process; read-only once installed). */
struct PcmWaves {
  std::array<std::unique_ptr<PcmWave>, 128> waves; bool packOn = false; std::string credit;
  const PcmWave* operator[](int w) const { return w >= 0 && w < 128 ? waves[size_t(w)].get() : nullptr; }
};
inline PcmWaves& pcmWaves() { static PcmWaves w; return w; }

/** A windowed-sinc copy of a sample for playing it 2^L times faster, read through the loop so the loop stays seamless. */
inline void buildMip(const PackSample& s, int L, std::vector<float>& out) {
  const std::vector<float>& d = s.data; const int n = int(d.size()), loop = s.loopEnd > s.loopStart ? s.loopEnd - s.loopStart : 0;
  const double fc = 0.45 / std::pow(2.0, L); const int W = 8 * (1 << L); out.assign(size_t(n), 0.f);
  std::vector<double> h(size_t(2 * W + 1));
  for (int k = -W; k <= W; k++) { const double u = double(k) / W, x = 2 * fc * k; h[size_t(k + W)] = 2 * fc * (k == 0 ? 1 : std::sin(kPi * x) / (kPi * x)) * (0.42 + 0.5 * std::cos(kPi * u) + 0.08 * std::cos(2 * kPi * u)); }
  for (int i = 0; i < n; i++) {
    double a = 0;
    for (int k = -W; k <= W; k++) { int j = i + k; if (loop) while (j >= s.loopEnd) j -= loop; a += h[size_t(k + W)] * (j < 0 || j >= n ? 0.0 : double(d[size_t(j)])); }
    out[size_t(i)] = float(a);
  }
}

/** Installs a pack (decoding it and making the band-limited copies): every voice made after this plays its waves.
 *  Returns false on a bad pack. Call it once, before rendering (it is not safe while voices play). */
inline bool installPcmPack(const uint8_t* bytes, size_t size) {
  std::vector<int> numbers; std::string credit; std::vector<PackSample> samples = readPack(bytes, size, numbers, &credit);
  PcmWaves& all = pcmWaves(); for (auto& w : all.waves) w.reset();
  for (size_t i = 0; i < samples.size(); i++) {
    if (numbers[i] < 0 || numbers[i] > 127) continue;
    auto w = std::make_unique<PcmWave>(); w->s = std::move(samples[i]);
    for (int L = 1; L <= 3; L++) buildMip(w->s, L, w->mip[L]);
    all.waves[size_t(numbers[i])] = std::move(w);
  }
  all.packOn = !samples.empty(); all.credit = credit; return all.packOn;
}

/** Waves 0-11 are the drum kit's 54-65 (the melodic drum timbres use them). */
inline int drumAlias(int wave) { return wave >= 0 && wave < 12 ? wave + 54 : wave; }
/** The timbre level compensation for a wave (voice.hpp timbreLevelDb): the source's, where the pack has the wave. */
inline double pcmLevelFix(int wave) { const int w = drumAlias(wave) & 127; const PcmSource& src = data::kPcmSources[w]; return pcmWaves()[w] && src.hasFix ? src.fix : 1.7; }
/** A wave's level over time (`fade`, dB at kFadeT). */
inline double fadeDb(const PcmSource& src, double t) {
  const double* T = data::kFadeT; const double* f = src.fade; const int n = src.fadeCount;
  if (t <= T[0]) return f[0];
  for (int i = 1; i < n; i++) if (t < T[i]) return f[i - 1] + (f[i] - f[i - 1]) * (t - T[i - 1]) / (T[i] - T[i - 1]);
  return f[n - 1];
}

/** What a PCM partial asks of its wave: one sample at a frequency (the key's, before the wave's own register). */
struct PcmPlayer { virtual ~PcmPlayer() = default; virtual double next(double freq) = 0; };

/** A sampled wave, resampled to the note (4-point Hermite). Faster than its rate, it reads (and blends) band-limited copies. */
class SampleVoice final : public PcmPlayer {
 public:
  SampleVoice(const PcmWave& w, double rate, const PcmSource& src) : w_(w), src_(src) {
    oct_ = std::pow(2.0, src.oct); k_ = std::pow(2.0, src.oct + src.tune / 12) / w.s.rootHz * w.s.rate / rate; gain_ = std::pow(10.0, (src.db + src.trim) / 20);
    loopLen_ = w.s.loopEnd > w.s.loopStart ? w.s.loopEnd - w.s.loopStart : 0; dt_ = 1 / rate;
  }
  double next(double freq) override {
    const PackSample& s = w_.s; const double p = pos_;
    if (!loopLen_ && p >= double(s.data.size())) return 0;
    // `fade` runs in the wave's own time: a higher note goes through the sample faster and fades sooner.
    tw_ += dt_ * freq * oct_ / 261.63; if (src_.fadeCount && (n_++ & 31) == 0) g_ = std::pow(10.0, fadeDb(src_, tw_) / 20);
    const double step = freq * k_, fi = std::floor(p); const int i = int(fi); const double f = p - fi; double y;
    if (step <= 1) y = read(s.data, i, f);
    else { const double o = std::min(3.0, std::log2(step)); const int L = int(std::floor(o)); const double b = o - L, a = read(w_.level(L), i, f);
      y = b > 0 && L < 3 ? a + b * (read(w_.level(L + 1), i, f) - a) : a; }
    pos_ = p + step; if (loopLen_) while (pos_ >= s.loopEnd) pos_ -= loopLen_;
    return y * kPcmLevel * gain_ * g_;
  }

 private:
  double read(const std::vector<float>& d, int i, double f) const {
    const int L = loopLen_, n = int(d.size()), end = w_.s.loopEnd;
    auto at = [&](int j) -> double { if (L) { while (j >= end) j -= L; } return j < 0 ? d[0] : j < n ? d[size_t(j)] : 0.0; };
    const double xm = at(i - 1), x0 = at(i), x1 = at(i + 1), x2 = at(i + 2);
    return ((((0.5 * (x2 - xm) + 1.5 * (x0 - x1)) * f + (xm - 2.5 * x0 + 2 * x1 - 0.5 * x2)) * f + 0.5 * (x1 - xm)) * f + x0);
  }
  const PcmWave& w_; const PcmSource& src_;
  double pos_ = 0, k_ = 1, gain_ = 1, oct_ = 1, dt_ = 0, tw_ = 0, g_ = 1; int loopLen_ = 0; uint32_t n_ = 0;
};

/** Stainless Steel's role made live (`gen: "air"`): noise through a highpass into three narrow resonances and a lowpass,
 *  all following the note, with no loop, so there is no seam. */
class AirVoice final : public PcmPlayer {
 public:
  AirVoice(double rate, const PcmSource& src) : src_(src), rate_(rate), dt_(1 / rate) { oct_ = std::pow(2.0, src.oct); gain_ = std::pow(10.0, (src.db + src.trim) / 20); }
  double next(double freq) override {
    if ((n_ & 31) == 0) {
      const double r = freq * oct_ / 261.63; auto tg = [&](double f) { return std::tan(kPi * std::min(f * r, 0.45 * rate_) / rate_); };
      gh_ = tg(2200); gl_ = tg(5000); gb_[0] = tg(3100); gb_[1] = tg(4700); gb_[2] = tg(7300);
      if (src_.fadeCount) g_ = std::pow(10.0, fadeDb(src_, n_ * dt_) / 20);
    }
    n_++;
    uint32_t s = seed_; s ^= s << 13; s ^= s >> 17; s ^= s << 5; seed_ = s; const double x = s / 2147483648.0 - 1;
    const double hp = svf(h_, gh_, std::sqrt(2.0), x, 0); double y = 0;
    for (int i = 0; i < 3; i++) y += svf(bp_[i], gb_[i], 1.0 / 24, hp, 1);
    return svf(lp_, gl_, std::sqrt(2.0), y, 2) * kPcmLevel * gain_ * g_;
  }

 private:
  static double svf(double* st, double g, double k, double v, int out) {
    const double hp = (v - (k + g) * st[0] - st[1]) / (1 + k * g + g * g), b = g * hp + st[0]; st[0] = b + g * hp; const double l = g * b + st[1]; st[1] = l + g * b;
    return out == 0 ? hp : out == 1 ? b : l;
  }
  const PcmSource& src_; double rate_, dt_, oct_ = 1, gain_ = 1, g_ = 1; uint32_t n_ = 0, seed_ = 0x9e3779b9u;
  double h_[2] = {}, lp_[2] = {}, bp_[3][2] = {}, gh_ = 0, gl_ = 0, gb_[3] = {};
};

/** A rhythm phrase made live (`gen: "phrase"`): lines of hits on a grid, each hit the pack's kit wave from the start,
 *  looping. Time runs with the note, so a higher key plays the loop faster and higher, as a PCM wave would. */
class PhraseVoice final : public PcmPlayer {
 public:
  PhraseVoice(double rate, const PcmSource& src) : rate_(rate), dt_(1 / rate) {
    size_t steps = 0; for (int l = 0; l < src.lineCount; l++) steps = std::max(steps, std::strlen(src.lines[l].pattern));
    len_ = double(steps) * src.step; gain_ = std::pow(10.0, (src.db + src.trim) / 20);
    for (int l = 0; l < src.lineCount; l++) { const data::PhraseLine& line = src.lines[l]; const size_t n = std::strlen(line.pattern);
      for (size_t i = 0; i < n; i++) if (line.pattern[i] != '.') hits_.push_back({double(i) * src.step, line.wave, line.pattern[i] == 'x' ? 1.0 : 0.5, std::pow(2.0, line.semis / 12)}); }
    std::stable_sort(hits_.begin(), hits_.end(), [](const Hit& a, const Hit& b) { return a.at < b.at; });
  }
  double next(double freq) override {
    const double r = freq / 261.63; t_ += dt_ * r;
    if (t_ >= len_) { t_ -= len_; next_ = 0; }
    while (next_ < hits_.size() && hits_[next_].at <= t_) {
      const Hit& h = hits_[next_++]; const PcmWave* w = pcmWaves()[h.wave];
      if (w) { const int key = h.wave * 100 + int(jsRound(h.k * 10)); auto voice = std::make_unique<SampleVoice>(*w, rate_, data::kPcmSources[h.wave]);
        bool found = false; for (On& o : on_) if (o.key == key) { o.v = std::move(voice); o.vel = h.vel; o.k = h.k; found = true; break; }  // a new hit chokes the same piece
        if (!found) on_.push_back({key, std::move(voice), h.vel, h.k}); }
    }
    double y = 0; for (On& o : on_) y += o.vel * o.v->next(freq * o.k);
    return y * gain_;
  }

 private:
  struct Hit { double at; int wave; double vel, k; };
  struct On { int key; std::unique_ptr<SampleVoice> v; double vel, k; };
  double rate_, dt_, len_ = 1, t_ = 0, gain_ = 1; size_t next_ = 0; std::vector<Hit> hits_; std::vector<On> on_;
};

/** The neutral stand-in for a wave the pack does not cover: a harmonic tone whose brightness and level follow a plain
 *  decaying shape (designed here, not measured), with a little lowpassed noise. */
class StandInVoice final : public PcmPlayer {
 public:
  explicit StandInVoice(double rate) : rate_(rate) {
    static const double kAttack[10] = {-6, -2, 0, -0.5, -1, -1.5, -2, -2.5, -3, -3.5};
    static const double kLevelT[6] = {0.05, 0.1, 0.2, 0.5, 1, 1.9}, kLevel[6] = {-4, -8, -14, -26, -40, -60};
    gain_ = std::pow(10.0, (-20.0 + 24 + 0) / 20);
    for (int i = 0; i < 10; i++) { envT_.push_back(0.0025 + i * 0.005); envV_.push_back(kAttack[i]); }
    for (int i = 0; i < 6; i++) if (kLevelT[i] > 0.05) { envT_.push_back(kLevelT[i]); envV_.push_back(kLevel[i]); }
    envT_.insert(envT_.begin(), 0.0); envV_.insert(envV_.begin(), envV_[0] - 6);
    const size_t n = envT_.size(); slope_ = (envV_[n - 1] - envV_[n - 2]) / (envT_[n - 1] - envT_[n - 2]);
    tonal_ = std::max(0.0, std::min(1.0, (std::max(0.8, 0.8) - 0.3) / 0.6));
  }
  double next(double freq) override {
    const double t = wt_; wt_ += freq / 261.63 / rate_; freq *= 1.0 * 1.0;
    if ((n_ & 31) == 0) {
      std::copy(std::begin(hgB_), std::end(hgB_), std::begin(hgA_)); dbA_ = dbNow_; dbNow_ = envDb(t);
      static const double kCT[4] = {0.01, 0.1, 0.3, 1}, kCV[4] = {2000, 1200, 800, 600};
      const double bright = lerpAt(kCT, kCV, 4, t) * freq / 261.63;
      hmax_ = std::max(0, std::min(32, int(std::floor(rate_ * 0.45 / freq))));
      tonalNow_ = tonal_; noiseNow_ = 1 - tonalNow_;
      const double p = slopeFor(bright / freq, hmax_); double e = 0;
      for (int k = 1; k <= hmax_; k++) { hgB_[k] = 1 / std::pow(double(k), p); e += hgB_[k] * hgB_[k]; }
      const double norm = e > 0 ? 1 / std::sqrt(e / 2) : 0; for (int k = 1; k <= hmax_; k++) hgB_[k] *= norm;
      lpc_ = noiseCoef(bright * 32000 / rate_);
    }
    { const double f = ((n_ & 31) + 1) / 32.0; for (int k = 1; k <= hmax_; k++) hg_[k] = hgA_[k] + (hgB_[k] - hgA_[k]) * f; dbCur_ = dbA_ + (dbNow_ - dbA_) * f; }
    double tone = 0;
    if (tonalNow_ > 0 && hmax_ > 0) {
      const double th = 2 * kPi * phase_, c2 = 2 * std::cos(th); double s1 = 0, s0 = std::sin(th);
      for (int k = 1; k <= hmax_; k++) { tone += hg_[k] * s0; const double nx = c2 * s0 - s1; s1 = s0; s0 = nx; }
    }
    lp1_ += lpc_ * (rand() - lp1_); lp2_ += lpc_ * (lp1_ - lp2_);
    const double noise = 1.6 * lp2_ / std::sqrt(lpc_ / 4 + 1e-6);
    phase_ = std::fmod(phase_ + freq / rate_, 1.0); n_++;
    return 1 * (tonalNow_ * tone + noiseNow_ * noise + 0) * kPcmLevel * gain_ * std::pow(10.0, dbCur_ / 20);
  }

 private:
  static double lerpAt(const double* ts, const double* vs, int n, double t) {
    if (t <= ts[0]) return vs[0];
    for (int i = 1; i < n; i++) if (t <= ts[i]) return vs[i - 1] + (vs[i] - vs[i - 1]) * (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
    return vs[n - 1];
  }
  /** Harmonic slope p (amplitudes 1/k^p, k <= hmax) whose amplitude-weighted centroid is `target` harmonics. */
  static double slopeFor(double target, int hmax) {
    if (hmax < 2 || target <= 1) return 6;
    double lo = -1, hi = 6;
    for (int it = 0; it < 24; it++) { const double p = (lo + hi) / 2; double a = 0, b = 0; for (int k = 1; k <= hmax; k++) { const double g = std::pow(double(k), -p); a += k * g; b += g; } if (a / b > target) lo = p; else hi = p; }
    return (lo + hi) / 2;
  }
  static double noiseCoef(double hz) {
    static const double t[9][2] = {{365, 0.02}, {781, 0.05}, {1278, 0.1}, {2432, 0.2}, {3538, 0.35}, {4647, 0.5}, {6049, 0.7}, {7320, 0.9}, {7694, 0.95}};
    if (hz <= t[0][0]) return t[0][1];
    for (int i = 1; i < 9; i++) if (hz <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (hz - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
    return 0.95;
  }
  double envDb(double t) const {
    const size_t n = envT_.size(); const double last = envT_[n - 1];
    if (t <= last) return lerpAt(envT_.data(), envV_.data(), int(n), t);
    return envV_[n - 1] + std::min(0.0, slope_) * (t - last);
  }
  double rand() { seed_ ^= seed_ << 13; seed_ ^= seed_ >> 17; seed_ ^= seed_ << 5; return seed_ / 2147483648.0 - 1; }
  double rate_, gain_ = 1, slope_ = 0, tonal_ = 0, tonalNow_ = 0, noiseNow_ = 1, wt_ = 0, phase_ = 0, lp1_ = 0, lp2_ = 0, lpc_ = 0.3, dbA_ = 0, dbNow_ = 0, dbCur_ = 0;
  std::vector<double> envT_, envV_; double hg_[33] = {}, hgA_[33] = {}, hgB_[33] = {}; int hmax_ = 1; uint32_t n_ = 0, seed_ = 0x2545f491u;
};

/** The wave a PCM partial plays: the pack's sample, a sound made live (once a pack is installed), else the stand-in. */
inline std::unique_ptr<PcmPlayer> makePcmVoice(int wave, double rate) {
  const int w = drumAlias(wave) & 127; const PcmWave* s = pcmWaves()[w]; const PcmSource& src = data::kPcmSources[w];
  if (src.gen == 1 && pcmWaves().packOn) return std::make_unique<AirVoice>(rate, src);
  if (src.gen == 2 && pcmWaves().packOn && src.lineCount) return std::make_unique<PhraseVoice>(rate, src);
  if (s) return std::make_unique<SampleVoice>(*s, rate, src);
  return std::make_unique<StandInVoice>(rate);
}

}  // namespace mtynu64
