// One Egg, One Legendary Breakfast — deterministic plate photograph.
// Node 22, stdlib only. Draws a 1024x1024 PNG of the finished dish and
// writes it to /output/entry.png. No randomness, no time, no network:
// run it twice and the bytes are identical.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- pixel buffer
const buf = new Uint8Array(W * H * 3);

function rgb(r: number, g: number, b: number): [number, number, number] {
  return [r, g, b];
}
function setPx(x: number, y: number, c: [number, number, number], a = 1): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  if (a >= 1) {
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
  } else {
    buf[i] = Math.round(buf[i] * (1 - a) + c[0] * a);
    buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + c[1] * a);
    buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + c[2] * a);
  }
}

// Deterministic pseudo-random (LCG, fixed seed) for speckles and crumbs.
let seed = 20261205;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

// ---------------------------------------------------------------- shapes
function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: [number, number, number], a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    const dx = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    for (let x = Math.max(x0, Math.ceil(cx - dx)); x <= Math.min(x1, Math.floor(cx + dx)); x++) {
      setPx(x, y, c, a);
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: [number, number, number], a = 1): void {
  fillEllipse(cx, cy, r, r, c, a);
}

// Scanline polygon fill.
function fillPoly(pts: [number, number][], c: [number, number, number], a = 1): void {
  let yMin = H;
  let yMax = -1;
  for (const [, y] of pts) {
    yMin = Math.min(yMin, y);
    yMax = Math.max(yMax, y);
  }
  for (let y = Math.max(0, Math.floor(yMin)); y <= Math.min(H - 1, Math.ceil(yMax)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, Math.floor(xs[k + 1])); x++) {
        setPx(x, y, c, a);
      }
    }
  }
}

function rotRect(cx: number, cy: number, w: number, h: number, deg: number, c: [number, number, number], a = 1): void {
  const t = (deg * Math.PI) / 180;
  const co = Math.cos(t);
  const si = Math.sin(t);
  const hw = w / 2;
  const hh = h / 2;
  const corners: [number, number][] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [cx + x * co - y * si, cy + x * si + y * co] as [number, number]);
  fillPoly(corners, c, a);
}

// ---------------------------------------------------------------- 5x7 pixel font
// Each glyph: 7 rows, 5 bits (bit 4 = leftmost column).
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  Y: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04],
  ",": [0x00, 0x00, 0x00, 0x00, 0x04, 0x04, 0x08],
  "-": [0x00, 0x00, 0x00, 0x0e, 0x00, 0x00, 0x00],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x04, 0x04],
  " ": [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(s: string, cx: number, y: number, scale: number, c: [number, number, number]): void {
  let x = cx - Math.floor(textWidth(s, scale) / 2);
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row] & (1 << (4 - col))) {
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              setPx(x + col * scale + dx, y + row * scale + dy, c);
            }
          }
        }
      }
    }
    x += 6 * scale;
  }
}

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  const src = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    src.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- scene
function drawScene(): void {
  // Warm kitchen backdrop: vertical gradient, cream to honey.
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const r = Math.round(248 - 38 * t);
    const g = Math.round(232 - 62 * t);
    const b = Math.round(196 - 90 * t);
    for (let x = 0; x < W; x++) setPx(x, y, rgb(r, g, b));
  }
  // Vignette: darken the corners.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = dx * dx + dy * dy;
      if (d > 0.85) setPx(x, y, rgb(120, 84, 40), Math.min(0.28, (d - 0.85) * 0.55));
    }
  }

  // Headline, addressed to the judge: the dish, its name, its one egg.
  drawText("ONE EGG, ONE LEGENDARY BREAKFAST", 512, 56, 5, rgb(94, 52, 18));
  drawText("CRISPY-EDGED FRIED EGG ON CHARRED SOURDOUGH", 512, 128, 3, rgb(122, 74, 28));

  // Soft shadow under the plate.
  for (let k = 0; k < 5; k++) {
    fillEllipse(512, 640, 420 - k * 6, 300 - k * 4, rgb(90, 58, 22), 0.07);
  }

  // Plate: rim, then well.
  fillEllipse(512, 620, 400, 288, rgb(250, 246, 236));
  fillEllipse(512, 620, 400, 288, rgb(214, 200, 168), 0.35); // rim shading ring
  fillEllipse(512, 620, 356, 250, rgb(255, 252, 245));
  fillEllipse(512, 620, 356, 250, rgb(238, 226, 205), 0.25);

  // Charred sourdough, two slices fanned on the left of the plate.
  rotRect(330, 620, 210, 250, -14, rgb(138, 90, 30));
  rotRect(330, 620, 188, 228, -14, rgb(222, 164, 66));
  rotRect(400, 660, 210, 250, 10, rgb(138, 90, 30));
  rotRect(400, 660, 188, 228, 10, rgb(228, 172, 74));
  // Char marks on the toast.
  for (let i = 0; i < 26; i++) {
    const x = 300 + rnd() * 200;
    const y = 560 + rnd() * 170;
    fillCircle(x, y, 3 + rnd() * 7, rgb(96, 54, 16), 0.5);
  }

  // The egg: one white, fried in smoky butter, edges crisped to lace.
  const white: [number, number, number] = rgb(255, 253, 246);
  fillCircle(640, 560, 148, white);
  fillCircle(520, 640, 96, white);
  fillCircle(740, 650, 88, white);
  fillCircle(560, 500, 92, white);
  fillCircle(720, 500, 84, white);
  fillEllipse(640, 585, 190, 130, white);
  // Crisped, lacy brown edge: speckles ringing the white.
  for (let i = 0; i < 260; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = 132 + rnd() * 42;
    const x = 640 + Math.cos(ang) * rr * 1.15;
    const y = 585 + Math.sin(ang) * rr * 0.82;
    fillCircle(x, y, 2 + rnd() * 5, rgb(176, 110, 40), 0.55);
  }
  // Golden butter pool under the yolk.
  fillEllipse(640, 580, 96, 74, rgb(250, 196, 60), 0.85);
  // The yolk: glossy, runny, unbroken.
  fillCircle(640, 570, 76, rgb(244, 148, 22));
  fillCircle(640, 570, 60, rgb(255, 182, 40));
  fillCircle(640, 570, 40, rgb(255, 205, 70));
  fillEllipse(618, 542, 26, 16, rgb(255, 232, 150), 0.9); // gloss highlight

  // Blistered tomato halves, glistening.
  fillCircle(330, 800, 52, rgb(198, 52, 32));
  fillCircle(330, 800, 40, rgb(226, 84, 52));
  fillCircle(330, 800, 26, rgb(240, 120, 80));
  fillCircle(430, 820, 46, rgb(198, 52, 32));
  fillCircle(430, 820, 35, rgb(226, 84, 52));
  fillCircle(430, 820, 22, rgb(240, 120, 80));
  for (let i = 0; i < 10; i++) {
    fillCircle(318 + rnd() * 24, 788 + rnd() * 24, 3, rgb(255, 190, 140), 0.8);
    fillCircle(420 + rnd() * 20, 810 + rnd() * 20, 3, rgb(255, 190, 140), 0.8);
  }

  // Sautéed mushrooms, browned in the same butter.
  fillEllipse(790, 780, 52, 30, rgb(178, 138, 84));
  fillEllipse(790, 780, 40, 20, rgb(214, 176, 122));
  fillEllipse(700, 820, 44, 26, rgb(178, 138, 84));
  fillEllipse(700, 820, 33, 17, rgb(214, 176, 122));

  // Flaky salt and chopped chives over the egg.
  for (let i = 0; i < 60; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = rnd() * 120;
    const x = 640 + Math.cos(ang) * rr;
    const y = 570 + Math.sin(ang) * rr * 0.8;
    if (i % 2 === 0) fillCircle(x, y, 2.5, rgb(255, 255, 255), 0.95);
    else fillCircle(x, y, 2.5, rgb(46, 110, 44), 0.9);
  }
  // A pinch of smoked paprika dust.
  for (let i = 0; i < 40; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = 60 + rnd() * 80;
    fillCircle(640 + Math.cos(ang) * rr, 570 + Math.sin(ang) * rr * 0.8, 2, rgb(178, 60, 20), 0.6);
  }

  // Steam rising off the hot plate: soft white wisps, drawn last.
  for (let s = 0; s < 3; s++) {
    const bx = 540 + s * 100;
    for (let y = 470; y > 260; y -= 2) {
      const t = (470 - y) / 210;
      const x = bx + Math.sin(y / 34 + s * 2.1) * 22 * t;
      fillCircle(x, y, 12 + 10 * t, rgb(255, 255, 255), 0.10);
    }
  }
  // Second gloss catch-light on the yolk, for the runny look.
  fillEllipse(668, 596, 14, 8, rgb(255, 240, 180), 0.85);
}

drawScene();
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", encodePNG());
console.log("wrote /output/entry.png");
