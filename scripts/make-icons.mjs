// Draws the home-screen icon (a small candlestick chart) without any image library.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const rect = (x, y, w, h, [r, g, b]) => {
    for (let j = Math.round(y * size); j < Math.round((y + h) * size); j++)
      for (let i = Math.round(x * size); i < Math.round((x + w) * size); i++) raw.set([r, g, b], j * (size * 3 + 1) + 1 + i * 3);
  };
  rect(0, 0, 1, 1, [13, 17, 23]);
  for (const [x, top, bottom, bodyTop, bodyH, color] of [
    [0.2, 0.45, 0.82, 0.55, 0.2, [248, 81, 73]],
    [0.43, 0.3, 0.72, 0.38, 0.26, [63, 185, 80]],
    [0.66, 0.16, 0.6, 0.24, 0.24, [247, 147, 26]],
  ]) {
    rect(x + 0.06, top, 0.02, bottom - top, color);
    rect(x, bodyTop, 0.14, bodyH, color);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  writeFileSync(
    `public/${name}.png`,
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]),
  );
}
