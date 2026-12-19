// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II: the reverb and the output stage (C++ ports of v2/src/reverb.ts and v2/src/output.ts).
// The reverb takes mono in and gives stereo out, always on as on the MT-32, where it is what gives the mix its width.
// Our own design: a feedback delay network (8 lines, Householder feedback, damped more in the treble) after a short
// allpass diffuser, orthogonal left and right mixes and an allpass on each side; "tap delay" is a ping-pong echo. The
// controls are the MT-32's system area (SysEx 10 00 01-03): mode 0 room, 1 hall, 2 plate, 3 tap delay; time 0-7;
// level 0-7. Power-on default: room, time 5, level 3.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <vector>
#include "timbre.hpp"

namespace mtynu64 {

struct ReverbSettings { int mode = 0, time = 5, level = 3; };

class Reverb {
 public:
  explicit Reverb(double rate) { setRate(rate); }
  void setRate(double rate) {
    rate_ = rate; hpK_ = std::exp(-2 * kPi * 150 / rate); auto ms = [&](double x) { return int(std::ceil(x / 1000 * rate)); };
    for (int i = 0; i < 8; i++) lines_[i].init(ms(kLinesMs[i] * 1.5) + 2);
    for (int i = 0; i < 4; i++) ap_[i].init(ms(kApMs[i] * 1.5) + 2);
    for (int s = 0; s < 2; s++) for (int k = 0; k < 2; k++) { outAp_[s][k].init(ms(kOutApMs[s][k]) + 2); outLen_[s][k] = int(jsRound(kOutApMs[s][k] / 1000 * rate)); }
    pre_.init(ms(20) + 2); echo_[0].init(ms(260) + 2); echo_[1].init(ms(520) + 2);
    const ReverbSettings now = settings_; mode_ = time_ = -1; set(now.mode, now.time, now.level);
  }
  /** The MT-32 controls; values are clamped. Changing mode or time clears the tail, as a new setting does. */
  void set(int mode, int time, int level) {
    mode = std::max(0, std::min(3, mode)); time = std::max(0, std::min(7, time)); level = std::max(0, std::min(7, level));
    settings_ = {mode, time, level}; wet_ = kModeGain[mode] * std::pow(10.0, kLevelDb[level] / 20);
    if (mode == mode_ && time == time_) return; mode_ = mode; time_ = time;
    for (auto& d : lines_) d.clear(); for (auto& d : ap_) d.clear(); pre_.clear(); for (auto& d : echo_) d.clear(); for (auto& s : outAp_) for (auto& d : s) d.clear();
    for (double& v : lp_) v = 0; hpS_ = 0;
    if (mode == 3) { echoLen_ = int(jsRound(kEcho[time] * rate_)); echoFb_ = 0.5; return; }
    const Shape& sh = kShape[mode]; const double rt = kRt60[mode][time] * 1.12;  // the treble falls sooner, so the whole tail needs a little more
    for (int i = 0; i < 8; i++) {  // each line loses 60 dB in rt; its one-pole loses it in rt * hf at the top
      len_[i] = int(jsRound(kLinesMs[i] * sh.size / 1000 * rate_)); const double t = len_[i] / rate_, g0 = std::pow(10.0, -3 * t / rt), gN = std::pow(10.0, -3 * t / (rt * sh.hf));
      fbA_[i] = (g0 - gN) / (g0 + gN); fbB_[i] = g0 * (1 - fbA_[i]);
    }
    for (int i = 0; i < 4; i++) apLen_[i] = int(jsRound(kApMs[i] * std::min(sh.size, 1.6) / 1000 * rate_));
    apG_ = sh.diff; preLen_ = std::max(1, int(jsRound(sh.pre * rate_)));
  }
  ReverbSettings settings() const { return settings_; }
  /** Adds the reverb of `input` (mono) into outL / outR, for n samples. */
  void process(const float* input, float* outL, float* outR, int n) {
    if (wet_ == 0) return; const double w = wet_;
    if (mode_ == 3) {
      Delay& a = echo_[0]; Delay& b = echo_[1]; const int d = echoLen_; const double f = echoFb_;
      for (int s = 0; s < n; s++) { const double l = a.read(d), r = b.read(2 * d); a.write(input[s] + f * r); b.write(input[s]); outL[s] = float(outL[s] + w * l); outR[s] = float(outR[s] + w * r); }
      return;
    }
    double y[8];
    for (int s = 0; s < n; s++) {
      hpS_ = hpK_ * hpS_ + (1 - hpK_) * input[s]; pre_.write(input[s] - hpS_); double x = pre_.read(preLen_);  // no bass into the tail
      for (int k = 0; k < 4; k++) { Delay& ap = ap_[k]; const double z = ap.read(apLen_[k]), v = x + apG_ * z; ap.write(v); x = z - apG_ * v; }
      double sum = 0; for (int i = 0; i < 8; i++) { lp_[i] = fbB_[i] * lines_[i].read(len_[i]) + fbA_[i] * lp_[i]; y[i] = lp_[i]; sum += y[i]; }
      const double h = sum * 2 / 8; double l = 0, r = 0;
      for (int i = 0; i < 8; i++) { lines_[i].write(kSignIn[i] * x + y[i] - h); l += kSignL[i] * y[i]; r += kSignR[i] * y[i]; }
      for (int side = 0; side < 2; side++) { double v = side ? r : l; for (int k = 0; k < 2; k++) { Delay& ap = outAp_[side][k]; const double z = ap.read(outLen_[side][k]), u = v + 0.5 * z; ap.write(u); v = z - 0.5 * u; } if (side) r = v; else l = v; }
      outL[s] = float(outL[s] + w * l); outR[s] = float(outR[s] + w * r);
    }
  }

 private:
  struct Delay {
    std::vector<float> buf; int at = 0;
    void init(int n) { buf.assign(size_t(std::max(1, n)), 0.f); at = 0; }
    double read(int d) const { const int n = int(buf.size()); int i = at - d; if (i < 0) i += n; return buf[size_t(i)]; }
    void write(double v) { buf[size_t(at)] = float(v); if (++at == int(buf.size())) at = 0; }
    void clear() { std::fill(buf.begin(), buf.end(), 0.f); at = 0; }
  };
  struct Shape { double size, pre, hf, diff; };
  static constexpr double kRt60[3][8] = {{0.5, 0.89, 1.33, 2.16, 2.89, 4.18, 6.15, 12.5}, {0.73, 1.22, 1.75, 3.0, 3.8, 5.26, 8.09, 15.3}, {0.44, 0.75, 1.23, 2.32, 2.94, 4.02, 6.09, 12.2}};
  static constexpr double kEcho[8] = {0.014, 0.021, 0.031, 0.048, 0.072, 0.11, 0.166, 0.251};
  static constexpr double kLevelDb[8] = {-std::numeric_limits<double>::infinity(), -16.9, -13.4, -10.9, -9, -6.1, -3, 0};
  static constexpr double kModeGain[4] = {0.148, 0.131, 0.085, 0.171};
  static constexpr Shape kShape[3] = {{1, 0.004, 0.45, 0.62}, {1.5, 0.016, 0.4, 0.66}, {0.7, 0.001, 0.7, 0.72}};
  static constexpr double kLinesMs[8] = {29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.1, 79.3};
  static constexpr double kApMs[4] = {4.7, 3.6, 12.7, 9.3};
  static constexpr double kOutApMs[2][2] = {{7.1, 2.9}, {5.3, 3.7}};
  static constexpr int kSignL[8] = {1, -1, 1, -1, 1, -1, 1, -1}, kSignR[8] = {1, 1, -1, -1, 1, 1, -1, -1}, kSignIn[8] = {1, 1, -1, 1, -1, -1, 1, -1};

  double rate_ = 32000; int mode_ = -1, time_ = -1; double wet_ = 0; ReverbSettings settings_;
  Delay lines_[8]; int len_[8] = {}; double fbB_[8] = {}, fbA_[8] = {}, lp_[8] = {};
  Delay outAp_[2][2]; int outLen_[2][2] = {};
  Delay ap_[4]; int apLen_[4] = {}; double apG_ = 0.6; Delay pre_; int preLen_ = 1;
  double hpK_ = 0, hpS_ = 0; Delay echo_[2]; int echoLen_ = 1; double echoFb_ = 0;
};

/** Reverb settings written by a SysEx message (Roland DT1 to the system area, 10 00 01-03); false when it writes none. */
inline bool reverbSysex(const uint8_t* sx, size_t size, ReverbSettings& now) {
  if (size < 10 || sx[0] != 0xf0 || sx[1] != 0x41 || sx[3] != 0x16 || sx[4] != 0x12 || sx[5] != 0x10 || sx[6] != 0x00) return false;
  const int a = sx[7]; bool hit = false;
  for (size_t i = 8; i + 2 < size; i++) { const int at = a + int(i - 8); if (at == 1) { now.mode = sx[i]; hit = true; } else if (at == 2) { now.time = sx[i]; hit = true; } else if (at == 3) { now.level = sx[i]; hit = true; } }
  return hit;
}

/** The output stage. Clean by default; `retro` is the stage the v1 always had: two lowpasses at 13.5 kHz (the old DAC
 *  filter) and a soft saturation stepped to an 11-bit converter. Stereo, in place. */
class OutputStage {
 public:
  bool retro = false;
  explicit OutputStage(double rate) { setRate(rate); }
  void setRate(double rate) { for (auto& c : lp_) for (auto& f : c) f.init(rate, 13500, 0.6); }
  void process(float* l, float* r, int n) {
    if (!retro) return;
    float* xs[2] = {l, r};
    for (int c = 0; c < 2; c++) {
      float* x = xs[c]; if (!x) continue;
      lp_[c][0].run(x, n); lp_[c][1].run(x, n);
      for (int i = 0; i < n; i++) { const double v = std::max(-1.0, std::min(1.0, double(x[i]))); x[i] = float(jsRound(std::tanh(1.15 * v) / std::tanh(1.15) * 1024) / 1024); }
    }
  }

 private:
  struct Lowpass {
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, s[4] = {};
    void init(double rate, double hz, double q) {
      const double w = 2 * kPi * std::min(hz, rate / 2 - 1) / rate, alpha = std::sin(w) / (2 * q), cs = std::cos(w), a0 = 1 + alpha;
      b0 = (1 - cs) / 2 / a0; b1 = (1 - cs) / a0; b2 = b0; a1 = -2 * cs / a0; a2 = (1 - alpha) / a0; s[0] = s[1] = s[2] = s[3] = 0;
    }
    void run(float* x, int n) {
      double x1 = s[0], x2 = s[1], y1 = s[2], y2 = s[3];
      for (int i = 0; i < n; i++) { const double v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = float(y); }
      s[0] = x1; s[1] = x2; s[2] = y1; s[3] = y2;
    }
  };
  Lowpass lp_[2][2];
};

}  // namespace mtynu64
