// Writes a displacement map PNG (R = x shift, G = y shift, 128 = none) as base64 for the lens filter.
import zlib from 'node:zlib'; import fs from 'node:fs';
const W = 256, H = 128;
const ramp = (t, edge) => t < edge ? 128 + 127 * (1 - t / edge) ** 2 : t > 1 - edge ? 128 - 128 * ((t - (1 - edge)) / edge) ** 2 : 128;
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; for (let x = 0; x < W; x++) { const o = y * (W * 3 + 1) + 1 + x * 3;
  raw[o] = Math.round(ramp(x / (W - 1), 0.16)); raw[o + 1] = Math.round(ramp(y / (H - 1), 0.32)); raw[o + 2] = 128; } }
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync('/tmp/redesign-tools4/glass/lensmap.png', png);
