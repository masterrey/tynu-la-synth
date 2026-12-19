// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II: the MT-32 timbre format, read byte for byte (what games send by SysEx). The layout follows the MT-32
// owner's manual; this is our own code. C++ port of v2/src/timbre.ts, and the helpers every part of the engine shares.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>

namespace mtynu64 {

constexpr double kPi = 3.14159265358979323846;
/** JavaScript's Math.round (halves go up), so the C++ engine rounds where the TypeScript one does. */
inline double jsRound(double x) { return std::floor(x + 0.5); }

struct WG { int coarse, fine, keyfollow, bender, waveform, pcmWave, pulseWidth, pulseVelo; };
struct PitchEnv { int depth, velo, timeKeyfollow; int time[4]; int level[5]; };
struct LFO { int rate, depth, modSens; };
struct TVF { int cutoff, resonance, keyfollow, biasPoint, biasLevel, envDepth, envVelo, envDepthKeyfollow, envTimeKeyfollow; int time[5]; int level[4]; };
struct TVA { int level, velo, biasPoint1, biasLevel1, biasPoint2, biasLevel2, envTimeKeyfollow, envTimeVelo; int time[5]; int level4[4]; };
struct PartialParams { WG wg; PitchEnv pitchEnv; LFO lfo; TVF tvf; TVA tva; };
struct Timbre { char name[11]; int structure12, structure34, partialMask; bool noSustain; PartialParams partials[4]; };

constexpr int kTimbreBytes = 246, kPartialBytes = 58;
/** Highest value of each byte of a partial (owner's manual parameter ranges). */
constexpr int kPartialMax[58] = {96, 100, 16, 1, 1, 127, 100, 14, 10, 3, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 30, 14, 127, 14, 100, 100, 4, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 127, 12, 127, 12, 4, 4, 100, 100, 100, 100, 100, 100, 100, 100, 100};
/** Structures 1-13: which partial of a pair is PCM (bit 1 = first, bit 0 = second) and how the pair combines. */
constexpr int kStructurePcm[13] = {0, 0, 2, 2, 1, 3, 3, 0, 3, 0, 2, 1, 3};
enum class PairMix { Mix, RingMix, Ring, Stereo };
constexpr PairMix kStructureMix[13] = {PairMix::Mix, PairMix::RingMix, PairMix::Mix, PairMix::RingMix, PairMix::RingMix, PairMix::Mix, PairMix::RingMix, PairMix::Stereo, PairMix::Stereo, PairMix::Ring, PairMix::Ring, PairMix::Ring, PairMix::Ring};
/** True when partial i (0-3) of a timbre is PCM. */
inline bool partialIsPcm(const Timbre& t, int i) { const int s = i < 2 ? t.structure12 : t.structure34; return ((kStructurePcm[s] >> (1 - (i & 1))) & 1) == 1; }

/** Reads a 246-byte timbre (values past a parameter's range are clamped, as a sound module would). */
inline Timbre parseTimbre(const uint8_t* b) {
  Timbre t{};
  for (int i = 0; i < 10; i++) t.name[i] = char(b[i] & 0x7f);
  int end = 10; while (end > 0 && (t.name[end - 1] == ' ' || t.name[end - 1] == 0)) end--; t.name[end] = 0;
  t.structure12 = std::min(b[10] & 0x7f, 12); t.structure34 = std::min(b[11] & 0x7f, 12); t.partialMask = b[12] & 0x0f; t.noSustain = (b[13] & 1) == 1;
  for (int p = 0; p < 4; p++) {
    const uint8_t* o = b + 14 + p * kPartialBytes; auto v = [&](int i) { return std::min(int(o[i] & 0x7f), kPartialMax[i]); };
    PartialParams& q = t.partials[p];
    q.wg = {v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7)};
    q.pitchEnv.depth = v(8); q.pitchEnv.velo = v(9); q.pitchEnv.timeKeyfollow = v(10);
    for (int i = 0; i < 4; i++) q.pitchEnv.time[i] = v(11 + i);
    for (int i = 0; i < 5; i++) q.pitchEnv.level[i] = v(15 + i);
    q.lfo = {v(20), v(21), v(22)};
    q.tvf.cutoff = v(23); q.tvf.resonance = v(24); q.tvf.keyfollow = v(25); q.tvf.biasPoint = v(26); q.tvf.biasLevel = v(27);
    q.tvf.envDepth = v(28); q.tvf.envVelo = v(29); q.tvf.envDepthKeyfollow = v(30); q.tvf.envTimeKeyfollow = v(31);
    for (int i = 0; i < 5; i++) q.tvf.time[i] = v(32 + i);
    for (int i = 0; i < 4; i++) q.tvf.level[i] = v(37 + i);
    q.tva.level = v(41); q.tva.velo = v(42); q.tva.biasPoint1 = v(43); q.tva.biasLevel1 = v(44); q.tva.biasPoint2 = v(45); q.tva.biasLevel2 = v(46);
    q.tva.envTimeKeyfollow = v(47); q.tva.envTimeVelo = v(48);
    for (int i = 0; i < 5; i++) q.tva.time[i] = v(49 + i);
    for (int i = 0; i < 4; i++) q.tva.level4[i] = v(54 + i);
  }
  return t;
}

// ---- Where a note sits in the stereo field (v2/src/mix.ts) ----
// The MT-32's pan is a 0-14 panpot per part and per rhythm key, 14 hard left, 7 the middle. Constant power, landing on
// the MT-32's measured steps within ~1.5 dB.
constexpr int kPanCenter = 7;
/** Left and right gains for a panpot 0-14 (14 left). */
inline void panGains(double pan, double& left, double& right) {
  const double x = std::max(0.0, std::min(14.0, pan)) / 14, a = x * kPi / 2;
  left = std::sqrt(2.0) * std::sin(a); right = std::sqrt(2.0) * std::cos(a);
}
/** The panpot MIDI pan (CC 10) sets: on the MT-32, 127 is left. */
inline int panFromCc(int v) { return int(jsRound(std::max(0, std::min(127, v)) * 14.0 / 127)); }
/** Where a panpot puts a note: the MT-32's 8 places (2 panpot values each), none in the middle. */
inline double panPlace(double p) { static const double kPlace[8] = {0, 1.47, 3.38, 5.74, 8.26, 10.62, 12.53, 14}; return kPlace[int(std::max(0.0, std::min(14.0, jsRound(p)))) >> 1]; }
/** The parts' panpots at power-on (parts 1-8). */
constexpr int kPartPanDefault[8] = {9, 7, 9, 5, 11, 1, 14, 7};

}  // namespace mtynu64
