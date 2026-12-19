// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Reinaldo Ramos and Tynu contributors. Part of tynu-la-synth (MTynu64): see LICENSE and NOTICE.
//
// Writes a binary file as the body of a C++ byte array, for building the PCM pack into the plugin:
//   embed-pack v2/pack/mtynu64-pcm.bin build/gen/mtynu64-pcm.inc
#define _CRT_SECURE_NO_WARNINGS
#include <cstdio>
int main(int argc, char** argv) {
  if (argc < 3) { std::fprintf(stderr, "usage: embed-pack in.bin out.inc\n"); return 2; }
  FILE* in = std::fopen(argv[1], "rb"); if (!in) { std::fprintf(stderr, "cannot read %s\n", argv[1]); return 1; }
  FILE* out = std::fopen(argv[2], "wb"); if (!out) { std::fclose(in); return 1; }
  int c, n = 0; long total = 0;
  while ((c = std::fgetc(in)) != EOF) { std::fprintf(out, n == 31 ? "%d,\n" : "%d,", c); n = (n + 1) & 31; total++; }
  std::fclose(in); std::fclose(out); std::printf("embedded %ld bytes\n", total); return total > 0 ? 0 : 1;
}
