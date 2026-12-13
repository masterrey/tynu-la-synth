// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
#pragma once

#define DISTRHO_PLUGIN_BRAND "Tynu"
#define DISTRHO_PLUGIN_NAME "Tynu LA Synth"
#define DISTRHO_PLUGIN_URI "https://tynuengine.com/plugins/tynu-la-synth"
#define DISTRHO_PLUGIN_CLAP_ID "com.tynuengine.tynu-la-synth"
#define DISTRHO_PLUGIN_BRAND_ID Tynu
#define DISTRHO_PLUGIN_UNIQUE_ID TyLA

#define DISTRHO_PLUGIN_HAS_UI 1
#define DISTRHO_UI_USE_NANOVG 1
#define DISTRHO_UI_USER_RESIZABLE 0
#define DISTRHO_PLUGIN_IS_SYNTH 1
// Attacks are generated (and cached) the first time a note plays them.
#define DISTRHO_PLUGIN_IS_RT_SAFE 0
#define DISTRHO_PLUGIN_NUM_INPUTS 0
#define DISTRHO_PLUGIN_NUM_OUTPUTS 2
#define DISTRHO_PLUGIN_WANT_PROGRAMS 1
#define DISTRHO_PLUGIN_WANT_MIDI_INPUT 1

#define DISTRHO_PLUGIN_VST3_CATEGORIES "Instrument|Synth|Stereo"
#define DISTRHO_PLUGIN_CLAP_FEATURES "instrument", "synthesizer", "stereo"
#define DISTRHO_PLUGIN_LV2_CATEGORY "lv2:InstrumentPlugin"
