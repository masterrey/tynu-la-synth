// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Tynu LA Synth: the MTynu64 timbres as a VST3 / CLAP / LV2 instrument (DPF). One program per timbre plus the drum
// kit; MIDI channel 10 always plays the kit, so a General MIDI song works as it is. MIDI program changes pick a plugin
// program by number, a General MIDI program or an MT-32 preset tone (parameter "MIDI programs").
#include "DistrhoPlugin.hpp"
#include "TynuPrograms.hpp"

START_NAMESPACE_DISTRHO

class TynuLaSynth : public Plugin {
 public:
  enum Param : uint32_t { kProgram, kVolume, kReverb, kReverbTime, kCharacter, kBendRange, kProgramMap, kParamCount };
  static constexpr uint32_t kProgramCount = tynu::kPrograms;

  TynuLaSynth() : Plugin(kParamCount, kProgramCount, 0), synth_(mtynu64::makeSynth(getSampleRate())), drums_(mtynu64::makeSynth(getSampleRate())) {
    drums_.setProgram(mtynu64::kDrumProgram); apply();
  }

 protected:
  const char* getLabel() const override { return "TynuLASynth"; }
  const char* getDescription() const override { return "MTynu64: LA-style synthesis in the spirit of the late-80s PC sound modules. No ROM, no samples. Powered by Tynu."; }
  const char* getMaker() const override { return "Tynu"; }
  const char* getHomePage() const override { return "https://tynuengine.com"; }
  const char* getLicense() const override { return "Apache-2.0"; }
  uint32_t getVersion() const override { return d_version(1, 2, 0); }
  int64_t getUniqueId() const override { return d_cconst('T', 'y', 'L', 'A'); }

  void initParameter(uint32_t index, Parameter& parameter) override {
    parameter.hints = kParameterIsAutomatable;
    switch (index) {
      case kProgram: {
        parameter.name = "Timbre"; parameter.symbol = "timbre"; parameter.hints |= kParameterIsInteger;
        parameter.ranges.def = 0; parameter.ranges.min = 0; parameter.ranges.max = float(kProgramCount - 1);
        auto* values = new ParameterEnumerationValue[kProgramCount];
        for (uint32_t i = 0; i < kProgramCount; i++) { values[i].label = programName(i); values[i].value = float(i); }
        parameter.enumValues.count = kProgramCount; parameter.enumValues.restrictedMode = true; parameter.enumValues.values = values;
        break;
      }
      case kVolume: parameter.name = "Volume"; parameter.symbol = "volume"; parameter.unit = "dB"; parameter.ranges.def = -6; parameter.ranges.min = -48; parameter.ranges.max = 6; break;
      case kReverb: parameter.name = "Reverb"; parameter.symbol = "reverb"; parameter.unit = "%"; parameter.ranges.def = 100; parameter.ranges.min = 0; parameter.ranges.max = 200; break;
      case kReverbTime: parameter.name = "Reverb time"; parameter.symbol = "reverb_time"; parameter.unit = "s"; parameter.ranges.def = 2; parameter.ranges.min = 0.3f; parameter.ranges.max = 6; break;
      case kCharacter: parameter.name = "LA output stage"; parameter.symbol = "character"; parameter.hints |= kParameterIsBoolean; parameter.ranges.def = 1; parameter.ranges.min = 0; parameter.ranges.max = 1; break;
      case kBendRange: parameter.name = "Bend range"; parameter.symbol = "bend_range"; parameter.unit = "st"; parameter.hints |= kParameterIsInteger; parameter.ranges.def = 2; parameter.ranges.min = 0; parameter.ranges.max = 24; break;
      case kProgramMap: {
        parameter.name = "MIDI programs"; parameter.symbol = "midi_programs"; parameter.hints |= kParameterIsInteger;
        parameter.ranges.def = 0; parameter.ranges.min = 0; parameter.ranges.max = 2;
        auto* values = new ParameterEnumerationValue[3];
        values[0].label = "Plugin program number"; values[0].value = 0; values[1].label = "General MIDI"; values[1].value = 1; values[2].label = "MT-32 preset tones"; values[2].value = 2;
        parameter.enumValues.count = 3; parameter.enumValues.restrictedMode = true; parameter.enumValues.values = values;
        break;
      }
    }
  }
  float getParameterValue(uint32_t index) const override { return index < kParamCount ? values_[index] : 0.f; }
  void setParameterValue(uint32_t index, float value) override { if (index < kParamCount) { values_[index] = value; apply(); } }
  void initProgramName(uint32_t index, String& name) override { name = programName(index); }
  void loadProgram(uint32_t index) override { values_[kProgram] = float(index); apply(); }

  void sampleRateChanged(double rate) override { synth_.setSampleRate(rate); drums_.setSampleRate(rate); }
  void deactivate() override { synth_.allSoundOff(); drums_.allSoundOff(); }

  void run(const float**, float** outputs, uint32_t frames, const MidiEvent* events, uint32_t eventCount) override {
    uint32_t done = 0;
    for (uint32_t e = 0; e <= eventCount; e++) {
      const uint32_t until = e < eventCount ? std::min(events[e].frame, frames) : frames;
      if (until > done) { render(outputs, done, until - done); done = until; }
      if (e == eventCount || events[e].size > 3) continue;
      const uint8_t* data = events[e].data; const uint8_t status = data[0] & 0xF0, channel = data[0] & 0x0F;
      mtynu64::Synth& target = channel == 9 ? drums_ : synth_;
      switch (status) {
        case 0x90: target.noteOn(data[1], data[2]); break;
        case 0x80: target.noteOff(data[1]); break;
        case 0xE0: target.setPitchBend((double((data[2] << 7) | data[1]) - 8192) / 8192); break;
        case 0xC0: if (channel != 9) { const int program = tynu::programForMidi(int(values_[kProgramMap] + 0.5f), data[1]); if (program >= 0) { values_[kProgram] = float(program); apply(); } } break;
        case 0xB0:
          if (data[1] == 64) target.setSustain(data[2] >= 64);
          else if (data[1] == 120) target.allSoundOff();
          else if (data[1] == 123) target.allNotesOff();
          break;
      }
    }
  }

 private:
  static const char* programName(uint32_t index) { const int timbre = tynu::timbreOf(int(index)); return timbre < mtynu64::kPatchCount ? mtynu64::patches()[timbre].name : "LA drum kit"; }
  void apply() {
    synth_.setProgram(tynu::timbreOf(int(values_[kProgram] + 0.5f)));
    const float volume = std::pow(10.f, values_[kVolume] / 20.f);
    for (mtynu64::Synth* s : {&synth_, &drums_}) {
      s->volume = volume; s->reverbAmount = values_[kReverb] / 100.f; s->setReverbSeconds(values_[kReverbTime]);
      s->character = values_[kCharacter] >= 0.5f; s->bendRange = values_[kBendRange];
    }
  }
  void render(float** outputs, uint32_t offset, uint32_t frames) {
    synth_.render(outputs[0] + offset, outputs[1] + offset, int(frames));
    float left[256], right[256];
    for (uint32_t at = 0; at < frames; at += 256) {
      const int n = int(std::min<uint32_t>(256, frames - at)); drums_.render(left, right, n);
      for (int i = 0; i < n; i++) { outputs[0][offset + at + i] += left[i]; outputs[1][offset + at + i] += right[i]; }
    }
  }

  mtynu64::Synth synth_, drums_;
  float values_[kParamCount] = {0, -6, 100, 2, 1, 2, 0};

  DISTRHO_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(TynuLaSynth)
};

Plugin* createPlugin() { return new TynuLaSynth(); }

END_NAMESPACE_DISTRHO
