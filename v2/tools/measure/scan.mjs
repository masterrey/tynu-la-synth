// Lists the MT-32 SysEx in a MIDI file by memory region.
import fs from "node:fs";
const buf = fs.readFileSync(process.argv[2]);
let p = 14; const out = [];
const vlq = () => { let v = 0, b; do { b = buf[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
while (p < buf.length) {
  const id = buf.toString("latin1", p, p + 4), len = buf.readUInt32BE(p + 4); p += 8; const end = p + len;
  if (id !== "MTrk") { p = end; continue; }
  let status = 0, tick = 0;
  while (p < end) {
    tick += vlq(); let b = buf[p];
    if (b === 0xf0 || b === 0xf7) { p++; const l = vlq(); out.push({ tick, data: [...buf.subarray(p, p + l)] }); p += l; continue; }
    if (b === 0xff) { p += 2; const l = vlq(); p += l; continue; }
    if (b & 0x80) { status = b; p++; }
    const t = status & 0xf0; p += (t === 0xc0 || t === 0xd0) ? 1 : 2;
  }
  p = end;
}
const regions = {};
for (const { data } of out) {
  if (data[0] !== 0x41 || data[2] !== 0x16 || data[3] !== 0x12) { regions["other"] = (regions["other"] || 0) + 1; continue; }
  const a = (data[4] << 16) | (data[5] << 8) | data[6], n = data.length - 9;
  const r = a >> 16, name = { 3: a >= 0x030110 ? "rhythm setup" : "patch temp (part)", 4: "timbre temp (part)", 5: "patch memory", 8: "timbre memory (custom timbres)", 0x10: "system", 0x20: "display", 0x7f: "reset" }[r] ?? "?" + r.toString(16);
  regions[name] = regions[name] || { messages: 0, bytes: 0 }; regions[name].messages++; regions[name].bytes += n;
}
console.log(process.argv[2].split(/[\\/]/).pop(), out.length, "sysex", JSON.stringify(regions));
