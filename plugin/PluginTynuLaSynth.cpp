// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Tynu LA Synth 2: MTynu64 II as a VST3 / CLAP / standalone instrument (DPF). Sixteen MIDI channels, each playing one
// of the 128 programs of our bank (MIDI program changes, in the MT-32's numbering or General MIDI); channel 10 plays
// the drum kit. The reverb is the MT-32's controls (mode, time, level), on by default, and follows the reverb SysEx a
// song sends. The PCM sample pack (GeneralUser GS samples) is built into the plugin.
#include "DistrhoPlugin.hpp"
#include "TynuPrograms.hpp"

namespace {
/** v2/pack/mtynu64-pcm.bin, made into an array by tools/embed-pack.cpp at build time. */
const uint8_t kPcmPack[] = {
#include "mtynu64-pcm.inc"
};
}  // namespace

START_NAMESPACE_DISTRHO

class TynuLaSynth : public Plugin {
 public:
  TynuLaSynth() : Plugin(tynu::kParamCount, tynu::kProgramCount, 0), synth_(getSampleRate()) {
    tynu::ensurePack(kPcmPack, sizeof kPcmPack);
    apply();
  }

 protected:
  const char* getLabel() const override { return "TynuLASynth"; }
  const char* getDescription() const override { return "MTynu64 II: LA-style synthesis with 128 programs and a drum kit, in the spirit of the late-80s PC sound modules. No ROM. Samples from GeneralUser GS. Powered by Tynu."; }
  const char* getMaker() const override { return "Tynu"; }
  const char* getHomePage() const override { return "https://tynuengine.com"; }
  const char* getLicense() const override { return "Apache-2.0"; }
  uint32_t getVersion() const override { return d_version(2, 0, 0); }
  int64_t getUniqueId() const override { return d_cconst('T', 'y', 'L', 'A'); }

  void initParameter(uint32_t index, Parameter& parameter) override {
    using namespace tynu;
    parameter.hints = kParameterIsAutomatable;
    const ParamInfo& info = kParams[index];
    parameter.name = info.name; parameter.symbol = info.symbol; parameter.unit = info.unit;
    parameter.ranges.def = info.def; parameter.ranges.min = info.min; parameter.ranges.max = info.max;
    if (info.integer) parameter.hints |= kParameterIsInteger;
    if (info.boolean) parameter.hints |= kParameterIsBoolean;
    const int count = enumCount(index);
    if (count) {
      auto* values = new ParameterEnumerationValue[count];
      for (int i = 0; i < count; i++) { values[i].label = enumLabel(index, i); values[i].value = float(i); }
      parameter.enumValues.count = count; parameter.enumValues.restrictedMode = true; parameter.enumValues.values = values;
    }
  }
  float getParameterValue(uint32_t index) const override { return index < tynu::kParamCount ? values_[index] : 0.f; }
  void setParameterValue(uint32_t index, float value) override {
    if (index >= tynu::kParamCount) return;
    values_[index] = value;
    if (index == tynu::kProgram) synth_.setProgramAll(int(value + 0.5f));
    apply();
  }
  void initProgramName(uint32_t index, String& name) override { name = mtynu64::programName(int(index)); }
  void loadProgram(uint32_t index) override { values_[tynu::kProgram] = float(index); synth_.setProgramAll(int(index)); }

  void sampleRateChanged(double rate) override { synth_.setOutputRate(rate); }
  void activate() override { synth_.setOutputRate(getSampleRate()); }
  void deactivate() override { synth_.allSoundOff(); }

  void run(const float**, float** outputs, uint32_t frames, const MidiEvent* events, uint32_t eventCount) override {
    uint32_t done = 0;
    for (uint32_t e = 0; e <= eventCount; e++) {
      const uint32_t until = e < eventCount ? std::min(events[e].frame, frames) : frames;
      if (until > done) { synth_.render(outputs[0] + done, outputs[1] + done, int(until - done)); done = until; }
      if (e == eventCount) continue;
      const MidiEvent& m = events[e];
      synth_.midi(m.size > MidiEvent::kDataSize ? m.dataExt : m.data, m.size);
    }
  }

 private:
  void apply() {
    using namespace tynu;
    synth_.volume = std::pow(10.0, values_[kVolume] / 20.0);
    synth_.setReverb(int(values_[kReverbMode] + 0.5f), int(values_[kReverbTime] + 0.5f), int(values_[kReverbLevel] + 0.5f));
    synth_.setRetro(values_[kRetro] >= 0.5f);
    synth_.bendRange = values_[kBendRange];
    synth_.gmPrograms = values_[kProgramMap] >= 0.5f;
  }

  mtynu64::Synth synth_;
  float values_[tynu::kParamCount] = {0, 0, 0, 5, 3, 0, 2, 0};

  DISTRHO_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(TynuLaSynth)
};

Plugin* createPlugin() { return new TynuLaSynth(); }

END_NAMESPACE_DISTRHO
