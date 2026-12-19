// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// MTynu64 II: the PCM sample pack (C++ port of v2/src/pcm-pack.ts, reading only). One short mono sample per wave number,
// built by v2/tools/pack/build-pcm-pack.ts from GeneralUser GS (S. Christian Collins).
//
// Layout: "MT64PCM1", a little-endian u32 with the header's byte length, the header as UTF-8 JSON, then the sample data.
// Each wave is IMA-ADPCM (one block per wave, its first sample and step index in the header), "dp8" (8-bit prediction
// residuals in blocks of 32 with a scale byte) or 16-bit PCM ("s16"), at the offset the header gives.
#pragma once
#include <charconv>
#include <cmath>
#include <cstdlib>
#include <cstdint>
#include <cstring>
#include <map>
#include <string>
#include <vector>

namespace mtynu64 {

/** A decoded wave: mono floats, loop [loopStart, loopEnd) (none when loopEnd <= loopStart), the pitch it sounds at
 *  when played at its own rate. */
struct PackSample { std::vector<float> data; double rate = 32000; int loopStart = 0, loopEnd = 0; double rootHz = 261.63; };

namespace pack {

// A small JSON reader for the header: objects, strings and numbers (what the pack writer emits).
struct Json {
  enum Kind { Null, Number, String, Object } kind = Null; double number = 0; std::string text; std::map<std::string, Json> fields;
  const Json* get(const char* key) const { auto it = fields.find(key); return it == fields.end() ? nullptr : &it->second; }
  double num(const char* key, double fallback = 0) const { const Json* j = get(key); return j && j->kind == Number ? j->number : fallback; }
  std::string str(const char* key) const { const Json* j = get(key); return j && j->kind == String ? j->text : std::string(); }
};
struct JsonReader {
  const char* p; const char* end; bool ok = true;
  void space() { while (p < end && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++; }
  std::string string() {
    std::string out; if (p >= end || *p != '"') { ok = false; return out; } p++;
    while (p < end && *p != '"') {
      if (*p == '\\' && p + 1 < end) { p++; const char c = *p++; if (c == 'n') out += '\n'; else if (c == 't') out += '\t'; else if (c == 'u') { p += 4; out += '?'; } else out += c; }
      else out += *p++;
    }
    p++; return out;
  }
  Json value() {
    Json v; space(); if (p >= end) { ok = false; return v; }
    if (*p == '{') {
      v.kind = Json::Object; p++; space();
      if (p < end && *p == '}') { p++; return v; }
      while (ok && p < end) {
        space(); std::string key = string(); space(); if (p >= end || *p != ':') { ok = false; break; } p++;
        v.fields[key] = value(); space();
        if (p < end && *p == ',') { p++; continue; }
        if (p < end && *p == '}') { p++; break; }
        ok = false;
      }
    } else if (*p == '"') { v.kind = Json::String; v.text = string(); }
    else if (*p == 't' || *p == 'f' || *p == 'n') { v.kind = *p == 'n' ? Json::Null : Json::Number; v.number = *p == 't'; while (p < end && *p >= 'a' && *p <= 'z') p++; }
    else { v.kind = Json::Number; const auto res = std::from_chars(p, end, v.number); if (res.ec != std::errc()) ok = false; else p = res.ptr; }  // locale-free
    return v;
  }
};

inline const int kImaSteps[89] = {7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767};
inline const int kImaIndex[8] = {-1, -1, -1, -1, 2, 4, 6, 8};

inline void imaDecode(const uint8_t* data, int length, int first, int index, std::vector<float>& out) {
  out.assign(size_t(std::max(0, length)), 0.f); if (length <= 0) return; out[0] = float(first / 32768.0);
  int pred = first, idx = index;
  for (int i = 1; i < length; i++) {
    const int b = data[(i - 1) >> 1], code = (i - 1) & 1 ? b >> 4 : b & 15, step = kImaSteps[idx];
    int diff = step >> 3; if (code & 4) diff += step; if (code & 2) diff += step >> 1; if (code & 1) diff += step >> 2;
    pred = std::max(-32768, std::min(32767, code & 8 ? pred - diff : pred + diff));
    idx = std::max(0, std::min(88, idx + kImaIndex[code & 7]));
    out[size_t(i)] = float(pred / 32768.0);
  }
}

inline void dp8Decode(const uint8_t* data, int length, int order, std::vector<float>& out) {
  out.assign(size_t(std::max(0, length)), 0.f); size_t at = 0; double a = 0, b = 0;
  for (int i0 = 0; i0 < length; i0 += 32) {
    const double q = std::ldexp(1.0, -(int(int8_t(data[at++])) + 7));
    for (int i = i0; i < std::min(length, i0 + 32); i++) { const int r = int8_t(data[at++]); const double v = (order == 2 ? 2 * a - b : a) + r * q; b = a; a = v; out[size_t(i)] = float(v); }
  }
}

}  // namespace pack

/** Reads a pack into samples by wave number (an empty array on a bad pack). `credit` receives the header's credit line. */
inline std::vector<PackSample> readPack(const uint8_t* bytes, size_t size, std::vector<int>& waves, std::string* credit = nullptr) {
  std::vector<PackSample> samples; waves.clear();
  if (size < 12 || std::memcmp(bytes, "MT64PCM1", 8) != 0) return samples;
  const uint32_t len = uint32_t(bytes[8]) | uint32_t(bytes[9]) << 8 | uint32_t(bytes[10]) << 16 | uint32_t(bytes[11]) << 24;
  if (12 + size_t(len) > size) return samples;
  pack::JsonReader r{reinterpret_cast<const char*>(bytes + 12), reinterpret_cast<const char*>(bytes + 12 + len)};
  const pack::Json header = r.value(); if (!r.ok) return samples;
  if (credit) *credit = header.str("credit");
  const pack::Json* list = header.get("waves"); if (!list) return samples;
  const size_t base = 12 + len;
  for (const auto& [key, w] : list->fields) {
    const size_t offset = size_t(w.num("offset")), count = size_t(w.num("bytes")); const int length = int(w.num("length"));
    if (base + offset + count > size) continue;
    const uint8_t* raw = bytes + base + offset; const std::string codec = w.str("codec");
    PackSample s; s.rate = w.num("rate", 32000); s.loopStart = int(w.num("loopStart")); s.loopEnd = int(w.num("loopEnd")); s.rootHz = w.num("rootHz", 261.63);
    if (codec == "ima") pack::imaDecode(raw, length, int(w.num("first")), int(w.num("index")), s.data);
    else if (codec == "dp8") pack::dp8Decode(raw, length, int(w.num("order", 1)), s.data);
    else { s.data.resize(size_t(length)); for (int i = 0; i < length; i++) s.data[size_t(i)] = float(int16_t(uint16_t(raw[2 * i] | raw[2 * i + 1] << 8)) / 32768.0); }
    waves.push_back(std::atoi(key.c_str())); samples.push_back(std::move(s));
  }
  return samples;
}

}  // namespace mtynu64
