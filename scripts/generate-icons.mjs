// Membuat ikon PWA (PNG) dari bentuk logo MelekInfo tanpa dependency tambahan.
// Jalankan ulang setelah mengubah warna/bentuk: `node scripts/generate-icons.mjs`
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [255, 247, 230]; // #fff7e6
const INK = [28, 27, 24]; // #1c1b18
const ACCENT = [194, 65, 12]; // #c2410c
const SS = 4; // supersampling untuk anti-aliasing

// Logo "Bulat M" (sama dengan public/favicon.svg), dalam koordinat SVG 0..100:
// lingkaran tinta, huruf M krem di dalamnya, titik oranye di kanan atas.
const CIRCLE = { x: 48, y: 54, r: 38 };
const DOT = { x: 78, y: 22, r: 11 };
const M = [[28, 72], [28, 38], [38, 38], [48, 54], [58, 38], [68, 38], [68, 72], [59, 72], [59, 53], [48, 69], [37, 53], [37, 72]];
// Kotak pembatas logo (x 10..89, y 11..92) dipusatkan di ikon.
const MARK = { cx: 49.5, cy: 51.5, size: 82 };

function inPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Warna logo di titik (x, y) ikon 0..1; `fill` = bagian sisi ikon yang dipakai logo.
function mark(x, y, fill) {
  const sx = MARK.cx + ((x - 0.5) / fill) * MARK.size;
  const sy = MARK.cy + ((y - 0.5) / fill) * MARK.size;
  if (Math.hypot(sx - DOT.x, sy - DOT.y) <= DOT.r) return ACCENT;
  if (Math.hypot(sx - CIRCLE.x, sy - CIRCLE.y) <= CIRCLE.r) return inPolygon(sx, sy, M) ? BG : INK;
  return BG;
}

function roundedRect(x, y, radius) {
  const qx = Math.max(Math.abs(x - 0.5) - (0.5 - radius), 0);
  const qy = Math.max(Math.abs(y - 0.5) - (0.5 - radius), 0);
  return Math.hypot(qx, qy) <= radius;
}

function render(size, { maskable, fill = maskable ? 0.66 : 0.8 }) {
  const px = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxi = 0; pxi < size; pxi++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (pxi + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          // Ikon "maskable" mengisi penuh (OS yang memotong bentuknya); ikon biasa bersudut membulat.
          if (!maskable && !roundedRect(x, y, 0.22)) continue;
          const c = mark(x, y, fill);
          acc[0] += c[0];
          acc[1] += c[1];
          acc[2] += c[2];
          acc[3] += 255;
        }
      }
      const n = SS * SS;
      const a = acc[3] / n;
      const i = (py * size + pxi) * 4;
      // Warna di-unpremultiply agar tepi sudut transparan tetap bersih.
      px[i] = a ? acc[0] / (acc[3] / 255) : 0;
      px[i + 1] = a ? acc[1] / (acc[3] / 255) : 0;
      px[i + 2] = a ? acc[2] / (acc[3] / 255) : 0;
      px[i + 3] = a;
    }
  }
  return encodePng(size, px);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
];
for (const [name, size, maskable] of icons) {
  writeFileSync(new URL(name, out), render(size, { maskable }));
  console.log(`public/icons/${name} (${size}×${size})`);
}

// Favicon untuk hasil pencarian Google: ukuran kelipatan 48px, persegi penuh (Google memotongnya
// sendiri jadi lingkaran). /favicon.ico di root juga diambil crawler yang tidak membaca <link rel="icon">.
const pub = new URL('../public/', import.meta.url);
for (const size of [48, 96]) {
  writeFileSync(new URL(`favicon-${size}.png`, out), render(size, { maskable: true, fill: 0.86 }));
  console.log(`public/icons/favicon-${size}.png (${size}×${size})`);
}
writeFileSync(new URL('favicon.ico', pub), encodeIco(render(48, { maskable: true, fill: 0.86 }), 48));
console.log('public/favicon.ico (48×48)');

// ICO berisi satu gambar PNG (didukung semua browser modern dan Google).
function encodeIco(png, size) {
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // tipe: ikon
  header.writeUInt16LE(1, 4); // jumlah gambar
  header[6] = size;
  header[7] = size;
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bit per pixel
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}
