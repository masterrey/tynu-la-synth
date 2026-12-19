// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Renders with the C++ engine what tests/check-voices.ts renders with the TypeScript one (v2/src), for the parity check:
//   dump-voices v2/pack/mtynu64-pcm.bin build/voices.f32
// Items, in order: every program at keys 36, 60 and 84 (velocity 100, held 0.5 s) and at key 60 with velocities 30 and
// 127; every kit key (velocity 100, held 0.1 s, at its panpot); one bent note; the reverb's impulse in each mode; the
// retro output stage on a sine; the whole Synth playing a MIDI sequence (song()). Each item: u32 frame count, then the left floats, then the right floats.
#define _CRT_SECURE_NO_WARNINGS
#include <cstdio>
#include <vector>
#include "../core/mtynu64.hpp"

using namespace mtynu64;

static FILE* out;
// The MIDI sequence of the Synth item, step by step (2000 samples each): the same in tests/check-voices.ts.
static std::vector<std::vector<uint8_t>> songStep(int i) {
  std::vector<std::vector<uint8_t>> m;
  if (i == 0) {
    m.push_back({0xF0, 0x41, 0x10, 0x16, 0x12, 0x10, 0x00, 0x01, 0x01, 0x05, 0x05, 0x69, 0xF7});
    m.push_back({0xC0, 48}); m.push_back({0xC1, 0}); m.push_back({0xC2, 88}); m.push_back({0xB1, 10, 20}); m.push_back({0xB0, 7, 90});
    m.push_back({0xB2, 101, 0}); m.push_back({0xB2, 100, 0}); m.push_back({0xB2, 6, 12});
  }
  if (i < 44) { m.push_back({0x90, uint8_t(48 + (i * 5) % 24), 80}); const uint8_t drums[4] = {36, 38, 42, 46}; m.push_back({0x99, drums[i % 4], uint8_t(70 + i)}); }
  if (i >= 3 && i < 47) m.push_back({0x80, uint8_t(48 + ((i - 3) * 5) % 24), 0});
  if (i == 8) m.push_back({0x92, 60, 100});
  if (i >= 8 && i < 30) { const int b = 8192 + int(std::floor(4000 * std::sin(i / 3.0) + 0.5)); m.push_back({0xE2, uint8_t(b & 127), uint8_t(b >> 7)}); }
  if (i == 30) m.push_back({0x82, 60, 0});
  if (i == 10) { m.push_back({0x91, 60, 90}); m.push_back({0x91, 64, 90}); m.push_back({0x91, 67, 90}); }
  if (i == 20) m.push_back({0xB0, 64, 127});
  if (i == 28) m.push_back({0xB0, 64, 0});
  if (i == 40) { m.push_back({0x81, 60, 0}); m.push_back({0x81, 64, 0}); m.push_back({0x81, 67, 0}); }
  return m;
}
static void item(const std::vector<float>& l, const std::vector<float>& r) {
  const unsigned n = unsigned(l.size()); std::fwrite(&n, 4, 1, out); std::fwrite(l.data(), 4, n, out); std::fwrite(r.data(), 4, n, out);
}

int main(int argc, char** argv) {
  if (argc < 3) { std::fprintf(stderr, "usage: dump-voices pack.bin out.f32\n"); return 2; }
  FILE* f = std::fopen(argv[1], "rb"); if (!f) { std::fprintf(stderr, "cannot read %s\n", argv[1]); return 1; }
  std::vector<uint8_t> pack; { uint8_t buf[65536]; size_t n; while ((n = std::fread(buf, 1, sizeof buf, f)) > 0) pack.insert(pack.end(), buf, buf + n); } std::fclose(f);
  if (!installPcmPack(pack.data(), pack.size())) { std::fprintf(stderr, "bad pack\n"); return 1; }
  out = std::fopen(argv[2], "wb"); if (!out) return 1;
  std::vector<float> l, r;
  for (int p = 0; p < kPrograms; p++) {
    for (int key : {36, 60, 84}) { renderNote(program(p), key, 100, 0.5, l, r, 7, 1.5); item(l, r); }
    for (int vel : {30, 127}) { renderNote(program(p), 60, vel, 0.5, l, r, 7, 1.5); item(l, r); }
  }
  for (int key = 24; key <= 108; key++) { Drum d; if (!drum(key, d)) continue; renderNote(*d.timbre, key, 100, 0.1, l, r, d.pan, 1.5); item(l, r); }
  { // a bent note: the wheel moves every 32 samples
    NoteVoice v(program(88), 60, 100); const int n = 32000; l.assign(n, 0); r.assign(n, 0);
    for (int at = 0; at < n; at += 32) { v.bend = 2 * std::sin(at / 3000.0); v.render(l.data(), at, 32, r.data()); if (at == 16000) v.release(); }
    item(l, r);
  }
  for (int mode = 0; mode < 4; mode++) {
    Reverb rv(32000); rv.set(mode, 5, 7); const int n = 32000; std::vector<float> x(n, 0.f); x[0] = 1; l.assign(n, 0); r.assign(n, 0);
    for (int at = 0; at < n; at += 100) rv.process(x.data() + at, l.data() + at, r.data() + at, 100);
    item(l, r);
  }
  { OutputStage o(32000); o.retro = true; const int n = 4000; l.resize(n); r.resize(n); for (int i = 0; i < n; i++) { l[size_t(i)] = float(0.9 * std::sin(2 * kPi * 440 * i / 32000)); r[size_t(i)] = float(0.5 * std::sin(2 * kPi * 660 * i / 32000)); } o.process(l.data(), r.data(), n); item(l, r); }
  { // the Synth at 32 kHz (no resampling): 48 steps of 2000 samples, then a second of tail
    Synth synth(kNoteRate); const int steps = 48, step = 2000, n = steps * step + 32000; l.assign(n, 0); r.assign(n, 0);
    for (int i = 0; i < steps; i++) { for (auto& m : songStep(i)) synth.midi(m.data(), m.size()); synth.render(l.data() + i * step, r.data() + i * step, step); }
    synth.render(l.data() + steps * step, r.data() + steps * step, 32000); item(l, r);
  }
  std::fclose(out); return 0;
}
