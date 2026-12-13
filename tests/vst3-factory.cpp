// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
// Loads the VST3 binary and lists its factory classes through the plain VST3 ABI (no SDK needed).
#define NOMINMAX
#include <windows.h>
#include <cstdio>
#include <cstdint>
struct PFactoryInfo { char vendor[64]; char url[256]; char email[128]; int32_t flags; };
struct PClassInfo { char cid[16]; int32_t cardinality; char category[32]; char name[64]; };
struct IPluginFactory {
  virtual int32_t __stdcall queryInterface(const char*, void**) = 0; virtual uint32_t __stdcall addRef() = 0; virtual uint32_t __stdcall release() = 0;
  virtual int32_t __stdcall getFactoryInfo(PFactoryInfo*) = 0; virtual int32_t __stdcall countClasses() = 0; virtual int32_t __stdcall getClassInfo(int32_t, PClassInfo*) = 0;
};
int main(int argc, char** argv) {
  const char* path = argc > 1 ? argv[1] : "build\\vst3\\Tynu LA Synth.vst3\\Contents\\x86_64-win\\Tynu LA Synth.vst3";
  HMODULE module = LoadLibraryA(path); if (!module) { std::printf("FAIL cannot load\n"); return 1; }
  using Init = bool (*)(); if (auto init = reinterpret_cast<Init>(GetProcAddress(module, "InitDll"))) init();
  using Get = IPluginFactory* (*)(); auto get = reinterpret_cast<Get>(GetProcAddress(module, "GetPluginFactory"));
  IPluginFactory* factory = get ? get() : nullptr; if (!factory) { std::printf("FAIL no factory\n"); return 1; }
  PFactoryInfo info{}; factory->getFactoryInfo(&info); std::printf("vendor: %s, url: %s\n", info.vendor, info.url);
  const int count = factory->countClasses();
  for (int i = 0; i < count; i++) { PClassInfo c{}; factory->getClassInfo(i, &c); std::printf("class %d: %s (%s)\n", i, c.name, c.category); }
  factory->release(); return count >= 1 ? 0 : 1;
}
