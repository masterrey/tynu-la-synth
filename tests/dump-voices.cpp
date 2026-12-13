// SPDX-License-Identifier: Apache-2.0
// Renders note 60 (velocity 100) of every timbre, dry: held 1 s, then 1 s of release. Raw float32 stereo, interleaved.
#define _CRT_SECURE_NO_WARNINGS
#include <cstdio>
#include "../core/patches.hpp"
int main(int argc, char** argv) {
  using namespace mtynu64;
  FILE* f = std::fopen(argc > 1 ? argv[1] : "voices.f32", "wb");
  std::vector<float> l(48000), r(48000), out(96000);
  for (int p = 0; p <= kPatchCount; p++) {
    Synth synth = makeSynth(48000); synth.volume = 1; synth.reverbAmount = 0; synth.setProgram(p);
    synth.noteOn(p == kPatchCount ? 38 : 60, 100);
    for (int half = 0; half < 2; half++) {
      if (half) synth.noteOff(p == kPatchCount ? 38 : 60);
      synth.render(l.data(), r.data(), 48000);
      for (int i = 0; i < 48000; i++) { out[2 * i] = l[i]; out[2 * i + 1] = r[i]; }
      std::fwrite(out.data(), 4, out.size(), f);
    }
  }
  std::fclose(f); return 0;
}
