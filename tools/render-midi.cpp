// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Renders a Standard MIDI File with MTynu64 into a 16-bit stereo WAV:
//   render-midi song.mid song.wav [--rate 48000] [--program N] [--gain 0.7]
// Each channel plays the MTynu64 timbre nearest its General MIDI program (or --program for every melodic channel);
// channel 10 plays the drum kit.
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include "../core/patches.hpp"

namespace {

struct Event { uint64_t tick; int order; uint8_t status, a, b; uint32_t tempo; };

uint32_t readVar(const std::vector<uint8_t>& d, size_t& at) { uint32_t v = 0; for (int i = 0; i < 4 && at < d.size(); i++) { const uint8_t c = d[at++]; v = (v << 7) | (c & 0x7F); if (!(c & 0x80)) break; } return v; }
uint32_t be(const std::vector<uint8_t>& d, size_t at, int bytes) { uint32_t v = 0; for (int i = 0; i < bytes; i++) v = (v << 8) | d[at + i]; return v; }

/** MTynu64 timbre (by id) for each family of 8 General MIDI programs. */
int timbreFor(int program) {
  static const char* byFamily[16] = {"mt-piano", "mt-vibes", "mt-organ", "mt-guitar", "mt-bass", "mt-strings", "mt-strings", "mt-brass",
                                     "mt-sax", "mt-flute", "mt-lead", "mt-warmpad", "mt-fantasia", "mt-kalimba", "mt-timpani", "mt-orchhit"};
  // Same table as gmTimbre() in web/src/midi.ts.
  static const std::pair<int, const char*> exact[] = {{6, "mt-harpsi"}, {7, "mt-clav"}, {8, "mt-bell"}, {9, "mt-bell"}, {10, "mt-bell"}, {11, "mt-vibes"}, {12, "mt-vibes"}, {13, "mt-kalimba"},
                                                       {14, "mt-bell"}, {20, "mt-calliope"}, {35, "mt-fretless"}, {36, "mt-slap"}, {37, "mt-slap"}, {45, "mt-pizz"}, {46, "mt-harp"},
                                                       {47, "mt-timpani"}, {52, "mt-choir"}, {53, "mt-choir"}, {54, "mt-choir"}, {55, "mt-orchhit"}, {56, "mt-trumpet"}, {78, "mt-calliope"},
                                                       {98, "mt-glass"}, {108, "mt-kalimba"}, {112, "mt-bell"}, {114, "mt-steel"}};
  const char* id = byFamily[(program / 8) & 15];
  for (const auto& [p, name] : exact) if (p == program) id = name;
  const mtynu64::Patch* list = mtynu64::patches();
  for (int i = 0; i < mtynu64::kPatchCount; i++) if (std::strcmp(list[i].id, id) == 0) return i;
  return 0;
}

}  // namespace

int main(int argc, char** argv) {
  if (argc < 3) { std::cerr << "usage: render-midi in.mid out.wav [--rate 48000] [--program N] [--gain 0.7]\n"; return 2; }
  double rate = 48000, gain = 0.7; int forced = -1;
  for (int i = 3; i + 1 < argc; i += 2) { if (!std::strcmp(argv[i], "--rate")) rate = std::atof(argv[i + 1]); else if (!std::strcmp(argv[i], "--program")) forced = std::atoi(argv[i + 1]); else if (!std::strcmp(argv[i], "--gain")) gain = std::atof(argv[i + 1]); }
  std::ifstream in(argv[1], std::ios::binary); std::vector<uint8_t> d((std::istreambuf_iterator<char>(in)), {});
  if (d.size() < 14 || std::memcmp(d.data(), "MThd", 4) != 0) { std::cerr << "not a MIDI file\n"; return 1; }
  const int tracks = int(be(d, 10, 2)), division = int(be(d, 12, 2));
  if (division & 0x8000) { std::cerr << "SMPTE time is not supported\n"; return 1; }
  std::vector<Event> events; size_t at = 8 + be(d, 4, 4); int order = 0;
  for (int t = 0; t < tracks && at + 8 <= d.size(); t++) {
    const size_t length = be(d, at + 4, 4), end = std::min(d.size(), at + 8 + length); size_t p = at + 8; uint64_t tick = 0; uint8_t running = 0;
    while (p < end) {
      tick += readVar(d, p); if (p >= end) break;
      uint8_t status = d[p];
      if (status & 0x80) p++; else status = running;
      if (status == 0xFF) { const uint8_t type = d[p++]; const uint32_t len = readVar(d, p); if (type == 0x51 && len == 3) events.push_back({tick, order++, 0xFF, 0, 0, be(d, p, 3)}); p += len; continue; }
      if (status == 0xF0 || status == 0xF7) { const uint32_t len = readVar(d, p); p += len; continue; }
      running = status; const int kind = status & 0xF0; const uint8_t a = d[p++]; const uint8_t b = (kind == 0xC0 || kind == 0xD0) ? 0 : d[p++];
      events.push_back({tick, order++, status, a, b, 0});
    }
    at = end;
  }
  std::stable_sort(events.begin(), events.end(), [](const Event& x, const Event& y) { return x.tick != y.tick ? x.tick < y.tick : x.order < y.order; });

  std::vector<mtynu64::Synth> synths; synths.reserve(16);
  for (int channel = 0; channel < 16; channel++) { synths.push_back(mtynu64::makeSynth(rate)); synths.back().setProgram(channel == 9 ? mtynu64::kDrumProgram : forced >= 0 ? forced : timbreFor(0)); }
  std::vector<int16_t> pcm; float peak = 0; std::vector<float> l(256), r(256), mixL(256), mixR(256);
  auto render = [&](uint64_t frames) {
    while (frames > 0) {
      const int n = int(std::min<uint64_t>(frames, 256)); std::fill(mixL.begin(), mixL.begin() + n, 0.f); std::fill(mixR.begin(), mixR.begin() + n, 0.f);
      for (auto& synth : synths) { synth.render(l.data(), r.data(), n); for (int i = 0; i < n; i++) { mixL[i] += l[i]; mixR[i] += r[i]; } }
      for (int i = 0; i < n; i++) for (float v : {mixL[i], mixR[i]}) { v *= float(gain); peak = std::max(peak, std::fabs(v)); pcm.push_back(int16_t(std::clamp(v, -1.f, 1.f) * 32767)); }
      frames -= uint64_t(n);
    }
  };
  double tempo = 500000, carry = 0; uint64_t last = 0;
  for (const Event& e : events) {
    const double frames = double(e.tick - last) * tempo / 1e6 / division * rate + carry; const uint64_t whole = uint64_t(frames); carry = frames - double(whole); render(whole); last = e.tick;
    if (e.status == 0xFF) { tempo = e.tempo; continue; }
    const int channel = e.status & 0x0F, kind = e.status & 0xF0; auto& synth = synths[channel];
    if (kind == 0x90) synth.noteOn(e.a, e.b);
    else if (kind == 0x80) synth.noteOff(e.a);
    else if (kind == 0xC0 && channel != 9 && forced < 0) synth.setProgram(timbreFor(e.a));
    else if (kind == 0xE0) synth.setPitchBend((double((e.b << 7) | e.a) - 8192) / 8192);
    else if (kind == 0xB0 && e.a == 64) synth.setSustain(e.b >= 64);
    else if (kind == 0xB0 && e.a == 7) synth.volume = 0.5f * e.b / 100.f;
    else if (kind == 0xB0 && (e.a == 123 || e.a == 120)) synth.allNotesOff();
  }
  for (auto& synth : synths) synth.allNotesOff();
  render(uint64_t(rate * 3));  // the tails and the reverb

  std::ofstream out(argv[2], std::ios::binary);
  auto u32 = [&](uint32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); }; auto u16 = [&](uint16_t v) { out.write(reinterpret_cast<const char*>(&v), 2); };
  const uint32_t bytes = uint32_t(pcm.size() * 2);
  out.write("RIFF", 4); u32(36 + bytes); out.write("WAVEfmt ", 8); u32(16); u16(1); u16(2); u32(uint32_t(rate)); u32(uint32_t(rate) * 4); u16(4); u16(16);
  out.write("data", 4); u32(bytes); out.write(reinterpret_cast<const char*>(pcm.data()), bytes);
  std::cout << argv[2] << ": " << pcm.size() / 2 / rate << " s, peak " << 20 * std::log10(std::max(peak, 1e-9f)) << " dBFS" << (peak > 1 ? " (clipped: lower --gain)" : "") << "\n";
  return 0;
}
