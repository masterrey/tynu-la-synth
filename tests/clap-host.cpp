// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// A minimal CLAP host that checks the built plugin: loads it, lists it, plays a chord on channel 1 and a snare on
// channel 10 for each of a few programs, and fails if the output is silent, not finite or clipped. Writes the audio to a
// WAV so it can be heard:  clap-host "build\clap\Tynu LA Synth.clap" build\clap-check.wav
#define _CRT_SECURE_NO_WARNINGS
#define NOMINMAX
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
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
  for (uint32_t i = 0; p && i < p->count(plugin); i++) { clap_param_info_t info{}; p->get_info(plugin, i, &info); std::printf("param %u: %s [%g..%g] default %g\n", i, info.name, info.min_value, info.max_value, info.default_value); if (!std::strcmp(info.name, "Timbre")) timbre = info.id; }
  const double rate = 48000; const uint32_t block = 512;
  if (!plugin->activate(plugin, rate, 1, block) || !plugin->start_processing(plugin)) { std::printf("FAIL activate\n"); return 1; }
  std::vector<float> left(block), right(block), wav; float* channels[2] = {left.data(), right.data()};
  clap_audio_buffer_t out{}; out.data32 = channels; out.channel_count = 2;
  clap_input_events_t in{}; in.size = inSize; in.get = inGet; clap_output_events_t outEvents{}; outEvents.try_push = outPush;
  int failures = 0; int64_t steady = 0;
  for (int program : {0, 1, 4, 5, 8, 26, 27, 28, 40, 55, 62, 69}) {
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
  plugin->stop_processing(plugin); plugin->deactivate(plugin); plugin->destroy(plugin); entry->deinit(); FreeLibrary(module);
  if (argc > 2) {
    FILE* f = std::fopen(argv[2], "wb"); std::vector<int16_t> pcm(wav.size()); for (size_t i = 0; i < wav.size(); i++) pcm[i] = int16_t(std::max(-1.f, std::min(1.f, wav[i])) * 32767);
    const uint32_t bytes = uint32_t(pcm.size() * 2), header[] = {0x46464952, 36 + bytes, 0x45564157, 0x20746D66, 16, 0x00020001, uint32_t(rate), uint32_t(rate) * 4, 0x00100004, 0x61746164, bytes};
    std::fwrite(header, 4, 11, f); std::fwrite(pcm.data(), 2, pcm.size(), f); std::fclose(f);
  }
  std::printf(failures ? "%d programs failed\n" : "all programs play\n", failures); return failures ? 1 : 0;
}
