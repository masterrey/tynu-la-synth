// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// What the plugin and its window share: the parameters, their ranges and labels, and the program families.
#pragma once
#include <mutex>
#include "../core/mtynu64.hpp"

namespace tynu {

constexpr int kProgramCount = mtynu64::kPrograms;
enum Param : uint32_t { kProgram, kVolume, kReverbMode, kReverbTime, kReverbLevel, kRetro, kBendRange, kProgramMap, kParamCount };
struct ParamInfo { const char* name; const char* symbol; const char* unit; float def, min, max; bool integer, boolean; };
inline const ParamInfo kParams[kParamCount] = {
  {"Program", "program", "", 0, 0, 127, true, false},
  {"Volume", "volume", "dB", 0, -48, 12, false, false},
  {"Reverb mode", "reverb_mode", "", 0, 0, 3, true, false},
  {"Reverb time", "reverb_time", "", 5, 0, 7, true, false},
  {"Reverb level", "reverb_level", "", 3, 0, 7, true, false},
  {"Retro output", "retro", "", 0, 0, 1, false, true},
  {"Bend range", "bend_range", "st", 2, 0, 24, true, false},
  {"MIDI programs", "midi_programs", "", 0, 0, 1, true, false},
};
inline const char* const kReverbModes[4] = {"Room", "Hall", "Plate", "Tap delay"};
inline const char* const kProgramMaps[2] = {"MT-32 numbers", "General MIDI"};
inline int enumCount(uint32_t param) { return param == kProgram ? kProgramCount : param == kReverbMode ? 4 : param == kProgramMap ? 2 : 0; }
inline const char* enumLabel(uint32_t param, int i) { return param == kProgram ? mtynu64::programName(i) : param == kReverbMode ? kReverbModes[i & 3] : kProgramMaps[i & 1]; }

/** Program families, in the MT-32's order: the first program of each and its colour. */
struct Family { int first; const char* label; uint32_t color; };
inline const Family kFamilies[] = {{0, "Keys", 0xf0a040}, {24, "Synth", 0x7f9fdc}, {48, "Strings", 0xe5704e}, {64, "Bass", 0x6cc28a}, {72, "Wind", 0x9fd0c8}, {88, "Brass", 0xe0b860}, {96, "Mallets", 0xc489e2}, {112, "Perc & FX", 0xd9cfae}};
constexpr int kFamilyCount = int(sizeof kFamilies / sizeof kFamilies[0]);
inline int familyOf(int program) { int f = 0; for (int i = 0; i < kFamilyCount; i++) if (program >= kFamilies[i].first) f = i; return f; }

/** Installs the PCM pack once per process (every instance shares it). */
inline void ensurePack(const uint8_t* bytes, size_t size) { static std::once_flag once; std::call_once(once, [&] { mtynu64::installPcmPack(bytes, size); }); }

}  // namespace tynu
