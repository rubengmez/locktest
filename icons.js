#!/usr/bin/env node
/**
 * icons.js — Genera icon-192.png e icon-512.png para el kit LockTest.
 *
 * PNG VÁLIDO construido desde cero (sin dependencias): firma + IHDR +
 * IDAT (zlib de Node) + IEND, con CRC32 implementado a mano (~10 líneas).
 * Diseño pixel a pixel: fondo #101010, círculo naranja #FF7A1A con barras
 * de waveform #101010 dentro.
 *
 * Uso: node icons.js   (deja los .png junto a este script)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ---------- CRC32 (IEEE, poly 0xEDB88320) implementado a mano ---------- */

const CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* ---------- chunk PNG: len(4BE) + type(4) + data + CRC32(type+data)(4BE) ---------- */

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

/* ---------- diseño pixel a pixel ---------- */

function makeRGB(size) {
  const BG = [0x10, 0x10, 0x10];      // #101010
  const ORANGE = [0xFF, 0x7A, 0x1A];   // #FF7A1A
  const cx = size / 2, cy = size / 2, R = size * 0.40;
  const heights = [0.45, 0.75, 1.00, 0.60, 0.90, 0.50, 0.70]; // barras tipo waveform
  const bars = heights.length;
  const barW = Math.max(2, Math.round(size / 26));
  const gap = barW;
  const totalW = bars * barW + (bars - 1) * gap;
  const x0 = cx - totalW / 2;

  const px = Buffer.alloc(size * size * 3); // RGB, color type 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      let c = BG;
      if (d <= R) { // círculo naranja
        c = ORANGE;
        for (let i = 0; i < bars; i++) { // barras oscuras encima
          const bx0 = x0 + i * (barW + gap);
          if (x >= bx0 && x < bx0 + barW && Math.abs(dy) <= heights[i] * R) {
            c = BG;
            break;
          }
        }
      }
      const idx = (y * size + x) * 3;
      px[idx] = c[0]; px[idx + 1] = c[1]; px[idx + 2] = c[2];
    }
  }
  return px;
}

/* ---------- ensamblado del PNG ---------- */

function makePNG(size) {
  const rgb = makeRGB(size);
  const stride = size * 3;
  const raw = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // byte de filtro 0 (None) por scanline
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);   // ancho
  ihdr.writeUInt32BE(size, 4);   // alto
  ihdr[8] = 8;                   // bit depth: 8
  ihdr[9] = 2;                   // color type: 2 (truecolor RGB)
  ihdr[10] = 0;                  // compresión: deflate
  ihdr[11] = 0;                  // filtro: none
  ihdr[12] = 0;                  // interlace: no

  const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

for (const size of [192, 512]) {
  const file = 'icon-' + size + '.png';
  const png = makePNG(size);
  fs.writeFileSync(path.join(__dirname, file), png);
  console.log(file + ': ' + png.length + ' bytes, ' + size + 'x' + size);
}
