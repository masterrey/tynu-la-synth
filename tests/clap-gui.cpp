// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Opens the plugin window the way a CLAP host does, clicks it like a user and checks that the parameters follow:
//   clap-gui "build\clap\Tynu LA Synth.clap" [screenshot.bmp]
// Steps: click a timbre, drag the Volume knob up, click the LA output stage switch, pick MT-32 program changes. Each step must change
// the parameter the plugin reports. The screenshot is taken of the window on screen (OpenGL), after the clicks.
#define NOMINMAX
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include "../external/DPF/distrho/src/clap/entry.h"
#include "../external/DPF/distrho/src/clap/ext/gui.h"
#include "../external/DPF/distrho/src/clap/ext/params.h"
#include "../external/DPF/distrho/src/clap/host.h"
#include "../external/DPF/distrho/src/clap/plugin-factory.h"
#include "../external/DPF/distrho/src/clap/plugin.h"

namespace {
bool hostResize(const clap_host_t*, uint32_t, uint32_t) { return true; }
bool hostTrue(const clap_host_t*) { return true; }
void hostHints(const clap_host_t*) {}
void hostClosed(const clap_host_t*, bool) {}
const clap_host_gui_t hostGui = {hostHints, hostResize, hostTrue, hostTrue, hostClosed};
const void* hostExtension(const clap_host_t*, const char* id) { return !std::strcmp(id, CLAP_EXT_GUI) ? &hostGui : nullptr; }
void hostNoop(const clap_host_t*) {}
const clap_host_t host = {CLAP_VERSION, nullptr, "tynu-clap-gui", "Tynu", "https://tynuengine.com", "1.0", hostExtension, hostNoop, hostNoop, hostNoop};

uint32_t inSize(const clap_input_events_t*) { return 0; }
const clap_event_header_t* inGet(const clap_input_events_t*, uint32_t) { return nullptr; }
bool outPush(const clap_output_events_t*, const clap_event_header_t*) { return true; }

const clap_plugin_t* plugin; const clap_plugin_params_t* params; HWND child; double scale = 1;
void pump(int ms) {
  const DWORD end = GetTickCount() + DWORD(ms);
  while (GetTickCount() < end) { MSG m; while (PeekMessageA(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageA(&m); } plugin->on_main_thread(plugin); Sleep(5); }
}
// The UI's changes reach the plugin in process(), as in a real host: run one audio block before reading a value.
double value(clap_id id) {
  static std::vector<float> left(256), right(256); float* channels[2] = {left.data(), right.data()};
  clap_audio_buffer_t audio{}; audio.data32 = channels; audio.channel_count = 2;
  clap_input_events_t in{nullptr, inSize, inGet}; clap_output_events_t out{nullptr, outPush};
  clap_process_t process{}; process.frames_count = 256; process.audio_outputs = &audio; process.audio_outputs_count = 1; process.in_events = &in; process.out_events = &out;
  plugin->process(plugin, &process); double v = 0; params->get_value(plugin, id, &v); return v;
}
// x and y are in the UI's own units; the window may be scaled up for the screen's DPI.
void mouse(UINT message, int x, int y, WPARAM keys = 0) { PostMessageA(child, message, keys, MAKELPARAM(int(x * scale), int(y * scale))); pump(60); }
void click(int x, int y) { mouse(WM_MOUSEMOVE, x, y); mouse(WM_LBUTTONDOWN, x, y, MK_LBUTTON); mouse(WM_LBUTTONUP, x, y); }
LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) { return DefWindowProcA(w, m, a, b); }

void screenshot(HWND window, const char* path) {
  RECT r; GetWindowRect(GetWindow(window, GW_CHILD), &r); const int w = r.right - r.left, h = r.bottom - r.top;
  HDC screen = GetDC(nullptr), memory = CreateCompatibleDC(screen); HBITMAP bitmap = CreateCompatibleBitmap(screen, w, h);
  SelectObject(memory, bitmap); BitBlt(memory, 0, 0, w, h, screen, r.left, r.top, SRCCOPY);
  BITMAPINFOHEADER info{sizeof(info), w, h, 1, 24, BI_RGB}; const int stride = (w * 3 + 3) & ~3; std::string pixels(size_t(stride) * h, '\0');
  GetDIBits(memory, bitmap, 0, UINT(h), pixels.data(), reinterpret_cast<BITMAPINFO*>(&info), DIB_RGB_COLORS);
  BITMAPFILEHEADER file{0x4D42, DWORD(sizeof(file) + sizeof(info) + pixels.size()), 0, 0, DWORD(sizeof(file) + sizeof(info))};
  FILE* f = std::fopen(path, "wb"); std::fwrite(&file, sizeof file, 1, f); std::fwrite(&info, sizeof info, 1, f); std::fwrite(pixels.data(), 1, pixels.size(), f); std::fclose(f);
  DeleteObject(bitmap); DeleteDC(memory); ReleaseDC(nullptr, screen);
}
}  // namespace

int main(int argc, char** argv) {
  if (!getenv("NODPI")) SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const char* path = argc > 1 ? argv[1] : "build\\clap\\Tynu LA Synth.clap";
  HMODULE module = LoadLibraryA(path); if (!module) { std::printf("FAIL cannot load\n"); return 1; }
  auto* entry = reinterpret_cast<const clap_plugin_entry_t*>(GetProcAddress(module, "clap_entry")); entry->init(path);
  auto* factory = static_cast<const clap_plugin_factory_t*>(entry->get_factory(CLAP_PLUGIN_FACTORY_ID));
  plugin = factory->create_plugin(factory, &host, factory->get_plugin_descriptor(factory, 0)->id); plugin->init(plugin);
  params = static_cast<const clap_plugin_params_t*>(plugin->get_extension(plugin, CLAP_EXT_PARAMS));
  if (!plugin->activate(plugin, 48000, 1, 256) || !plugin->start_processing(plugin)) { std::printf("FAIL activate\n"); return 1; }
  auto* gui = static_cast<const clap_plugin_gui_t*>(plugin->get_extension(plugin, CLAP_EXT_GUI));
  if (!gui || !gui->is_api_supported(plugin, CLAP_WINDOW_API_WIN32, false) || !gui->create(plugin, CLAP_WINDOW_API_WIN32, false)) { std::printf("FAIL no win32 gui\n"); return 1; }
  uint32_t width = 0, height = 0; gui->get_size(plugin, &width, &height); std::printf("gui size %ux%u\n", width, height);

  WNDCLASSA wc{}; wc.lpfnWndProc = proc; wc.hInstance = GetModuleHandleA(nullptr); wc.lpszClassName = "TynuClapGuiHost"; RegisterClassA(&wc);
  RECT frame{0, 0, LONG(width), LONG(height)}; AdjustWindowRect(&frame, WS_OVERLAPPEDWINDOW, FALSE);
  HWND window = CreateWindowA("TynuClapGuiHost", "Tynu LA Synth (CLAP test host)", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 60, 60, frame.right - frame.left, frame.bottom - frame.top, nullptr, nullptr, wc.hInstance, nullptr);
  clap_window_t parent{CLAP_WINDOW_API_WIN32, {}}; parent.win32 = window;
  if (!gui->set_parent(plugin, &parent) || !gui->show(plugin)) { std::printf("FAIL set_parent/show\n"); return 1; }
  SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE); SetForegroundWindow(window); pump(600);
  child = GetWindow(window, GW_CHILD); if (!child) { std::printf("FAIL no child window\n"); return 1; }

  { RECT r; GetClientRect(child, &r); scale = double(r.right) / 980; std::printf("window %ldx%ld (scale %.2f)\n", r.right, r.bottom, scale); }

  int failures = 0;
  auto check = [&](const char* what, bool ok) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); failures += !ok; };
  // Timbre grid: 10 per row from (14,104), 89.8x30 cells with 6 px gaps, in family order keys, lead, pad, bass, fx, drums.
  const double before = value(0);
  click(14 + 2 * 96 + 45, 104 + 2 * 36 + 15);
  check("clicking a timbre button changes the Timbre parameter", value(0) != before);
  const double volume = value(1);
  mouse(WM_MOUSEMOVE, 60, 412); mouse(WM_LBUTTONDOWN, 60, 412, MK_LBUTTON); mouse(WM_MOUSEMOVE, 60, 382, MK_LBUTTON); mouse(WM_LBUTTONUP, 60, 382);
  check("dragging the Volume knob up raises the volume", value(1) > volume + 1);
  const double stage = value(4);
  click(472, 412);
  check("clicking the switch toggles the LA output stage", value(4) != stage);
  click(472, 412);
  click(560 + 2 * 70 + 35, 412);
  check("clicking MT-32 reads program changes as MT-32 tones", value(6) == 2);
  mouse(WM_MOUSEMOVE, 14 + 3 * 96 + 45, 104 + 15);  // hover a timbre so the display shows its name
  pump(400);
  std::printf("timbre %.0f, volume %.1f dB, stage %.0f, MIDI programs %.0f\n", value(0), value(1), value(4), value(6));
  if (argc > 2) { screenshot(window, argv[2]); std::printf("screenshot: %s\n", argv[2]); }
  gui->destroy(plugin); DestroyWindow(window); plugin->stop_processing(plugin); plugin->deactivate(plugin); plugin->destroy(plugin); entry->deinit(); FreeLibrary(module);
  std::printf(failures ? "%d checks failed\n" : "the window works\n", failures); return failures ? 1 : 0;
}
