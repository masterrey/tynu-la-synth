// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// A minimal CLAP host that checks the built plugin: loads it, lists it, plays a chord on channel 1 and a snare on
// channel 10 for each of a few programs, and fails if the output is silent, not finite or clipped. Writes the audio to a
// WAV so it can be heard. With a MIDI file it then plays the whole song through the plugin (as MIDI events, every
// channel) into a second WAV, and fails the same way:
//   clap-host "build\clap\Tynu LA Synth.clap" build\clap-check.wav [song.mid build\clap-song.wav]
#define _CRT_SECURE_NO_WARNINGS
#define NOMINMAX
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iterator>
#include <vector>
#include "../external/DPF/distrho/src/clap/entry.h"
#include "../external/DPF/distrho/src/clap/events.h"
#include "../external/DPF/distrho/src/clap/ext/params.h"
#include "../external/DPF/distrho/src/clap/plugin-factory.h"
#include "../external/DPF/distrho/src/clap/host.h"
#include "../external/DPF/distrho/src/clap/plugin.h"

namespace {
std::vector<clap_event_note_t> notes;
std::vector<clap_event_param_value_t> params;
std::vector<clap_event_midi_t> midis;
std::vector<const clap_event_header_t*> queue;
uint32_t inSize(const clap_input_events_t*) { return uint32_t(queue.size()); }
const clap_event_header_t* inGet(const clap_input_events_t*, uint32_t i) { return queue[i]; }
bool outPush(const clap_output_events_t*, const clap_event_header_t*) { return true; }
const void* hostExtension(const clap_host_t*, const char*) { return nullptr; }
void hostNoop(const clap_host_t*) {}
const clap_host_t host = {CLAP_VERSION, nullptr, "tynu-clap-check", "Tynu", "https://tynuengine.com", "1.0", hostExtension, hostNoop, hostNoop, hostNoop};

void note(uint16_t type, uint32_t time, int16_t channel, int16_t key, double velocity) {
  clap_event_note_t e{}; e.header = {sizeof(e), time, CLAP_CORE_EVENT_SPACE_ID, type, 0}; e.note_id = -1; e.port_index = 0; e.channel = channel; e.key = key; e.velocity = velocity; notes.push_back(e);
}
void writeWav(const char* path, const std::vector<float>& wav, double rate) {
  FILE* f = std::fopen(path, "wb"); if (!f) return; std::vector<int16_t> pcm(wav.size()); for (size_t i = 0; i < wav.size(); i++) pcm[i] = int16_t(std::max(-1.f, std::min(1.f, wav[i])) * 32767);
  const uint32_t bytes = uint32_t(pcm.size() * 2), header[] = {0x46464952, 36 + bytes, 0x45564157, 0x20746D66, 16, 0x00020001, uint32_t(rate), uint32_t(rate) * 4, 0x00100004, 0x61746164, bytes};
  std::fwrite(header, 4, 11, f); std::fwrite(pcm.data(), 2, pcm.size(), f); std::fclose(f);
}
/** A Standard MIDI File's channel messages with their times in seconds (tempo changes followed). */
struct TimedMidi { double at; uint8_t data[3]; };
std::vector<TimedMidi> readSmf(const char* path) {
  std::ifstream in(path, std::ios::binary); std::vector<uint8_t> d((std::istreambuf_iterator<char>(in)), {}); std::vector<TimedMidi> out;
  auto be = [&](size_t at, int n) { uint32_t v = 0; for (int i = 0; i < n; i++) v = (v << 8) | d[at + i]; return v; };
  auto var = [&](size_t& at) { uint32_t v = 0; for (int i = 0; i < 4 && at < d.size(); i++) { const uint8_t c = d[at++]; v = (v << 7) | (c & 0x7F); if (!(c & 0x80)) break; } return v; };
  if (d.size() < 14 || std::memcmp(d.data(), "MThd", 4)) return out;
  const int tracks = int(be(10, 2)), division = int(be(12, 2)); if (division & 0x8000) return out;
  struct Raw { uint64_t tick; int order; uint8_t s, a, b; uint32_t tempo; }; std::vector<Raw> raw; size_t at = 8 + be(4, 4); int order = 0;
  for (int t = 0; t < tracks && at + 8 <= d.size(); t++) {
    const size_t end = std::min(d.size(), at + 8 + be(at + 4, 4)); size_t p = at + 8; uint64_t tick = 0; uint8_t running = 0;
    while (p < end) {
      tick += var(p); if (p >= end) break; uint8_t s = d[p]; if (s & 0x80) p++; else s = running;
      if (s == 0xFF) { const uint8_t type = d[p++]; const uint32_t len = var(p); if (type == 0x51 && len == 3) raw.push_back({tick, order++, 0xFF, 0, 0, be(p, 3)}); p += len; continue; }
      if (s == 0xF0 || s == 0xF7) { p += var(p); continue; }
      running = s; const int kind = s & 0xF0; const uint8_t a = d[p++], b = (kind == 0xC0 || kind == 0xD0) ? 0 : d[p++]; raw.push_back({tick, order++, s, a, b, 0});
    }
    at = end;
  }
  std::stable_sort(raw.begin(), raw.end(), [](const Raw& x, const Raw& y) { return x.tick != y.tick ? x.tick < y.tick : x.order < y.order; });
  double tempo = 500000, now = 0; uint64_t last = 0;
  for (const Raw& e : raw) { now += double(e.tick - last) * tempo / 1e6 / division; last = e.tick; if (e.s == 0xFF) tempo = e.tempo; else out.push_back({now, {e.s, e.a, e.b}}); }
  return out;
}
}  // namespace

int main(int argc, char** argv) {
  const char* path = argc > 1 ? argv[1] : "build\\clap\\Tynu LA Synth.clap";
  HMODULE module = LoadLibraryA(path); if (!module) { std::printf("FAIL cannot load %s\n", path); return 1; }
  auto* entry = reinterpret_cast<const clap_plugin_entry_t*>(GetProcAddress(module, "clap_entry"));
  if (!entry || !entry->init(path)) { std::printf("FAIL no clap_entry\n"); return 1; }
  auto* factory = static_cast<const clap_plugin_factory_t*>(entry->get_factory(CLAP_PLUGIN_FACTORY_ID));
  const clap_plugin_descriptor_t* d = factory->get_plugin_descriptor(factory, 0);
  std::printf("plugin: %s by %s, id %s, version %s\n", d->name, d->vendor, d->id, d->version);
  const clap_plugin_t* plugin = factory->create_plugin(factory, &host, d->id);
  if (!plugin || !plugin->init(plugin)) { std::printf("FAIL create/init\n"); return 1; }
  auto* p = static_cast<const clap_plugin_params_t*>(plugin->get_extension(plugin, CLAP_EXT_PARAMS));
  clap_id timbre = 0;
  for (uint32_t i = 0; p && i < p->count(plugin); i++) { clap_param_info_t info{}; p->get_info(plugin, i, &info); std::printf("param %u: %s [%g..%g] default %g\n", i, info.name, info.min_value, info.max_value, info.default_value); if (!std::strcmp(info.name, "Program")) timbre = info.id; }
  const double rate = 48000; const uint32_t block = 512;
  if (!plugin->activate(plugin, rate, 1, block) || !plugin->start_processing(plugin)) { std::printf("FAIL activate\n"); return 1; }
  std::vector<float> left(block), right(block), wav; float* channels[2] = {left.data(), right.data()};
  clap_audio_buffer_t out{}; out.data32 = channels; out.channel_count = 2;
  clap_input_events_t in{}; in.size = inSize; in.get = inGet; clap_output_events_t outEvents{}; outEvents.try_push = outPush;
  int failures = 0; int64_t steady = 0;
  for (int program : {0, 4, 16, 24, 33, 48, 52, 56, 68, 72, 88, 104, 112, 123, 124}) {
    double sum = 0, peak = 0; bool finite = true;
    for (int b = 0; b < int(2.0 * rate / block); b++) {
      notes.clear(); params.clear(); queue.clear();
      if (b == 0) { clap_event_param_value_t e{}; e.header = {sizeof(e), 0, CLAP_CORE_EVENT_SPACE_ID, CLAP_EVENT_PARAM_VALUE, 0}; e.param_id = timbre; e.note_id = -1; e.port_index = -1; e.channel = -1; e.key = -1; e.value = program; params.push_back(e); for (int k : {57, 60, 64}) note(CLAP_EVENT_NOTE_ON, 0, 0, int16_t(k), 0.8); note(CLAP_EVENT_NOTE_ON, 100, 9, 38, 0.9); }
      if (b == int(1.0 * rate / block)) for (int k : {57, 60, 64}) note(CLAP_EVENT_NOTE_OFF, 0, 0, int16_t(k), 0);
      for (auto& e : params) queue.push_back(&e.header); for (auto& e : notes) queue.push_back(&e.header);
      clap_process_t process{}; process.steady_time = steady; process.frames_count = block; process.audio_outputs = &out; process.audio_outputs_count = 1; process.in_events = &in; process.out_events = &outEvents;
      plugin->process(plugin, &process); steady += block;
      for (uint32_t i = 0; i < block; i++) { for (float v : {left[i], right[i]}) { finite &= std::isfinite(v) != 0; sum += double(v) * v; peak = std::max(peak, double(std::fabs(v))); } wav.push_back(left[i]); wav.push_back(right[i]); }
    }
    const double rms = 10 * std::log10(sum / (2.0 * rate * 2) + 1e-20), top = 20 * std::log10(peak + 1e-20);
    const bool ok = finite && rms > -50 && peak < 1.0; failures += !ok;
    std::printf("%s program %2d: rms %.1f dBFS, peak %.1f dBFS\n", ok ? "ok  " : "FAIL", program, rms, top);
  }
  std::printf(failures ? "%d programs failed\n" : "all programs play\n", failures);
  if (argc > 2) writeWav(argv[2], wav, rate);
  if (argc > 3) {  // a whole song, as MIDI events on every channel
    const std::vector<TimedMidi> song = readSmf(argv[3]); if (song.empty()) { std::printf("FAIL cannot read %s\n", argv[3]); return 1; }
    std::vector<float> out2; double sum = 0, peak = 0; bool finite = true; size_t next = 0; const double length = song.back().at + 3;
    for (int64_t b = 0; double(b * block) < length * rate; b++) {
      notes.clear(); params.clear(); midis.clear(); queue.clear();
      const double end = double((b + 1) * block) / rate;
      while (next < song.size() && song[next].at < end) { const TimedMidi& m = song[next++]; clap_event_midi_t e{}; e.header = {sizeof(e), uint32_t(std::max(0.0, m.at * rate - double(b * block))), CLAP_CORE_EVENT_SPACE_ID, CLAP_EVENT_MIDI, 0}; e.port_index = 0; std::memcpy(e.data, m.data, 3); midis.push_back(e); }
      for (auto& e : midis) queue.push_back(&e.header);
      clap_process_t process{}; process.steady_time = steady; process.frames_count = block; process.audio_outputs = &out; process.audio_outputs_count = 1; process.in_events = &in; process.out_events = &outEvents;
      plugin->process(plugin, &process); steady += block;
      for (uint32_t i = 0; i < block; i++) { for (float v : {left[i], right[i]}) { finite &= std::isfinite(v) != 0; sum += double(v) * v; peak = std::max(peak, double(std::fabs(v))); } out2.push_back(left[i]); out2.push_back(right[i]); }
    }
    const double rms = 10 * std::log10(sum / double(out2.size()) + 1e-20), top = 20 * std::log10(peak + 1e-20); const bool ok = finite && rms > -50 && peak < 1.0;
    std::printf("%s song %s: %zu MIDI events, %.1f s, rms %.1f dBFS, peak %.1f dBFS\n", ok ? "ok  " : "FAIL", argv[3], song.size(), double(out2.size()) / 2 / rate, rms, top);
    failures += !ok; if (argc > 4) writeWav(argv[4], out2, rate);
  }
  plugin->stop_processing(plugin); plugin->deactivate(plugin); plugin->destroy(plugin); entry->deinit(); FreeLibrary(module);
  return failures ? 1 : 0;
}
