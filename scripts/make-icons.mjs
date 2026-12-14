// Generates the PWA icons (no image dependencies): a rising amber column under a dashed target line.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [0x13, 0x19, 0x22], AMBER = [0xeb, 0xb0, 0x4b], CHALK = [0xec, 0xe8, 0xe1];

function shade(x, y) {
  // unit coordinates 0..1
  const inRoundRect = (x0, y0, x1, y1, r) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  if (inRoundRect(0.39, 0.36, 0.61, 0.8, 0.035)) return AMBER;
  if (y > 0.255 && y < 0.285 && x > 0.24 && x < 0.76 && Math.floor((x - 0.24) / 0.065) % 2 === 0) return CHALK;
  if (inRoundRect(0.24, 0.8, 0.76, 0.83, 0.012)) return CHALK;
  return BG;
}

function png(size) {
  const ss = 4, raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = shade((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (ss * ss));
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) writeFileSync(`public/${name}`, png(size));
writeFileSync("public/icon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#131922"/><rect x="39" y="36" width="22" height="44" rx="3.5" fill="#ebb04b"/><path d="M24 27h52" stroke="#ece8e1" stroke-width="3" stroke-dasharray="6.5 6.5"/><rect x="24" y="80" width="52" height="3" rx="1.2" fill="#ece8e1"/></svg>`);
console.log("icons written");
