// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// The plugin's program numbers. Version 1 had 27 timbres and the drum kit as program 28 (index 27); the timbres added
// later come after the kit, so sessions saved with version 1 open on the same sounds.
#pragma once
#include "../core/patches.hpp"

namespace tynu {
/** Plugin programs: every timbre plus the drum kit. */
constexpr int kPrograms = mtynu64::kPatchCount + 1;
/** The plugin program of the drum kit. */
constexpr int kDrumSlot = 27;
/** The synth program (timbre index, or mtynu64::kDrumProgram) of a plugin program. */
constexpr int timbreOf(int program) { return program < kDrumSlot ? program : program == kDrumSlot ? mtynu64::kDrumProgram : program - 1; }
/** The plugin program of a timbre index. */
constexpr int programOf(int timbre) { return timbre == mtynu64::kDrumProgram ? kDrumSlot : timbre < kDrumSlot ? timbre : timbre + 1; }
/** How the plugin reads MIDI program changes. */
enum ProgramMap { kMapPlugin, kMapGm, kMapMt32 };
/** The plugin program a MIDI program change selects (-1: none). */
inline int programForMidi(int map, int value) {
  if (value < 0 || value > 127) return -1;
  if (map == kMapGm) return programOf(mtynu64::kGmProgram[value]);
  if (map == kMapMt32) return programOf(mtynu64::kMt32Program[value]);
  return value < kPrograms ? value : -1;
}
}  // namespace tynu
