import {
  TAU,
  clamp,
  dist,
  dist2,
  mulberry32,
  hash2,
  valueNoise,
  fbm,
  makeCanvas,
  roundRect,
  rgba,
  easeOutQuad,
  angleDiff,
} from './utils.js';
import { STORY } from './story.js';

export const BIOMES = [
  {
    id: 0,
    key: 'meadow',
    name: 'Pradera de Valdeluz',
    sub: 'El Jardín que Recuerda',
    cx: 0.32,
    cy: 0.68,
    base: [[84, 138, 66], [98, 154, 72], [72, 120, 58]],
    blob: [[150, 182, 90], [58, 108, 58], [112, 168, 78], [40, 88, 60]],
    tuft: [[112, 166, 78], [138, 186, 92], [84, 140, 64], [166, 198, 104]],
    accent: [232, 224, 150],
  },
  {
    id: 1,
    key: 'purple',
    name: 'Brezal Violeta',
    sub: 'El Campanario Dormido',
    cx: 0.2,
    cy: 0.26,
    base: [[70, 62, 108], [86, 72, 126], [56, 58, 92]],
    blob: [[136, 100, 176], [170, 124, 194], [52, 88, 88], [72, 64, 120]],
    tuft: [[120, 92, 164], [152, 112, 184], [82, 138, 120], [92, 74, 140]],
    accent: [214, 176, 238],
  },
  {
    id: 2,
    key: 'golden',
    name: 'Pastizal Dorado',
    sub: 'El Trigo que Mira al Sol',
    cx: 0.71,
    cy: 0.23,
    base: [[166, 130, 62], [184, 144, 72], [140, 110, 56]],
    blob: [[228, 192, 104], [242, 214, 128], [122, 104, 56], [100, 120, 68]],
    tuft: [[206, 168, 84], [236, 200, 112], [174, 140, 70], [246, 222, 146]],
    accent: [255, 236, 170],
  },
  {
    id: 3,
    key: 'dark',
    name: 'Bosque Nocturno',
    sub: 'La Noche que Cuida',
    cx: 0.74,
    cy: 0.72,
    base: [[24, 44, 50], [30, 54, 56], [18, 32, 42]],
    blob: [[44, 78, 74], [26, 58, 52], [60, 96, 86], [16, 28, 40]],
    tuft: [[44, 82, 74], [62, 104, 94], [32, 64, 66], [80, 140, 120]],
    accent: [126, 226, 206],
  },
];

const mk = (w, h, fn) => {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  fn(ctx, w, h);
  return c;
};

function blob(ctx, x, y, r, col, a = 1) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.55, rgba(col, a * 0.7));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Stamps para el terreno (pinceladas, matas, flores)
// ---------------------------------------------------------------------------
const stampCache = new Map();
function brushStamp(col) {
  const key = col.join(',');
  if (stampCache.has(key)) return stampCache.get(key);
  const c = mk(96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, rgba(col, 1));
    g.addColorStop(0.55, rgba(col, 0.55));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
  });
  stampCache.set(key, c);
  return c;
}

function tuftStamp(colors, seed) {
  const rnd = mulberry32(seed);
  return mk(38, 34, (ctx) => {
    ctx.lineCap = 'round';
    const n = 4 + Math.floor(rnd() * 3);
    const baseX = 19;
    const baseY = 32;
    for (let i = 0; i < n; i++) {
      const off = i - (n - 1) / 2;
      const ang = -Math.PI / 2 + off * 0.24 + (rnd() - 0.5) * 0.22;
      const len = 12 + rnd() * 15;
      const col = colors[(i + seed) % colors.length];
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 2.1 + rnd() * 0.8;
      ctx.beginPath();
      ctx.moveTo(baseX + off * 2, baseY);
      ctx.quadraticCurveTo(
        baseX + Math.cos(ang) * len * 0.55,
        baseY + Math.sin(ang) * len * 0.55,
        baseX + Math.cos(ang) * len,
        baseY + Math.sin(ang) * len
      );
      ctx.stroke();
    }
  });
}

function flowerStamp(kind, seed) {
  const rnd = mulberry32(seed);
  return mk(34, 42, (ctx) => {
    const bx = 17;
    const by = 40;
    ctx.lineCap = 'round';
    if (kind === 'daisy') {
      ctx.strokeStyle = 'rgba(72,120,62,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 12, bx, by - 22);
      ctx.stroke();
      const cy = by - 25;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ctx.fillStyle = 'rgba(252,250,238,0.95)';
        ctx.beginPath();
        ctx.ellipse(bx + Math.cos(a) * 6.5, cy + Math.sin(a) * 6.5, 4.4, 2.5, a, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(246,204,92,1)';
      ctx.beginPath();
      ctx.arc(bx, cy, 3, 0, TAU);
      ctx.fill();
    } else if (kind === 'poppy') {
      ctx.strokeStyle = 'rgba(70,118,58,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 2, by - 14, bx, by - 20);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.5;
        blob(ctx, bx + Math.cos(a) * 4.5, by - 23 + Math.sin(a) * 4.5, 7, [224, 82, 62], 0.9);
      }
      ctx.fillStyle = 'rgba(60,36,40,0.9)';
      ctx.beginPath();
      ctx.arc(bx, by - 23, 2.4, 0, TAU);
      ctx.fill();
    } else if (kind === 'bluebell') {
      ctx.strokeStyle = 'rgba(76,124,74,0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 4, by - 14, bx - 1, by - 24);
      ctx.stroke();
      const dots = [[-4, -12, 3], [2, -17, 3.4], [-1, -24, 3.2]];
      dots.forEach(([dx, dy, r]) => blob(ctx, bx + dx, by + dy, r * 2.4, [126, 168, 230], 0.75));
    } else if (kind === 'lavender') {
      ctx.strokeStyle = 'rgba(88,70,114,0.95)';
      ctx.lineWidth = 1.7;
      const count = 14 + Math.floor(rnd() * 6);
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const y = by - 6 - t * 28;
        const x = bx + Math.sin(t * 3 + seed) * 2.5 + (rnd() - 0.5) * 2;
        const col = i % 3 === 0 ? [206, 174, 236] : i % 3 === 1 ? [150, 112, 192] : [124, 96, 172];
        ctx.fillStyle = rgba(col, 0.95);
        ctx.beginPath();
        ctx.ellipse(x + (rnd() - 0.5) * 2, y, 3.8, 2.6, rnd() * 1.2, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 'wheat') {
      ctx.strokeStyle = 'rgba(204,170,96,0.95)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 18, bx + 1, by - 34);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const y = by - 8 - i * 3.8;
        const s = i % 2 ? 1 : -1;
        blob(ctx, bx + 2 + s * 4, y, 4.6, [244, 212, 126], 0.92);
      }
      blob(ctx, bx + 1, by - 37, 5, [252, 226, 150], 0.9);
    } else if (kind === 'glowshroom') {
      blob(ctx, bx, by - 14, 20, [88, 190, 170], 0.3);
      ctx.strokeStyle = 'rgba(190,214,196,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 10, bx, by - 16);
      ctx.stroke();
      ctx.fillStyle = 'rgba(74,176,158,0.95)';
      ctx.beginPath();
      ctx.ellipse(bx, by - 18, 8, 5.5, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(206,255,238,0.9)';
      [[-3, -20], [2, -22], [5, -19]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(bx + dx, by + dy, 1.4, 0, TAU);
        ctx.fill();
      });
    } else if (kind === 'fern') {
      ctx.strokeStyle = 'rgba(84,148,116,0.9)';
      ctx.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + i * 5, by - 14, bx + i * 11, by - 24 + Math.abs(i) * 3);
        ctx.stroke();
      }
    } else if (kind === 'clover') {
      for (let i = 0; i < 3; i++) {
        blob(ctx, bx + (i - 1) * 5, by - 12, 5, i === 1 ? [226, 236, 190] : [152, 196, 130], 0.8);
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Sprites de props
// ---------------------------------------------------------------------------
const treePalettes = [
  { trunk: [[214, 196, 162], [128, 110, 88]], dark: [44, 96, 58], mid: [74, 136, 72], light: [132, 180, 92], accent: [214, 224, 132] },
  { trunk: [[168, 150, 188], [88, 76, 112]], dark: [58, 50, 112], mid: [92, 72, 148], light: [150, 112, 186], accent: [214, 176, 226] },
  { trunk: [[176, 136, 92], [100, 74, 52]], dark: [124, 84, 40], mid: [178, 122, 50], light: [228, 170, 74], accent: [252, 220, 132] },
  { trunk: [[72, 92, 96], [34, 48, 56]], dark: [18, 48, 54], mid: [28, 70, 68], light: [54, 108, 94], accent: [118, 196, 168] },
];

function treeSprite(pal, variant, seed) {
  const rnd = mulberry32(seed);
  return mk(210, 250, (ctx) => {
    const baseX = 104;
    const baseY = 244;
    const topX = baseX + (variant ? 6 : -4);
    const topY = 128;
    ctx.lineCap = 'round';
    // raíces
    ctx.strokeStyle = rgba(pal.trunk[1], 0.95);
    ctx.lineWidth = 9;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(baseX, baseY - 4);
      ctx.quadraticCurveTo(baseX + s * 14, baseY - 2, baseX + s * 26, baseY + 2);
      ctx.stroke();
    }
    // tronco
    for (const [w, col] of [[26, rgba(pal.trunk[1], 1)], [16, rgba(pal.trunk[0], 1)], [5, 'rgba(255,255,255,0.16)']]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(baseX - 12, 184, topX, topY);
      ctx.stroke();
    }
    // ramas
    ctx.strokeStyle = rgba(pal.trunk[1], 0.95);
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(topX, 156);
    ctx.quadraticCurveTo(topX - 26, 122, topX - 48, 106);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(topX, 150);
    ctx.quadraticCurveTo(topX + 24, 116, topX + 50, 100);
    ctx.stroke();
    // copa
    const cy = 78;
    const blobs = [{ x: topX, y: cy - 4, r: 44 }];
    const n = 9 + (variant ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.8;
      const rr = 20 + rnd() * 28;
      blobs.push({ x: topX + Math.cos(a) * rr * 1.3, y: cy + Math.sin(a) * rr * 0.82, r: 28 + rnd() * 22 });
    }
    blobs.forEach((b) => blob(ctx, b.x, b.y, b.r, pal.dark, 0.95));
    blobs.forEach((b) => blob(ctx, b.x - 5, b.y - 8, b.r * 0.78, pal.mid, 0.85));
    blobs.slice(0, 6).forEach((b) => blob(ctx, b.x - 11, b.y - 15, b.r * 0.5, pal.light, 0.7));
    for (let i = 0; i < 28; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * 50;
      const x = topX + Math.cos(a) * rr * 1.25;
      const y = cy + Math.sin(a) * rr * 0.8 - 4;
      ctx.fillStyle = rgba(rnd() < 0.5 ? pal.light : pal.accent, 0.5);
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + rnd() * 2, 0, TAU);
      ctx.fill();
    }
    if (pal.accent[0] < 170) {
      for (let i = 0; i < 5; i++) {
        const x = topX + (rnd() - 0.5) * 100;
        const y = cy + (rnd() - 0.5) * 60;
        blob(ctx, x, y, 9, pal.accent, 0.4);
      }
    }
  });
}

function rockSprite(variant, seed) {
  const rnd = mulberry32(seed + variant * 17);
  return mk(110, 90, (ctx) => {
    const cx = 55;
    const baseY = 84;
    ctx.fillStyle = 'rgba(8,14,12,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 4, 43, 11, 0, 0, TAU);
    ctx.fill();
    const wob = (i) => (rnd() - 0.5) * 8 + i * 0;
    ctx.beginPath();
    ctx.moveTo(12, baseY - 10);
    ctx.bezierCurveTo(4 + wob(1), 52, 22 + wob(2), 22, 50 + wob(3), 16);
    ctx.bezierCurveTo(78 + wob(4), 12, 100 + wob(5), 34, 98, 58);
    ctx.bezierCurveTo(97, 74, 82, baseY - 4, 62, baseY - 2);
    ctx.bezierCurveTo(42, baseY + 1, 22, baseY + 1, 12, baseY - 10);
    ctx.closePath();
    const g = ctx.createLinearGradient(18, 16, 90, 84);
    g.addColorStop(0, '#c2c0b4');
    g.addColorStop(0.45, '#8f938c');
    g.addColorStop(1, '#555c5c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    blob(ctx, 80, 68, 42, [28, 36, 40], 0.6);
    blob(ctx, 32, 28, 32, [236, 232, 210], 0.35);
    blob(ctx, 34, 30, 20, [96, 134, 74], 0.55);
    blob(ctx, 66, 22, 15, [76, 116, 66], 0.5);
    blob(ctx, 22, 64, 16, [70, 104, 62], 0.45);
    ctx.strokeStyle = 'rgba(40,44,44,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, 28);
    ctx.lineTo(46, 46);
    ctx.lineTo(56, 60);
    ctx.moveTo(74, 42);
    ctx.lineTo(66, 56);
    ctx.stroke();
    ctx.restore();
  });
}

function bushSprite(pal, variant, seed) {
  const rnd = mulberry32(seed + variant * 7);
  return mk(84, 62, (ctx) => {
    ctx.fillStyle = 'rgba(8,14,10,0.25)';
    ctx.beginPath();
    ctx.ellipse(42, 56, 30, 7, 0, 0, TAU);
    ctx.fill();
    const blobs = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd();
      blobs.push({ x: 42 + Math.cos(a) * (14 + rnd() * 9), y: 40 + Math.sin(a) * 8, r: 14 + rnd() * 8 });
    }
    blobs.push({ x: 42, y: 38, r: 18 });
    blobs.forEach((b) => blob(ctx, b.x, b.y, b.r, pal.dark, 0.95));
    blobs.forEach((b) => blob(ctx, b.x - 3, b.y - 4, b.r * 0.75, pal.mid, 0.85));
    blobs.slice(0, 4).forEach((b) => blob(ctx, b.x - 5, b.y - 7, b.r * 0.45, pal.light, 0.7));
    if (variant === 1) {
      for (let i = 0; i < 6; i++) {
        blob(ctx, 26 + rnd() * 32, 30 + rnd() * 16, 5, pal.accent, 0.75);
      }
    }
  });
}

function shroomSprite(glow, seed) {
  const rnd = mulberry32(seed);
  return mk(44, 46, (ctx) => {
    if (glow) blob(ctx, 22, 22, 28, [88, 190, 170], 0.3);
    ctx.strokeStyle = glow ? 'rgba(196,222,210,0.95)' : 'rgba(236,224,196,0.95)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(22, 42);
    ctx.quadraticCurveTo(25, 32, 22, 24);
    ctx.stroke();
    const capCol = glow ? [64, 164, 148] : [198, 58, 52];
    const g = ctx.createLinearGradient(8, 10, 34, 28);
    g.addColorStop(0, rgba(glow ? [130, 226, 204] : [238, 106, 84], 1));
    g.addColorStop(1, rgba(capCol, 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(22, 24, 15, 11, 0, Math.PI, TAU);
    ctx.quadraticCurveTo(22, 28, 7, 24);
    ctx.fill();
    ctx.fillStyle = rgba(glow ? [214, 255, 240] : [250, 236, 214], 0.92);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(14 + rnd() * 16, 15 + rnd() * 6, 1.5 + rnd() * 1.2, 0, TAU);
      ctx.fill();
    }
  });
}

function ruinSprite() {
  return mk(260, 244, (ctx) => {
    ctx.fillStyle = 'rgba(8,12,10,0.34)';
    ctx.beginPath();
    ctx.ellipse(130, 224, 112, 20, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26, 214);
    ctx.bezierCurveTo(8, 150, 60, 42, 130, 34);
    ctx.bezierCurveTo(200, 42, 252, 150, 234, 214);
    ctx.bezierCurveTo(200, 230, 60, 230, 26, 214);
    ctx.closePath();
    const g = ctx.createLinearGradient(40, 40, 220, 220);
    g.addColorStop(0, '#f6ebcd');
    g.addColorStop(0.45, '#e3d3a9');
    g.addColorStop(1, '#b09a72');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    blob(ctx, 218, 150, 110, [110, 90, 60], 0.45);
    blob(ctx, 110, 60, 92, [255, 246, 220], 0.32);
    const ribXs = [58, 92, 130, 168, 202];
    ribXs.forEach((bx, i) => {
      ctx.strokeStyle = 'rgba(118,96,64,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(130, 36);
      ctx.quadraticCurveTo((130 + bx) / 2 + (i - 2) * 7, 120, bx, 226);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,220,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(130, 36);
      ctx.quadraticCurveTo((130 + bx) / 2 + (i - 2) * 7 - 3, 120, bx - 3, 226);
      ctx.stroke();
    });
    for (const yy of [118, 154, 186]) {
      ctx.strokeStyle = 'rgba(118,96,64,0.36)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(22, yy);
      ctx.quadraticCurveTo(130, yy + 26, 238, yy);
      ctx.stroke();
    }
    blob(ctx, 60, 196, 36, [92, 124, 70], 0.55);
    blob(ctx, 200, 190, 32, [84, 118, 70], 0.5);
    blob(ctx, 126, 48, 28, [104, 136, 78], 0.35);
    blob(ctx, 40, 150, 24, [86, 118, 68], 0.35);
    ctx.restore();
    // entrada
    ctx.beginPath();
    ctx.moveTo(102, 220);
    ctx.lineTo(102, 168);
    ctx.quadraticCurveTo(102, 124, 130, 122);
    ctx.quadraticCurveTo(158, 124, 158, 168);
    ctx.lineTo(158, 220);
    ctx.closePath();
    const dg = ctx.createLinearGradient(0, 122, 0, 220);
    dg.addColorStop(0, '#0c0a12');
    dg.addColorStop(1, '#2a2230');
    ctx.fillStyle = dg;
    ctx.fill();
    blob(ctx, 130, 202, 26, [255, 196, 110], 0.32);
    ctx.strokeStyle = 'rgba(255,240,206,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(100, 216);
    ctx.lineTo(100, 168);
    ctx.quadraticCurveTo(100, 122, 130, 120);
    ctx.quadraticCurveTo(160, 122, 160, 168);
    ctx.lineTo(160, 216);
    ctx.stroke();
    // cuerda con banderines
    ctx.strokeStyle = 'rgba(120,88,56,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, 170);
    ctx.quadraticCurveTo(130, 196, 232, 168);
    ctx.stroke();
    const flags = [
      [56, 179, [192, 62, 54]],
      [90, 188, [228, 192, 92]],
      [166, 188, [192, 62, 54]],
      [202, 179, [94, 132, 122]],
    ];
    flags.forEach(([fx, fy, col]) => {
      ctx.fillStyle = rgba(col, 1);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 12, fy + 4);
      ctx.lineTo(fx + 4, fy + 22);
      ctx.closePath();
      ctx.fill();
    });
    // remate superior
    ctx.beginPath();
    ctx.arc(130, 32, 10, 0, TAU);
    ctx.fillStyle = '#eadcb4';
    ctx.fill();
    ctx.strokeStyle = 'rgba(118,96,64,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // piedras base
    for (const [sx, sy, rx, ry] of [[36, 224, 22, 9], [220, 222, 20, 8], [90, 230, 16, 7], [176, 230, 15, 7]]) {
      ctx.fillStyle = '#cfc09a';
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,74,50,0.35)';
      ctx.fillRect(sx - rx * 0.6, sy + ry * 0.3, rx * 1.2, 3);
    }
  });
}

function altarSprite(lit) {
  return mk(100, 126, (ctx) => {
    const cx = 50;
    ctx.fillStyle = 'rgba(6,10,10,0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, 118, 34, 8, 0, 0, TAU);
    ctx.fill();
    if (lit) {
      blob(ctx, cx, 34, 46, [110, 230, 200], 0.45);
      blob(ctx, cx, 34, 24, [255, 240, 180], 0.75);
    }
    // pedestal
    const g = ctx.createLinearGradient(22, 60, 78, 120);
    g.addColorStop(0, '#b9b6a6');
    g.addColorStop(0.5, '#8b8d84');
    g.addColorStop(1, '#585e5c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(22, 116);
    ctx.lineTo(36, 68);
    ctx.lineTo(64, 68);
    ctx.lineTo(78, 116);
    ctx.closePath();
    ctx.fill();
    // columna
    ctx.fillStyle = '#7c8179';
    ctx.fillRect(42, 62, 16, 14);
    // cuenco
    ctx.beginPath();
    ctx.ellipse(cx, 60, 30, 10, 0, 0, TAU);
    ctx.fillStyle = '#9b9d92';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, 56, 27, 8, 0, 0, TAU);
    ctx.fillStyle = lit ? '#2a5c58' : '#2e3234';
    ctx.fill();
    if (lit) {
      ctx.beginPath();
      ctx.ellipse(cx, 56, 18, 5, 0, 0, TAU);
      ctx.fillStyle = 'rgba(150,246,214,0.9)';
      ctx.fill();
    }
    // runas
    ctx.strokeStyle = lit ? 'rgba(140,246,214,0.9)' : 'rgba(210,210,190,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, 84);
    ctx.lineTo(54, 84);
    ctx.lineTo(54, 96);
    ctx.lineTo(46, 96);
    ctx.lineTo(46, 90);
    ctx.lineTo(54, 90);
    ctx.moveTo(50, 100);
    ctx.lineTo(50, 108);
    ctx.stroke();
    blob(ctx, 30, 100, 14, [76, 112, 74], 0.55);
    blob(ctx, 70, 112, 12, [70, 104, 68], 0.45);
  });
}

function lanternSprite(lit) {
  return mk(76, 128, (ctx) => {
    const cx = 38;
    ctx.fillStyle = 'rgba(6,10,10,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, 122, 22, 6, 0, 0, TAU);
    ctx.fill();
    if (lit) {
      blob(ctx, cx + 22, 58, 52, [255, 208, 120], 0.55);
      blob(ctx, cx + 22, 60, 24, [255, 240, 190], 0.55);
    }
    const g = ctx.createLinearGradient(30, 40, 46, 120);
    g.addColorStop(0, '#8b6f4e');
    g.addColorStop(0.5, '#6d563d');
    g.addColorStop(1, '#4a3a2c');
    ctx.strokeStyle = g;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 2, 120);
    ctx.quadraticCurveTo(cx + 4, 76, cx + 10, 50);
    ctx.quadraticCurveTo(cx + 12, 36, cx + 22, 30);
    ctx.stroke();
    // brazo del farol
    ctx.strokeStyle = '#3a2e26';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + 22, 30);
    ctx.lineTo(cx + 22, 40);
    ctx.stroke();
    // tejadillo
    ctx.fillStyle = '#3c3530';
    ctx.beginPath();
    ctx.moveTo(cx + 11, 40);
    ctx.lineTo(cx + 33, 40);
    ctx.lineTo(cx + 28, 47);
    ctx.lineTo(cx + 16, 47);
    ctx.closePath();
    ctx.fill();
    // cristal
    ctx.fillStyle = lit ? '#ffd98a' : '#3b4448';
    ctx.beginPath();
    ctx.moveTo(cx + 15, 47);
    ctx.lineTo(cx + 29, 47);
    ctx.lineTo(cx + 27, 78);
    ctx.lineTo(cx + 17, 78);
    ctx.closePath();
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,247,214,0.95)';
      ctx.beginPath();
      ctx.ellipse(cx + 22, 62, 4.6, 10, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,150,0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx + 22, 62, 13, 0, TAU);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(180,205,215,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + 19, 58, 2.5, 7, -0.2, 0, TAU);
      ctx.fill();
    }
    // base
    ctx.fillStyle = '#4a3f35';
    ctx.beginPath();
    ctx.moveTo(cx + 14, 78);
    ctx.lineTo(cx + 30, 78);
    ctx.lineTo(cx + 26, 86);
    ctx.lineTo(cx + 18, 86);
    ctx.closePath();
    ctx.fill();
    // runa del poste
    ctx.strokeStyle = lit ? 'rgba(255,220,150,0.9)' : 'rgba(150,170,170,0.4)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + 1, 96);
    ctx.lineTo(cx + 7, 96);
    ctx.lineTo(cx + 4, 104);
    ctx.closePath();
    ctx.stroke();
    blob(ctx, cx - 2, 118, 12, [72, 106, 70], 0.5);
  });
}

function monolithSprite() {
  return mk(78, 112, (ctx) => {
    ctx.fillStyle = 'rgba(6,10,10,0.3)';
    ctx.beginPath();
    ctx.ellipse(39, 105, 26, 7, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, 104);
    ctx.lineTo(18, 38);
    ctx.quadraticCurveTo(20, 12, 39, 10);
    ctx.quadraticCurveTo(58, 12, 60, 38);
    ctx.lineTo(62, 104);
    ctx.closePath();
    const g = ctx.createLinearGradient(16, 16, 64, 104);
    g.addColorStop(0, '#a4aca8');
    g.addColorStop(0.5, '#6e7c7c');
    g.addColorStop(1, '#3c4a4c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    blob(ctx, 60, 84, 30, [14, 24, 30], 0.55);
    blob(ctx, 30, 26, 24, [240, 240, 220], 0.25);
    blob(ctx, 28, 92, 20, [76, 116, 72], 0.6);
    blob(ctx, 54, 100, 16, [66, 102, 64], 0.5);
    ctx.strokeStyle = 'rgba(126,236,212,0.8)';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(126,236,212,0.9)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(32, 38);
    ctx.lineTo(46, 38);
    ctx.moveTo(39, 32);
    ctx.lineTo(39, 54);
    ctx.moveTo(32, 44);
    ctx.lineTo(46, 50);
    ctx.moveTo(33, 62);
    ctx.quadraticCurveTo(39, 54, 45, 62);
    ctx.moveTo(34, 72);
    ctx.lineTo(44, 72);
    ctx.stroke();
    ctx.restore();
  });
}

function standingStoneSprite(kind, seed) {
  const rnd = mulberry32(seed);
  return mk(88, 136, (ctx) => {
    ctx.fillStyle = 'rgba(6,10,10,0.32)';
    ctx.beginPath();
    ctx.ellipse(44, 127, 32, 8, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, 126);
    ctx.bezierCurveTo(12, 86, 20, 32, 40, 14);
    ctx.bezierCurveTo(60, 22, 74, 74, 68, 126);
    ctx.closePath();
    const g = ctx.createLinearGradient(14, 14, 74, 126);
    if (kind === 'gateStone') {
      g.addColorStop(0, '#8f9a96');
      g.addColorStop(0.5, '#5a6668');
      g.addColorStop(1, '#2a3438');
    } else {
      g.addColorStop(0, '#7b8a88');
      g.addColorStop(0.5, '#4c5c60');
      g.addColorStop(1, '#222e34');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    blob(ctx, 70, 96, 34, [10, 20, 24], 0.55);
    blob(ctx, 30, 30, 22, [230, 236, 216], 0.22);
    blob(ctx, 28, 112, 26, [70, 110, 72], 0.6);
    blob(ctx, 62, 120, 20, [56, 96, 66], 0.55);
    blob(ctx, 44, 24, 16, [84, 124, 80], 0.4);
    if (kind === 'arenaStone') {
      // ojo tallado
      ctx.strokeStyle = 'rgba(190,84,74,0.65)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(30, 58);
      ctx.quadraticCurveTo(44, 46, 58, 58);
      ctx.quadraticCurveTo(44, 70, 30, 58);
      ctx.stroke();
      blob(ctx, 44, 58, 6, [220, 80, 70], 0.75);
    } else {
      ctx.strokeStyle = 'rgba(190,230,200,0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = 46 + i * 16 + rnd() * 4;
        ctx.beginPath();
        ctx.moveTo(34, y);
        ctx.quadraticCurveTo(44, y - 8, 54, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

export class World {
  constructor(seed = 20261215) {
    this.seed = seed;
    // La tela de Valdeluz crece un 37,5% en cada eje (casi el doble de superficie)
    this.scale = 1.375;
    this.width = 3960;
    this.height = 2816;
    this.cols = this.width / 32;
    this.rows = this.height / 32;
    const K = this.scale;
    const q = (x, y, extra = {}) => ({ x: Math.round(x * K), y: Math.round(y * K), ...extra });

    this.shrine = q(778, 1147, { r: 36 });
    this.spawn = q(778, 1232);
    this.arena = q(2336, 1756, { r: 276 });
    this.gate = q(2196, 1580, { r: 36 });
    this.pond = q(1010, 1425, { r: 82 });

    this.altars = [
      { id: 1, name: 'Altar de la Pradera', ...q(1010, 1290), region: 0, lit: false },
      { id: 2, name: 'Altar del Brezal', ...q(610, 650), region: 1, lit: false },
      { id: 3, name: 'Altar del Pastizal', ...q(1940, 610), region: 2, lit: false },
    ];
    this.tablets = [
      { id: 1, ...q(925, 1196), region: 0, read: false },
      { id: 2, ...q(660, 472), region: 1, read: false },
      { id: 3, ...q(2115, 588), region: 2, read: false },
      { id: 4, ...q(1960, 1502), region: 3, read: false },
    ];
    // Dos Faroles de Aurora por región: objetivos nuevos que devuelven luz y color
    this.lanterns = [
      { id: 1, ...q(865, 1300), region: 0, lit: false },
      { id: 2, ...q(1210, 1050), region: 0, lit: false },
      { id: 3, ...q(470, 720), region: 1, lit: false },
      { id: 4, ...q(850, 560), region: 1, lit: false },
      { id: 5, ...q(1740, 760), region: 2, lit: false },
      { id: 6, ...q(2200, 470), region: 2, lit: false },
      { id: 7, ...q(1800, 1360), region: 3, lit: false },
      { id: 8, ...q(2070, 1520), region: 3, lit: false },
    ];

    this.barrierLocked = true;
    this.arenaActive = false;

    this.props = [];
    this.colliders = [];
    this.shards = [];
    this.spawns = [];

    this.paths = this._buildPaths();
    this._buildPathGrid();
    this.sprites = this._buildSprites();
    this._addFixedProps();
    this._scatterProps();
    this._generateShards();
    this._generateSpawns();
    this._renderTerrain();
    this._renderMinimap();
  }

  // ---------------- Biomas ----------------
  weightsAt(x, y) {
    const wx = (fbm(x * 0.0016, y * 0.0016, this.seed + 11, 2) - 0.5) * 360;
    const wy = (fbm(x * 0.0016 + 37, y * 0.0016 - 11, this.seed + 23, 2) - 0.5) * 360;
    const px = x + wx;
    const py = y + wy;
    const w = [0, 0, 0, 0];
    let sum = 0;
    const sg = 520 * this.scale;
    const sigma2 = 2 * sg * sg;
    for (let i = 0; i < 4; i++) {
      const b = BIOMES[i];
      const dx = px - b.cx * this.width;
      const dy = py - b.cy * this.height;
      const v = Math.exp(-(dx * dx + dy * dy) / sigma2);
      w[i] = v;
      sum += v;
    }
    for (let i = 0; i < 4; i++) w[i] /= sum || 1;
    return w;
  }

  regionIndexAt(x, y) {
    const w = this.weightsAt(x, y);
    let bi = 0;
    for (let i = 1; i < 4; i++) if (w[i] > w[bi]) bi = i;
    return bi;
  }

  regionAt(x, y) {
    return BIOMES[this.regionIndexAt(x, y)];
  }

  // ---------------- Caminos ----------------
  _smoothPath(pts, perSeg = 16) {
    const out = [];
    const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = P(i - 1);
      const p1 = P(i);
      const p2 = P(i + 1);
      const p3 = P(i + 2);
      for (let j = 0; j < perSeg; j++) {
        const t = j / perSeg;
        const t2 = t * t;
        const t3 = t2 * t;
        const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.push({ x, y });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
  }

  _buildPaths() {
    const K = this.scale;
    const q = (x, y) => ({ x: x * K, y: y * K });
    const S = q(778, 1211);
    const C = q(1350, 1040);
    const P = q(560, 540);
    const G = q(2020, 500);
    const D = q(2070, 1430);
    const A = { x: this.arena.x, y: this.arena.y };
    const legsRaw = [
      [S, q(1060, 1124), C],
      [C, q(1180, 800), q(880, 662), q(590, 584), P],
      [C, q(1640, 770), q(1850, 560), G],
      [C, q(1700, 1130), q(1930, 1320), D],
      [D, q(2140, 1520), { x: this.gate.x - 44 * K, y: this.gate.y - 26 * K }, this.gate, { x: A.x - 80 * K, y: A.y - 80 * K }, A],
    ];
    const legs = legsRaw.map((pts) => this._smoothPath(pts, 16));
    return { legs, waypoints: legsRaw };
  }

  _buildPathGrid() {
    const cs = 16;
    this.pathCell = cs;
    this.pathCols = Math.ceil(this.width / cs);
    this.pathRows = Math.ceil(this.height / cs);
    this.pathGrid = new Uint8Array(this.pathCols * this.pathRows);
    for (const leg of this.paths.legs) {
      for (const p of leg) {
        const gx = Math.floor(p.x / cs);
        const gy = Math.floor(p.y / cs);
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const cx = gx + dx;
            const cy = gy + dy;
            if (cx < 0 || cy < 0 || cx >= this.pathCols || cy >= this.pathRows) continue;
            const px = (cx + 0.5) * cs;
            const py = (cy + 0.5) * cs;
            if (Math.hypot(px - p.x, py - p.y) <= 30) this.pathGrid[cy * this.pathCols + cx] = 1;
          }
        }
      }
    }
  }

  _onPath(x, y) {
    const cs = this.pathCell;
    const gx = Math.floor(x / cs);
    const gy = Math.floor(y / cs);
    if (gx < 0 || gy < 0 || gx >= this.pathCols || gy >= this.pathRows) return false;
    return this.pathGrid[gy * this.pathCols + gx] === 1;
  }

  _nearPath(x, y, pad = 0) {
    const cs = this.pathCell;
    const r = Math.floor((pad + 22) / cs);
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= this.pathCols || gy >= this.pathRows) continue;
        if (this.pathGrid[gy * this.pathCols + gx]) {
          const px = (gx + 0.5) * cs;
          const py = (gy + 0.5) * cs;
          if (Math.hypot(x - px, y - py) <= pad + 24) return true;
        }
      }
    }
    return false;
  }

  // ---------------- Sprites ----------------
  _buildSprites() {
    const S = {};
    for (let r = 0; r < 4; r++) {
      for (let v = 0; v < 2; v++) {
        S[`tree_${r}_${v}`] = treeSprite(treePalettes[r], v, this.seed + r * 31 + v * 7);
        S[`bush_${r}_${v}`] = bushSprite(treePalettes[r], v, this.seed + r * 13 + v * 5);
      }
    }
    for (let v = 0; v < 3; v++) S[`rock_${v}`] = rockSprite(v, this.seed + 300);
    S.shroomRed0 = shroomSprite(false, this.seed + 1);
    S.shroomRed1 = shroomSprite(false, this.seed + 2);
    S.shroomGlow0 = shroomSprite(true, this.seed + 3);
    S.shroomGlow1 = shroomSprite(true, this.seed + 4);
    S.ruin = ruinSprite();
    S.altarOff = altarSprite(false);
    S.altarOn = altarSprite(true);
    S.monolith = monolithSprite();
    S.gateStone = standingStoneSprite('gateStone', this.seed + 8);
    S.arenaStone = standingStoneSprite('arenaStone', this.seed + 9);
    S.lanternOff = lanternSprite(false);
    S.lanternOn = lanternSprite(true);
    return S;
  }

  // ---------------- Props ----------------
  _addFixedProps() {
    const add = (type, sprite, x, y, scale = 1, flip = false, item = null) => {
      this.props.push({ type, sprite, x, y, scale, flip, item, ph: hash2(Math.round(x), Math.round(y), 3) * TAU });
    };
    add('shrine', 'ruin', this.shrine.x, this.shrine.y + 46, 1);
    this.colliders.push({ x: this.shrine.x, y: this.shrine.y + 14, r: 38, type: 'shrine' });
    this.colliders.push({ x: this.pond.x, y: this.pond.y, r: 68, type: 'pond' });

    for (const a of this.altars) {
      add('altar', 'altarOff', a.x, a.y + 10, 1, false, a);
      this.colliders.push({ x: a.x, y: a.y, r: 20, type: 'altar' });
    }
    for (const t of this.tablets) {
      add('tablet', 'monolith', t.x, t.y + 8, 1, false, t);
      this.colliders.push({ x: t.x, y: t.y, r: 13, type: 'tablet' });
    }
    for (const l of this.lanterns) {
      add('lantern', 'lanternOff', l.x, l.y + 6, 1, false, l);
      this.colliders.push({ x: l.x, y: l.y, r: 11, type: 'lantern' });
    }

    // Piedras de la barrera
    const dx = this.arena.x - this.gate.x;
    const dy = this.arena.y - this.gate.y;
    const dl = Math.hypot(dx, dy);
    const px = -dy / dl;
    const py = dx / dl;
    for (const s of [-1, 1]) {
      const gx = this.gate.x + px * 56 * s;
      const gy = this.gate.y + py * 56 * s;
      add('stone', 'gateStone', gx, gy + 8, 1, s > 0);
      this.colliders.push({ x: gx, y: gy, r: 15, type: 'stone' });
    }

    // Círculo de piedras del claro del jefe
    const n = 10;
    const angToGate = Math.atan2(this.gate.y - this.arena.y, this.gate.x - this.arena.x);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU;
      if (Math.abs(angleDiff(ang, angToGate)) < 0.5) continue;
      const sx = this.arena.x + Math.cos(ang) * (this.arena.r + 28);
      const sy = this.arena.y + Math.sin(ang) * (this.arena.r + 28);
      add('stone', 'arenaStone', sx, sy + 8, 0.88 + hash2(i, 3, this.seed) * 0.26, i % 2 === 0);
      this.colliders.push({ x: sx, y: sy, r: 16, type: 'stone' });
    }
  }

  _onPondEllipse(x, y, pad = 0) {
    const P = this.pond;
    const rx = this.pond.r + 26 + pad;
    const ry = this.pond.r + 4 + pad;
    return ((x - P.x) / rx) ** 2 + ((y - P.y) / ry) ** 2 < 1;
  }

  _reserved(x, y, pad = 0) {
    const S = this.shrine;
    const A = this.arena;
    const G = this.gate;
    const P = this.pond;
    if (dist2(x, y, S.x, S.y + 14) < (150 + pad) ** 2) return true;
    if (dist2(x, y, S.x, S.y + 54) < (128 + pad) ** 2) return true;
    for (const a of this.altars) if (dist2(x, y, a.x, a.y) < (82 + pad) ** 2) return true;
    for (const t of this.tablets) if (dist2(x, y, t.x, t.y) < (58 + pad) ** 2) return true;
    for (const l of this.lanterns) if (dist2(x, y, l.x, l.y) < (46 + pad) ** 2) return true;
    if (dist2(x, y, P.x, P.y) < (122 + pad) ** 2) return true;
    if (dist2(x, y, A.x, A.y) < (A.r + 36 + pad) ** 2) return true;
    if (dist2(x, y, G.x, G.y) < (96 + pad) ** 2) return true;
    if (dist2(x, y, this.spawn.x, this.spawn.y) < (104 + pad) ** 2) return true;
    return false;
  }

  _hitsCollider(x, y, r, pad = 0) {
    for (const c of this.colliders) {
      if (dist2(x, y, c.x, c.y) < (r + c.r + pad) ** 2) return true;
    }
    return false;
  }

  _scatterProps() {
    const rng = mulberry32(this.seed + 202);
    const W = this.width;
    const H = this.height;
    const addProp = (type, sprite, x, y, scale, flip = false) => {
      this.props.push({ type, sprite, x, y, scale, flip, ph: rng() * TAU });
    };

    // Árboles
    let placed = 0;
    let tries = 0;
    while (placed < 340 && tries < 7500) {
      tries++;
      const x = 60 + rng() * (W - 120);
      const y = 90 + rng() * (H - 130);
      const reg = this.regionIndexAt(x, y);
      const border = Math.min(x, W - x, y, H - y);
      const chance = reg === 3 ? 0.92 : border < 190 ? 0.95 : 0.4;
      if (rng() > chance) continue;
      const scale = 0.72 + rng() * 0.56;
      const r = 13.5 * scale;
      if (this._reserved(x, y, 24)) continue;
      if (this._nearPath(x, y, 46)) continue;
      if (this._hitsCollider(x, y, r, 12)) continue;
      if (this._onPondEllipse(x, y, 46)) continue;
      const variant = rng() < 0.5 ? 0 : 1;
      addProp('tree', `tree_${reg}_${variant}`, x, y, scale, rng() < 0.5);
      this.colliders.push({ x, y: y - 6, r, type: 'tree' });
      placed++;
    }

    // Rocas
    placed = 0;
    tries = 0;
    while (placed < 185 && tries < 4200) {
      tries++;
      const x = 70 + rng() * (W - 140);
      const y = 90 + rng() * (H - 130);
      const scale = 0.65 + rng() * 0.62;
      const r = 17 * scale;
      if (this._reserved(x, y, 18)) continue;
      if (this._nearPath(x, y, 42)) continue;
      if (this._hitsCollider(x, y, r, 12)) continue;
      if (this._onPondEllipse(x, y, 30)) continue;
      addProp('rock', `rock_${Math.floor(rng() * 3)}`, x, y, scale, rng() < 0.5);
      this.colliders.push({ x, y: y - 6, r, type: 'rock' });
      placed++;
    }

    // Arbustos decorativos
    let bplaced = 0;
    tries = 0;
    while (bplaced < 320 && tries < 3000) {
      tries++;
      const x = 70 + rng() * (W - 140);
      const y = 100 + rng() * (H - 140);
      if (this._reserved(x, y, 8)) continue;
      if (this._nearPath(x, y, 28)) continue;
      if (this._onPath(x, y)) continue;
      if (this._onPondEllipse(x, y, 20)) continue;
      if (this._hitsCollider(x, y, 12, 4)) continue;
      const reg = this.regionIndexAt(x, y);
      addProp('bush', `bush_${reg}_${Math.floor(rng() * 2)}`, x, y, 0.78 + rng() * 0.55, rng() < 0.5);
      bplaced++;
    }

    // Hongos decorativos
    let splaced = 0;
    tries = 0;
    while (splaced < 225 && tries < 2400) {
      tries++;
      const x = 70 + rng() * (W - 140);
      const y = 100 + rng() * (H - 140);
      if (this._reserved(x, y, 6)) continue;
      if (this._nearPath(x, y, 24)) continue;
      if (this._onPath(x, y)) continue;
      if (this._onPondEllipse(x, y, 12)) continue;
      if (this._hitsCollider(x, y, 8, 2)) continue;
      const reg = this.regionIndexAt(x, y);
      if ((reg === 1 || reg === 2) && rng() < 0.65) continue;
      const glow = reg === 3;
      const v = Math.floor(rng() * 2);
      addProp('shroom', glow ? `shroomGlow${v}` : `shroomRed${v}`, x, y, 0.8 + rng() * 0.6, rng() < 0.5);
      splaced++;
    }
  }

  // ---------------- Esquirlas y enemigos ----------------
  _generateShards() {
    const rng = mulberry32(this.seed + 777);
    const W = this.width;
    const H = this.height;
    this.shards = [];
    let id = 0;
    for (let region = 0; region < 4; region++) {
      const b = BIOMES[region];
      const cx = b.cx * W;
      const cy = b.cy * H;
      let placed = 0;
      let tries = 0;
      while (placed < 4 && tries < 7000) {
        tries++;
        const strict = tries < 3500;
        const a = rng() * TAU;
        const rr = strict ? 105 + Math.sqrt(rng()) * 440 : 60 + rng() * 600;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (x < 90 || y < 90 || x > W - 90 || y > H - 90) continue;
        if (strict && this.regionIndexAt(x, y) !== region) continue;
        if (region === 3) {
          if (dist(x, y, this.arena.x, this.arena.y) < this.arena.r + 70) continue;
          if (dist(x, y, this.gate.x, this.gate.y) < 90) continue;
        }
        if (this.isBlocked(x, y, 24)) continue;
        if (this.shards.some((s) => dist(s.x, s.y, x, y) < 170)) continue;
        if (dist(x, y, this.shrine.x, this.shrine.y + 20) < 150) continue;
        if (this.altars.some((al) => dist(al.x, al.y, x, y) < 100)) continue;
        if (this.tablets.some((t) => dist(t.x, t.y, x, y) < 80)) continue;
        if (this.lanterns.some((l) => dist(l.x, l.y, x, y) < 70)) continue;
        this.shards.push({ id, x, y, region, phrase: STORY.shardPhrases[id] || '', collected: false });
        id++;
        placed++;
      }
    }
    // Relleno de seguridad por si faltara alguna
    let guard = 0;
    while (this.shards.length < 16 && guard < 6000) {
      guard++;
      const x = 90 + rng() * (W - 180);
      const y = 90 + rng() * (H - 180);
      if (this.isBlocked(x, y, 24)) continue;
      if (dist(x, y, this.arena.x, this.arena.y) < this.arena.r + 70) continue;
      if (this.shards.some((s) => dist(s.x, s.y, x, y) < 120)) continue;
      this.shards.push({ id: this.shards.length, x, y, region: this.regionIndexAt(x, y), phrase: STORY.shardPhrases[this.shards.length] || '', collected: false });
    }
  }

  _generateSpawns() {
    const rng = mulberry32(this.seed + 999);
    const W = this.width;
    const H = this.height;
    this.spawns = [];
    const tryPlace = (region, type, rMin, rMax, minSep) => {
      const b = BIOMES[region];
      const cx = b.cx * W;
      const cy = b.cy * H;
      let tries = 0;
      while (tries < 3000) {
        tries++;
        const a = rng() * TAU;
        const rr = (rMin + Math.sqrt(rng()) * (rMax - rMin)) * this.scale;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (x < 100 || y < 100 || x > W - 100 || y > H - 100) continue;
        if (this.regionIndexAt(x, y) !== region) continue;
        if (region === 3) {
          if (dist(x, y, this.arena.x, this.arena.y) < this.arena.r + 80) continue;
          if (dist(x, y, this.gate.x, this.gate.y) < 110) continue;
        }
        if (this.isBlocked(x, y, 18)) continue;
        if (dist(x, y, this.shrine.x, this.shrine.y) < 260) continue;
        if (dist(x, y, this.spawn.x, this.spawn.y) < 220) continue;
        if (this.spawns.some((s) => dist(s.x, s.y, x, y) < minSep)) continue;
        if (this.altars.some((al) => dist(al.x, al.y, x, y) < 90)) continue;
        if (this.tablets.some((t) => dist(t.x, t.y, x, y) < 80)) continue;
        if (this.lanterns.some((l) => dist(l.x, l.y, x, y) < 70)) continue;
        this.spawns.push({ x, y, type, region });
        return true;
      }
      return false;
    };
    for (let region = 0; region < 4; region++) {
      const nc = region === 3 ? 9 : 6;
      for (let i = 0; i < nc; i++) tryPlace(region, 'crawler', 110, 430, 84);
      for (let i = 0; i < 3; i++) tryPlace(region, 'spitter', 120, 410, 120);
    }
  }

  // ---------------- Colisiones ----------------
  isBlocked(x, y, r = 12) {
    if (x < 34 + r || y < 40 + r || x > this.width - 34 - r || y > this.height - 40 - r) return true;
    for (const c of this.colliders) {
      const rr = r + c.r;
      if (dist2(x, y, c.x, c.y) < rr * rr) return true;
    }
    if (this.barrierLocked || this.arenaActive) {
      const rr = r + this.gate.r;
      if (dist2(x, y, this.gate.x, this.gate.y) < rr * rr) return true;
    }
    return false;
  }

  moveCircle(x, y, dx, dy, r) {
    let nx = x + dx;
    if (!this.isBlocked(nx, y, r)) x = nx;
    let ny = y + dy;
    if (!this.isBlocked(x, ny, r)) y = ny;
    // Resolver solapes residuales
    for (const c of this.colliders) {
      const d = Math.hypot(x - c.x, y - c.y);
      const min = r + c.r;
      if (d > 0.0001 && d < min) {
        const push = min - d;
        const px = x + ((x - c.x) / d) * push;
        const py = y + ((y - c.y) / d) * push;
        if (!this.isBlocked(px, py, r)) {
          x = px;
          y = py;
        }
      }
    }
    if (this.barrierLocked) {
      const d = Math.hypot(x - this.gate.x, y - this.gate.y);
      const min = r + this.gate.r;
      if (d > 0.0001 && d < min) {
        x += ((x - this.gate.x) / d) * (min - d);
        y += ((y - this.gate.y) / d) * (min - d);
      }
    }
    x = clamp(x, 34 + r, this.width - 34 - r);
    y = clamp(y, 40 + r, this.height - 40 - r);
    return { x, y };
  }

  // ---------------- Terreno ----------------
  _renderTerrain() {
    const W = this.width;
    const H = this.height;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const rng = mulberry32(this.seed + 5);
    const cs = 16;
    const cols = W / cs;
    const rows = H / cs;

    // 1. Base por celdas con mezcla de biomas
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = gx * cs + 8;
        const y = gy * cs + 8;
        const w = this.weightsAt(x, y);
        const n = valueNoise(x * 0.018, y * 0.018, this.seed + 7);
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < 4; i++) {
          const base = BIOMES[i].base;
          const idx = Math.floor(((n + i * 0.19) % 1) * base.length) % base.length;
          const col = base[idx];
          r += col[0] * w[i];
          g += col[1] * w[i];
          b += col[2] * w[i];
        }
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        ctx.fillRect(gx * cs, gy * cs, cs + 1, cs + 1);
      }
    }

    // 2. Pinceladas suaves
    const weightedPick = (w) => {
      const t = rng();
      let acc = 0;
      for (let i = 0; i < 4; i++) {
        acc += w[i];
        if (t <= acc) return i;
      }
      return 3;
    };
    for (let i = 0; i < 3600; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const w = this.weightsAt(x, y);
      const bi = weightedPick(w);
      const pal = BIOMES[bi].blob;
      const col = pal[Math.floor(rng() * pal.length)];
      const img = brushStamp(col);
      const size = 44 + rng() * 160;
      ctx.globalAlpha = 0.07 + rng() * 0.16;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * TAU);
      ctx.scale(size / 96, (size / 96) * (0.5 + rng() * 0.8));
      ctx.drawImage(img, -48, -48);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 3. Estanque
    this._drawPond(ctx, rng);

    // 4. Senderos
    this._drawPaths(ctx, rng);

    // 5. Claro del jefe
    this._drawArenaGround(ctx, rng);

    // 6. Matas de hierba
    const tufts = [];
    for (let b = 0; b < 4; b++) {
      tufts.push([0, 1, 2, 3].map((v) => tuftStamp(BIOMES[b].tuft, this.seed + b * 53 + v * 11)));
    }
    for (let i = 0; i < 12500; i++) {
      const x = rng() * W;
      const y = rng() * H;
      if (this._onPath(x, y)) continue;
      if (dist2(x, y, this.arena.x, this.arena.y) < (this.arena.r + 8) ** 2) continue;
      if (this._onPondEllipse(x, y, 4)) continue;
      const w = this.weightsAt(x, y);
      const bi = weightedPick(w);
      const arr = tufts[bi];
      const img = arr[Math.floor(rng() * arr.length)];
      const s = 0.75 + rng() * 0.8;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rng() - 0.5) * 0.5);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.72 + rng() * 0.26;
      ctx.drawImage(img, -19, -32);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 7. Flores
    const flowerKinds = [
      ['daisy', 'daisy', 'poppy', 'bluebell', 'clover', 'poppy'],
      ['lavender', 'lavender', 'lavender', 'bluebell', 'daisy'],
      ['wheat', 'wheat', 'wheat', 'poppy', 'daisy'],
      ['glowshroom', 'glowshroom', 'fern', 'fern', 'glowshroom'],
    ];
    const flowers = flowerKinds.map((kinds) => kinds.map((k, i) => flowerStamp(k, this.seed + 500 + i * 13 + kinds.length)));
    for (let i = 0; i < 2900; i++) {
      const x = rng() * W;
      const y = rng() * H;
      if (this._onPath(x, y)) continue;
      if (dist2(x, y, this.arena.x, this.arena.y) < (this.arena.r + 6) ** 2) continue;
      if (this._onPondEllipse(x, y, 2)) continue;
      const w = this.weightsAt(x, y);
      const bi = weightedPick(w);
      if (rng() > 0.35 + w[bi] * 0.75) continue;
      const arr = flowers[bi];
      const img = arr[Math.floor(rng() * arr.length)];
      const s = 0.8 + rng() * 0.75;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rng() - 0.5) * 0.35);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.82 + rng() * 0.18;
      ctx.drawImage(img, -17, -40);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 8. Follaje oscuro en los bordes
    for (let i = 0; i < 340; i++) {
      const side = Math.floor(rng() * 4);
      const t = rng();
      let x;
      let y;
      const margin = 26 + rng() * 70;
      if (side === 0) { x = t * W; y = margin; }
      else if (side === 1) { x = t * W; y = H - margin; }
      else if (side === 2) { x = margin; y = t * H; }
      else { x = W - margin; y = t * H; }
      const col = rng() < 0.5 ? [22, 46, 38] : [16, 34, 34];
      const img = brushStamp(col);
      const size = 70 + rng() * 110;
      ctx.globalAlpha = 0.3 + rng() * 0.28;
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    // 9. Manchas de luz
    for (let i = 0; i < 110; i++) {
      const x = rng() * W;
      const y = rng() * H;
      if (this.regionIndexAt(x, y) === 3) continue;
      const img = brushStamp([255, 244, 200]);
      const size = 180 + rng() * 260;
      ctx.globalAlpha = 0.025 + rng() * 0.05;
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    this.terrain = c;
  }

  _drawPond(ctx, rng) {
    const P = this.pond;
    ctx.save();
    ctx.translate(P.x, P.y);
    // borde de barro
    ctx.fillStyle = 'rgba(54,52,44,0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 104, 80, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,64,58,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 96, 72, 0, 0, TAU);
    ctx.fill();
    // agua
    const g = ctx.createRadialGradient(-18, -14, 8, 0, 0, 88);
    g.addColorStop(0, '#2e6f74');
    g.addColorStop(0.55, '#27585e');
    g.addColorStop(1, '#183a44');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 86, 63, 0, 0, TAU);
    ctx.fill();
    // reflejos
    ctx.strokeStyle = 'rgba(170,222,208,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const yy = -34 + i * 11 + rng() * 4;
      const xx = -30 + rng() * 26;
      ctx.beginPath();
      ctx.moveTo(xx - 18, yy);
      ctx.quadraticCurveTo(xx, yy - 3, xx + 22, yy);
      ctx.stroke();
    }
    // nenúfares
    for (let i = 0; i < 5; i++) {
      const a = rng() * TAU;
      const rr = 0.3 + rng() * 0.45;
      const lx = Math.cos(a) * 86 * rr;
      const ly = Math.sin(a) * 63 * rr;
      ctx.fillStyle = 'rgba(86,140,84,0.9)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 11, 7, rng(), 0.3, TAU - 0.2);
      ctx.lineTo(lx, ly);
      ctx.fill();
      if (i % 2 === 0) {
        blob(ctx, lx + 2, ly - 2, 7, [248, 226, 236], 0.85);
      }
    }
    ctx.restore();
    // juncos
    for (let i = 0; i < 16; i++) {
      const a = rng() * TAU;
      const rx = P.x + Math.cos(a) * 98;
      const ry = P.y + Math.sin(a) * 76;
      ctx.strokeStyle = 'rgba(74,112,72,0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 2, ry - 10, rx + (rng() - 0.5) * 8, ry - 22 - rng() * 8);
      ctx.stroke();
    }
  }

  _drawPaths(ctx, rng) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const strokeAll = (width, style) => {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      for (const leg of this.paths.legs) {
        ctx.beginPath();
        ctx.moveTo(leg[0].x, leg[0].y);
        for (let i = 1; i < leg.length; i++) ctx.lineTo(leg[i].x, leg[i].y);
        ctx.stroke();
      }
    };
    strokeAll(50, 'rgba(36,34,28,0.28)');
    strokeAll(40, 'rgba(112,88,62,0.92)');
    strokeAll(27, 'rgba(148,116,78,0.9)');
    strokeAll(13, 'rgba(172,140,98,0.55)');
    // pinceladas y guijarros
    const pathCols = [[186, 154, 108], [120, 94, 66], [88, 70, 52], [204, 176, 132]];
    for (const leg of this.paths.legs) {
      for (let i = 0; i < leg.length; i++) {
        if (i % 2 !== 0) continue;
        const p = leg[i];
        const col = pathCols[Math.floor(rng() * pathCols.length)];
        const img = brushStamp(col);
        const size = 26 + rng() * 38;
        ctx.globalAlpha = 0.1 + rng() * 0.14;
        ctx.drawImage(img, p.x - size / 2 + (rng() - 0.5) * 14, p.y - size / 2 + (rng() - 0.5) * 10, size, size * 0.7);
        if (rng() < 0.3) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = 'rgba(212,188,146,1)';
          ctx.beginPath();
          ctx.arc(p.x + (rng() - 0.5) * 22, p.y + (rng() - 0.5) * 14, 1 + rng() * 1.8, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _drawArenaGround(ctx, rng) {
    const A = this.arena;
    ctx.save();
    ctx.translate(A.x, A.y);
    const g = ctx.createRadialGradient(0, 0, 30, 0, 0, A.r + 26);
    g.addColorStop(0, 'rgba(34,42,46,0.95)');
    g.addColorStop(0.66, 'rgba(40,52,52,0.9)');
    g.addColorStop(0.86, 'rgba(48,80,66,0.78)');
    g.addColorStop(1, 'rgba(48,80,66,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, A.r + 26, 0, TAU);
    ctx.fill();
    // anillo de runas
    ctx.strokeStyle = 'rgba(118,222,192,0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, A.r * 0.66, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(118,222,192,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, A.r * 0.44, 0, TAU);
    ctx.stroke();
    // espirales
    ctx.strokeStyle = 'rgba(150,170,150,0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const t = i / 60;
      const a = t * TAU * 1.6;
      const rr = 12 + t * 100;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // motas de musgo
    for (let i = 0; i < 70; i++) {
      const a = rng() * TAU;
      const rr = Math.sqrt(rng()) * (A.r - 20);
      blob(ctx, Math.cos(a) * rr, Math.sin(a) * rr, 8 + rng() * 22, rng() < 0.5 ? [52, 94, 78] : [30, 44, 44], 0.28);
    }
    // flores teal en el borde
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      const rr = A.r * 0.84 + rng() * 24;
      blob(ctx, Math.cos(a) * rr, Math.sin(a) * rr, 5, [120, 224, 198], 0.55);
    }
    ctx.restore();
  }

  _renderMinimap() {
    const mw = 640;
    const mh = Math.round((640 * this.height) / this.width);
    const c = makeCanvas(mw, mh);
    const ctx = c.getContext('2d');
    const sx = mw / this.width;
    const sy = mh / this.height;
    for (let gy = 0; gy < mh; gy += 2) {
      for (let gx = 0; gx < mw; gx += 2) {
        const x = (gx + 1) / sx;
        const y = (gy + 1) / sy;
        const w = this.weightsAt(x, y);
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < 4; i++) {
          const col = BIOMES[i].base[0];
          r += col[0] * w[i];
          g += col[1] * w[i];
          b += col[2] * w[i];
        }
        ctx.fillStyle = `rgb(${(r * 0.8) | 0},${(g * 0.8) | 0},${(b * 0.85) | 0})`;
        ctx.fillRect(gx, gy, 2, 2);
      }
    }
    ctx.strokeStyle = 'rgba(214,194,150,0.55)';
    ctx.lineWidth = 1.2;
    for (const leg of this.paths.legs) {
      ctx.beginPath();
      ctx.moveTo(leg[0].x * sx, leg[0].y * sy);
      for (let i = 1; i < leg.length; i++) ctx.lineTo(leg[i].x * sx, leg[i].y * sy);
      ctx.stroke();
    }
    // claro del jefe
    ctx.strokeStyle = 'rgba(232,110,100,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(this.arena.x * sx, this.arena.y * sy, this.arena.r * sx, 0, TAU);
    ctx.stroke();
    // santuario
    ctx.fillStyle = 'rgba(255,246,210,0.95)';
    ctx.beginPath();
    ctx.arc(this.shrine.x * sx, this.shrine.y * sy, 2.2, 0, TAU);
    ctx.fill();
    this.miniBase = c;
    this.miniW = mw;
    this.miniH = mh;
  }

  toMini(x, y) {
    return [x * (this.miniW / this.width), y * (this.miniH / this.height)];
  }

  // ---------------- Dibujo ----------------
  drawTerrain(ctx) {
    ctx.drawImage(this.terrain, 0, 0);
  }

  drawProp(ctx, p, time) {
    let imgKey = p.sprite;
    if (p.type === 'altar') imgKey = p.item && p.item.lit ? 'altarOn' : 'altarOff';
    if (p.type === 'lantern') imgKey = p.item && p.item.lit ? 'lanternOn' : 'lanternOff';
    const img = this.sprites[imgKey];
    if (!img) return;
    const s = p.scale || 1;
    const w = img.width * s;
    const h = img.height * s;
    // sombra
    ctx.fillStyle = 'rgba(6,12,10,0.26)';
    ctx.beginPath();
    const shadowR = p.type === 'shrine' ? w * 0.36 : Math.max(14, w * 0.26);
    ctx.ellipse(p.x, p.y - 3, shadowR, Math.max(4, shadowR * 0.28), 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();

    // Brillos dinámicos
    if (p.type === 'altar' && p.item && p.item.lit) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 4 + p.ph);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, p.x, p.y - 72, 34 + pulse * 8, [120, 232, 202], 0.4);
      blob(ctx, p.x, p.y - 74, 14, [255, 240, 190], 0.55);
      // llama
      const fy = p.y - 78 - Math.sin(time * 7 + p.ph) * 3;
      ctx.fillStyle = 'rgba(180,250,224,0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x + Math.sin(time * 5 + p.ph) * 2, fy, 5, 10, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'shrine') {
      const pulse = 0.6 + 0.4 * Math.sin(time * 2.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, p.x, p.y - 46, 60 + pulse * 10, [255, 206, 140], 0.22);
      ctx.restore();
    } else if (p.type === 'tablet') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + p.ph);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, p.x, p.y - 62, 30 + pulse * 6, [118, 224, 202], 0.16);
      ctx.restore();
    }
  }

  drawGate(ctx, time, arenaActive = false) {
    if (!this.barrierLocked && !arenaActive) return;
    const g = this.gate;
    const dx = this.arena.x - g.x;
    const dy = this.arena.y - g.y;
    const dl = Math.hypot(dx, dy);
    const px = -dy / dl;
    const py = dx / dl;
    ctx.save();
    // muro de espinas
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 15;
      ctx.strokeStyle = k % 2 === 0 ? 'rgba(26,48,36,0.96)' : 'rgba(40,74,52,0.95)';
      ctx.lineWidth = 9 - Math.abs(k - 2) * 1.2;
      ctx.beginPath();
      const x1 = g.x + px * 42 * (k < 2 ? -1 : 1) + px * off;
      const y1 = g.y + py * 42 * (k < 2 ? -1 : 1) + py * off;
      const x2 = g.x - px * 42 * (k < 2 ? -1 : 1) + px * off;
      const y2 = g.y - py * 42 * (k < 2 ? -1 : 1) + py * off;
      ctx.moveTo(x1, y1);
      const wob = Math.sin(time * 1.6 + k) * 8;
      ctx.quadraticCurveTo(g.x + px * off + px * wob, g.y + py * off + py * wob - 16, x2, y2);
      ctx.stroke();
    }
    // espinas rojas
    for (let k = 0; k < 9; k++) {
      const t = (k / 8 - 0.5) * 76;
      const bx = g.x + px * t + (Math.sin(time * 2 + k) * 4);
      const by = g.y + py * t;
      ctx.fillStyle = 'rgba(198,86,86,0.85)';
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.lineTo(bx, by - 20 - (k % 3) * 6);
      ctx.lineTo(bx + 5, by);
      ctx.closePath();
      ctx.fill();
    }
    // resplandor
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    blob(ctx, g.x, g.y - 10, 62 + pulse * 10, [190, 70, 80], 0.24);
    ctx.restore();
  }
}
