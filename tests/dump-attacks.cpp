// SPDX-License-Identifier: Apache-2.0
// Writes every generated attack (note 60) and drum at 48 kHz as raw float32, for tests/check-attacks.mjs.
#define _CRT_SECURE_NO_WARNINGS
#include <cstdio>
#include "../core/mtynu64.hpp"
int main(int argc, char** argv) {
  using namespace mtynu64;
  FILE* f = std::fopen(argc > 1 ? argv[1] : "attacks.f32", "wb");
  for (int k = 1; k <= 9; k++) { auto d = renderAttack(AttackKind(k), 60, 48000); unsigned n = unsigned(d.size()); std::fwrite(&n, 4, 1, f); std::fwrite(d.data(), 4, n, f); }
  for (int note = kFirstDrum; note <= kLastDrum; note++) { auto d = renderDrum(note, 48000); unsigned n = unsigned(d.size()); std::fwrite(&n, 4, 1, f); std::fwrite(d.data(), 4, n, f); }
  std::fclose(f); return 0;
}
