// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// The plugin window (DPF + NanoVG): an amber display with the current timbre, every timbre and the drum kit as
// buttons coloured by family, knobs for the parameters, the LA output stage switch, how MIDI program changes are read
// (plugin numbers, General MIDI or MT-32) and a playable keyboard.
// Knobs: drag up and down (Shift for fine steps), mouse wheel, Ctrl+click resets.
#include "DistrhoUI.hpp"
#include "TynuPrograms.hpp"
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>

START_NAMESPACE_DISTRHO

using namespace DGL_NAMESPACE;

namespace {
enum Param : uint32_t { kProgram, kVolume, kReverb, kReverbTime, kCharacter, kBendRange, kProgramMap, kParamCount };
constexpr int kPrograms = tynu::kPrograms;
constexpr float kWidth = 980, kHeight = 548, kPi = 3.14159265f;

Color rgb(uint32_t hex, float alpha = 1.f) { return Color(int(hex >> 16 & 255), int(hex >> 8 & 255), int(hex & 255), alpha); }
const Color kBack = rgb(0x15100b), kPanel = rgb(0x211910), kEdge = rgb(0x3a2c1b), kAmber = rgb(0xffb347), kDim = rgb(0x8c6a3c), kText = rgb(0xf3e6d0);

struct Family { const char* id; const char* label; uint32_t color; };
const Family kFamilies[] = {{"keys", "Keys", 0xf0a040}, {"lead", "Lead", 0xe5704e}, {"pad", "Pad", 0x7f9fdc}, {"bass", "Bass", 0x6cc28a}, {"fx", "FX", 0xc489e2}, {"drums", "Drums", 0xd9cfae}};
const char* familyOf(int program) { const int t = tynu::timbreOf(program); return t < mtynu64::kPatchCount ? mtynu64::patches()[t].category : "drums"; }
uint32_t colorOf(int program) { for (const Family& f : kFamilies) if (!std::strcmp(f.id, familyOf(program))) return f.color; return 0xd9cfae; }
const char* nameOf(int program) { const int t = tynu::timbreOf(program); return t < mtynu64::kPatchCount ? mtynu64::patches()[t].name : "LA drum kit"; }

struct Knob { uint32_t param; const char* label; float min, max, def, x; };
const Knob kKnobs[] = {{kVolume, "Volume", -48, 6, -6, 60}, {kReverb, "Reverb", 0, 200, 100, 160}, {kReverbTime, "Reverb time", 0.3f, 6, 2, 260}, {kBendRange, "Bend range", 0, 24, 2, 360}};
constexpr float kPanelY = 352, kKnobY = 412, kKnobR = 26;
const char* const kMaps[] = {"Plugin #", "GM", "MT-32"};
constexpr float kMapX = 560, kMapW = 70;

constexpr int kFirstKey = 48, kKeyCount = 37;  // C3 to C6
constexpr float kKeysX = 14, kKeysY = 474, kKeysW = 952, kKeysH = 64;
bool isBlack(int note) { const int n = note % 12; return n == 1 || n == 3 || n == 6 || n == 8 || n == 10; }
int whiteCount() { int count = 0; for (int i = 0; i < kKeyCount; i++) count += !isBlack(kFirstKey + i); return count; }
}  // namespace

class TynuLaSynthUI : public UI {
 public:
  // Drawn in 980x548 units and scaled to the screen: the window opens at the host's scale factor (DPF's own
  // automatic scaling applies the factor twice when the window was already created scaled).
  TynuLaSynthUI() : UI(uint(kWidth), uint(kHeight)) {
    loadSharedResources();
    const double factor = getScaleFactor();
    const uint width = uint(kWidth * factor + 0.5), height = uint(kHeight * factor + 0.5);
    setGeometryConstraints(width, height, true);
    if (factor != 1.0) setSize(width, height);
    for (uint32_t i = 0; i < kParamCount; i++) values_[i] = 0;
    values_[kVolume] = -6; values_[kReverb] = 100; values_[kReverbTime] = 2; values_[kCharacter] = 1; values_[kBendRange] = 2; values_[kProgramMap] = 0;
  }

 protected:
  void parameterChanged(uint32_t index, float value) override { if (index < kParamCount) { values_[index] = value; repaint(); } }
  void programLoaded(uint32_t index) override { values_[kProgram] = float(index); repaint(); }

  void onNanoDisplay() override {
    scale(ratio(), ratio());
    fontFace(NANOVG_DEJAVU_SANS_TTF);
    box(0, 0, kWidth, kHeight, 0, kBack);
    header();
    timbres();
    controls();
    keyboard();
  }

  bool onMouse(const MouseEvent& event) override {
    const float x = float(event.pos.getX()) / pointer(), y = float(event.pos.getY()) / pointer();
    if (event.button != 1) return false;
    if (!event.press) {
      if (drag_ >= 0) { editParameter(kKnobs[drag_].param, false); drag_ = -1; }
      if (held_ >= 0) { sendNote(0, uint8_t(held_), 0); held_ = -1; repaint(); }
      return true;
    }
    const int program = timbreAt(x, y);
    if (program >= 0) { change(kProgram, float(program)); return true; }
    for (int i = 0; i < int(sizeof(kKnobs) / sizeof(kKnobs[0])); i++) {
      const Knob& k = kKnobs[i];
      if (std::hypot(x - k.x, y - kKnobY) > kKnobR + 6) continue;
      if (event.mod & kModifierControl) { change(k.param, k.def); return true; }
      drag_ = i; dragY_ = y; dragValue_ = values_[k.param]; editParameter(k.param, true);
      return true;
    }
    if (x >= kSwitchX && x <= kSwitchX + 64 && y >= kKnobY - 18 && y <= kKnobY + 18) { change(kCharacter, values_[kCharacter] > 0.5f ? 0.f : 1.f); return true; }
    if (y >= kKnobY - 14 && y <= kKnobY + 14 && x >= kMapX && x < kMapX + 3 * kMapW) { change(kProgramMap, float(int((x - kMapX) / kMapW))); return true; }
    const int note = keyAt(x, y);
    if (note >= 0) { held_ = note; sendNote(0, uint8_t(note), uint8_t(velocityAt(note, y))); repaint(); return true; }
    return false;
  }

  bool onMotion(const MotionEvent& event) override {
    const float x = float(event.pos.getX()) / pointer(), y = float(event.pos.getY()) / pointer();
    if (drag_ >= 0) {
      const Knob& k = kKnobs[drag_];
      const float range = k.max - k.min, scale = (event.mod & kModifierShift) ? 900.f : 180.f;
      float value = std::fmin(k.max, std::fmax(k.min, dragValue_ + (dragY_ - y) / scale * range));
      if (k.param == kBendRange) value = std::round(value);
      if (value != values_[k.param]) { values_[k.param] = value; setParameterValue(k.param, value); repaint(); }
      return true;
    }
    if (held_ >= 0) {
      const int note = keyAt(x, y);
      if (note >= 0 && note != held_) { sendNote(0, uint8_t(held_), 0); held_ = note; sendNote(0, uint8_t(note), uint8_t(velocityAt(note, y))); repaint(); }
      return true;
    }
    const int hover = timbreAt(x, y);
    if (hover != hover_) { hover_ = hover; repaint(); }
    return false;
  }

  bool onScroll(const ScrollEvent& event) override {
    const float x = float(event.pos.getX()) / pointer(), y = float(event.pos.getY()) / pointer();
    for (const Knob& k : kKnobs) {
      if (std::hypot(x - k.x, y - kKnobY) > kKnobR + 6) continue;
      const float step = k.param == kBendRange ? 1.f : (k.max - k.min) / 100.f;
      change(k.param, std::fmin(k.max, std::fmax(k.min, values_[k.param] + float(event.delta.getY()) * step)));
      return true;
    }
    if (timbreAt(x, y) >= 0 || (y > 70 && y < 90)) {
      const int next = int(values_[kProgram] + 0.5f) - (event.delta.getY() > 0 ? 1 : -1);
      change(kProgram, float((next + kPrograms) % kPrograms));
      return true;
    }
    return false;
  }

 private:
  static constexpr int kColumns = 10;
  static constexpr float kGridX = 14, kGridY = 104, kCellW = 89.8f, kCellH = 30, kGap = 6, kSwitchX = 440;
  float values_[kParamCount];
  int drag_ = -1, held_ = -1, hover_ = -1;
  // Drawing: the widget may keep its 980x548 size while DPF stretches it over a window made larger for the screen's
  // scale factor (then ratio() is 1), or be resized to the scaled size (then ratio() is the factor).
  float ratio() const { return float(getHeight()) / kHeight; }
  // Pointer events always arrive in window pixels, so they are divided by the scale factor.
  float pointer() const { return float(getScaleFactor()); }
  float dragY_ = 0, dragValue_ = 0;

  void change(uint32_t param, float value) {
    values_[param] = value; editParameter(param, true); setParameterValue(param, value); editParameter(param, false); repaint();
  }

  void box(float x, float y, float w, float h, float r, const Color& fill) { beginPath(); roundedRect(x, y, w, h, r); fillColor(fill); NanoVG::fill(); }
  void outline(float x, float y, float w, float h, float r, const Color& color, float width = 1) { beginPath(); roundedRect(x + .5f, y + .5f, w - 1, h - 1, r); strokeColor(color); strokeWidth(width); stroke(); }
  void label(float x, float y, float size, int align, const Color& color, const char* string) { fontSize(size); textAlign(align); fillColor(color); text(x, y, string, nullptr); }

  void header() {
    box(0, 0, kWidth, 78, 0, kPanel);
    beginPath(); rect(0, 77, kWidth, 1); fillColor(kEdge); fill();
    label(22, 34, 28, ALIGN_LEFT | ALIGN_MIDDLE, kAmber, "TYNU");
    label(104, 30, 15, ALIGN_LEFT | ALIGN_MIDDLE, kText, "LA SYNTH");
    label(104, 48, 11, ALIGN_LEFT | ALIGN_MIDDLE, kDim, "MTynu64  \xC2\xB7  LA-style, no ROM");
    // the display: program number, timbre and what is being changed
    const float lx = 400, ly = 14, lw = kWidth - 414, lh = 50;
    box(lx, ly, lw, lh, 6, rgb(0x0b0805));
    beginPath(); roundedRect(lx, ly, lw, lh, 6); fillPaint(linearGradient(lx, ly, lx, ly + lh, rgb(0xffb347, .10f), rgb(0xffb347, .02f))); fill();
    outline(lx, ly, lw, lh, 6, kEdge);
    const int program = int(values_[kProgram] + 0.5f);
    char line[96];
    std::snprintf(line, sizeof line, "%02d  %s", program + 1, nameOf(program));
    label(lx + 14, ly + 20, 18, ALIGN_LEFT | ALIGN_MIDDLE, kAmber, line);
    if (drag_ >= 0) { const Knob& k = kKnobs[drag_]; std::snprintf(line, sizeof line, "%s  %s", k.label, format(k.param).c_str()); }
    else if (hover_ >= 0 && hover_ != program) std::snprintf(line, sizeof line, "\xE2\x96\xB8 %s", nameOf(hover_));
    else std::snprintf(line, sizeof line, "%s  \xC2\xB7  vol %s  \xC2\xB7  rev %s  \xC2\xB7  MIDI programs: %s", familyLabel(program), format(kVolume).c_str(), format(kReverb).c_str(), mapLabel());
    label(lx + 14, ly + 39, 11, ALIGN_LEFT | ALIGN_MIDDLE, kDim, line);
  }

  const char* mapLabel() const { const int m = int(values_[kProgramMap] + 0.5f); return m == 1 ? "General MIDI" : m == 2 ? "MT-32 tones" : "plugin #"; }
  static const char* familyLabel(int program) { for (const Family& f : kFamilies) if (!std::strcmp(f.id, familyOf(program))) return f.label; return ""; }

  std::string format(uint32_t param) const {
    char out[32]; const float v = values_[param];
    switch (param) {
      case kVolume: std::snprintf(out, sizeof out, "%+.1f dB", v); break;
      case kReverb: std::snprintf(out, sizeof out, "%.0f%%", v); break;
      case kReverbTime: std::snprintf(out, sizeof out, "%.1f s", v); break;
      case kBendRange: std::snprintf(out, sizeof out, "\xC2\xB1%.0f st", v); break;
      default: std::snprintf(out, sizeof out, "%.2f", v);
    }
    return out;
  }

  // Programs in family order, kColumns per row; the order on screen is the order of the families above.
  int order_[kPrograms];
  bool ordered_ = false;
  const int* order() {
    if (!ordered_) { int n = 0; for (const Family& f : kFamilies) for (int p = 0; p < kPrograms; p++) if (!std::strcmp(familyOf(p), f.id)) order_[n++] = p; ordered_ = true; }
    return order_;
  }
  void cell(int slot, float& x, float& y) const { x = kGridX + float(slot % kColumns) * (kCellW + kGap); y = kGridY + float(slot / kColumns) * (kCellH + kGap); }
  int timbreAt(float x, float y) {
    for (int slot = 0; slot < kPrograms; slot++) { float cx, cy; cell(slot, cx, cy); if (x >= cx && x < cx + kCellW && y >= cy && y < cy + kCellH) return order()[slot]; }
    return -1;
  }

  void timbres() {
    // family legend
    float lx = kGridX;
    for (const Family& f : kFamilies) {
      box(lx, 88, 8, 8, 2, rgb(f.color));
      label(lx + 13, 92, 11, ALIGN_LEFT | ALIGN_MIDDLE, kDim, f.label);
      lx += 22 + std::strlen(f.label) * 7.f;
    }
    label(kWidth - 14, 92, 11, ALIGN_RIGHT | ALIGN_MIDDLE, kDim, "MIDI channel 10 always plays the drum kit");
    const int current = int(values_[kProgram] + 0.5f);
    for (int slot = 0; slot < kPrograms; slot++) {
      const int p = order()[slot]; float x, y; cell(slot, x, y);
      const bool on = p == current, hover = p == hover_;
      const Color tint = rgb(colorOf(p));
      box(x, y, kCellW, kCellH, 5, on ? rgb(colorOf(p), .9f) : (hover ? rgb(0x2e2316) : kPanel));
      if (!on) { box(x, y + 6, 3, kCellH - 12, 1.5f, tint); outline(x, y, kCellW, kCellH, 5, kEdge); }
      // "LA piano" shows as "Piano": the family colour already says what the bank is
      std::string name = nameOf(p);
      if (name.rfind("LA ", 0) == 0) name = name.substr(3);
      if (!name.empty() && name[0] >= 'a' && name[0] <= 'z') name[0] = char(name[0] - 32);
      float size = 12; Rectangle<float> bounds; bool fits = false;
      for (; size >= 9.5f; size -= 0.5f) { fontSize(size); if (textBounds(0, 0, name.c_str(), nullptr, bounds) <= kCellW - 12) { fits = true; break; } }
      const Color ink = on ? rgb(0x1a130b) : kText;
      if (fits) label(x + kCellW / 2 + 2, y + kCellH / 2 + 1, size, ALIGN_CENTER | ALIGN_MIDDLE, ink, name.c_str());
      else { fontSize(10); textLineHeight(1.0f); textAlign(ALIGN_CENTER | ALIGN_MIDDLE); fillColor(ink); textBox(x + 6, y + kCellH / 2 - 4.5f, kCellW - 10, name.c_str(), nullptr); }
    }
  }

  void knob(const Knob& k) {
    const float v = (values_[k.param] - k.min) / (k.max - k.min), a0 = kPi * 0.75f, a1 = kPi * 2.25f, a = a0 + v * (a1 - a0);
    beginPath(); arc(k.x, kKnobY, kKnobR, a0, a1, CW); strokeColor(kEdge); strokeWidth(5); lineCap(ROUND); stroke();
    beginPath(); arc(k.x, kKnobY, kKnobR, a0, std::fmax(a, a0 + 0.001f), CW); strokeColor(kAmber); strokeWidth(5); stroke();
    beginPath(); circle(k.x, kKnobY, kKnobR - 7); fillPaint(radialGradient(k.x - 5, kKnobY - 7, 2, kKnobR, rgb(0x4a3a26), rgb(0x1e170f))); fill();
    beginPath(); moveTo(k.x + std::cos(a) * 6, kKnobY + std::sin(a) * 6); lineTo(k.x + std::cos(a) * (kKnobR - 10), kKnobY + std::sin(a) * (kKnobR - 10));
    strokeColor(kText); strokeWidth(2.5f); stroke();
    label(k.x, kKnobY - kKnobR - 12, 11, ALIGN_CENTER | ALIGN_MIDDLE, kDim, k.label);
    label(k.x, kKnobY + kKnobR + 12, 12, ALIGN_CENTER | ALIGN_MIDDLE, kText, format(k.param).c_str());
  }

  void controls() {
    box(14, kPanelY, kWidth - 28, 112, 8, kPanel);
    outline(14, kPanelY, kWidth - 28, 112, 8, kEdge);
    for (const Knob& k : kKnobs) knob(k);
    // LA output stage switch
    const bool on = values_[kCharacter] > 0.5f;
    label(kSwitchX + 32, kKnobY - kKnobR - 12, 11, ALIGN_CENTER | ALIGN_MIDDLE, kDim, "LA output stage");
    box(kSwitchX, kKnobY - 14, 64, 28, 14, on ? rgb(0xffb347, .85f) : kEdge);
    beginPath(); circle(on ? kSwitchX + 50 : kSwitchX + 14, kKnobY, 11); fillColor(on ? rgb(0x1a130b) : kDim); fill();
    label(kSwitchX + 32, kKnobY + kKnobR + 12, 12, ALIGN_CENTER | ALIGN_MIDDLE, kText, on ? "11-bit warmth" : "clean");
    // how MIDI program changes are read: a three-way switch
    const int map = int(values_[kProgramMap] + 0.5f);
    label(kMapX + 1.5f * kMapW, kKnobY - kKnobR - 12, 11, ALIGN_CENTER | ALIGN_MIDDLE, kDim, "MIDI program changes");
    for (int i = 0; i < 3; i++) {
      const float x = kMapX + float(i) * kMapW;
      box(x + 1, kKnobY - 14, kMapW - 2, 28, 6, i == map ? rgb(0xffb347, .85f) : rgb(0x2e2316));
      if (i != map) outline(x + 1, kKnobY - 14, kMapW - 2, 28, 6, kEdge);
      label(x + kMapW / 2, kKnobY + 1, 12, ALIGN_CENTER | ALIGN_MIDDLE, i == map ? rgb(0x1a130b) : kText, kMaps[i]);
    }
    label(kMapX + 1.5f * kMapW, kKnobY + kKnobR + 12, 11, ALIGN_CENTER | ALIGN_MIDDLE, kDim, map == 2 ? "for MT-32 game music" : map == 1 ? "for General MIDI files" : "program change = button number");
    // credits
    label(kWidth - 30, kPanelY + 38, 12, ALIGN_RIGHT | ALIGN_MIDDLE, kAmber, "Powered by Tynu");
    label(kWidth - 30, kPanelY + 56, 11, ALIGN_RIGHT | ALIGN_MIDDLE, kDim, "tynuengine.com");
    label(kWidth - 30, kPanelY + 82, 10, ALIGN_RIGHT | ALIGN_MIDDLE, kDim, "drag knobs \xC2\xB7 Shift fine \xC2\xB7 Ctrl+click resets");
  }

  // Keyboard: white keys across the width, black keys on top; clicking lower on a key plays louder.
  float whiteW() const { return kKeysW / float(whiteCount()); }
  void keyRect(int note, float& x, float& w, float& h) const {
    int whites = 0; for (int n = kFirstKey; n < note; n++) whites += !isBlack(n);
    const float ww = whiteW();
    if (isBlack(note)) { w = ww * 0.62f; x = kKeysX + whites * ww - w / 2; h = kKeysH * 0.6f; }
    else { w = ww; x = kKeysX + whites * ww; h = kKeysH; }
  }
  int keyAt(float x, float y) const {
    if (y < kKeysY || y > kKeysY + kKeysH) return -1;
    for (int pass = 0; pass < 2; pass++)
      for (int i = 0; i < kKeyCount; i++) {
        const int note = kFirstKey + i; if (isBlack(note) != (pass == 0)) continue;
        float kx, kw, kh; keyRect(note, kx, kw, kh);
        if (x >= kx && x < kx + kw && y < kKeysY + kh) return note;
      }
    return -1;
  }
  int velocityAt(int note, float y) const { float kx, kw, kh; keyRect(note, kx, kw, kh); return int(std::fmin(127.f, 50 + 77 * (y - kKeysY) / kh)); }

  void keyboard() {
    for (int pass = 0; pass < 2; pass++)
      for (int i = 0; i < kKeyCount; i++) {
        const int note = kFirstKey + i; const bool black = isBlack(note);
        if (black != (pass == 1)) continue;
        float x, w, h; keyRect(note, x, w, h);
        const bool down = note == held_;
        if (black) box(x, kKeysY, w, h, 2, down ? kAmber : rgb(0x1b140d));
        else { box(x + 1, kKeysY, w - 2, h, 3, down ? kAmber : rgb(0xeadcc4)); }
        if (!black && note % 12 == 0) { char name[8]; std::snprintf(name, sizeof name, "C%d", note / 12 - 1); label(x + w / 2, kKeysY + h - 9, 9, ALIGN_CENTER | ALIGN_MIDDLE, rgb(0x6b5638), name); }
      }
  }

  DISTRHO_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(TynuLaSynthUI)
};

UI* createUI() { return new TynuLaSynthUI(); }

END_NAMESPACE_DISTRHO
