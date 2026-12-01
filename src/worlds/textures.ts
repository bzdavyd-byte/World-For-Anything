/* Процедурные текстуры (Canvas) — без внешних файлов, бесшовные, кешируются на всю сессию. */
import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

const fract = (x: number) => x - Math.floor(x);
function hash(ix: number, iy: number, k: number, seed: number) {
  return fract(Math.sin(ix * 127.1 + iy * 311.7 + k * 74.7 + seed * 19.19) * 43758.5453);
}
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Бесшовный value-noise: u,v ∈ [0,1), f — целая частота. */
export function tnoise(u: number, v: number, f: number, k = 0, seed = 1) {
  const x = u * f, y = v * f;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const m = (a: number) => ((a % f) + f) % f;
  const a = hash(m(xi), m(yi), k, seed), b = hash(m(xi + 1), m(yi), k, seed);
  const c = hash(m(xi), m(yi + 1), k, seed), d = hash(m(xi + 1), m(yi + 1), k, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
export function tfbm(u: number, v: number, f: number, oct = 4, seed = 1) {
  let s = 0, amp = 0.5, norm = 0;
  for (let k = 0; k < oct; k++) {
    s += tnoise(u, v, f << k, k, seed) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return s / norm;
}

type Pixel = (u: number, v: number) => [number, number, number, number?];

function fromPixels(size: number, px: Pixel, height?: (u: number, v: number) => number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const hs = height ? new Float32Array(size * size) : null;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const [r, gg, b, a = 1] = px(u, v);
      const i = (y * size + x) * 4;
      img.data[i] = r * 255;
      img.data[i + 1] = gg * 255;
      img.data[i + 2] = b * 255;
      img.data[i + 3] = a * 255;
      if (hs) hs[y * size + x] = height!(u, v);
    }
  g.putImageData(img, 0, 0);
  return { canvas: c, heights: hs };
}

function normalFromHeights(hs: Float32Array, size: number, strength: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const at = (x: number, y: number) => hs[(((y + size) % size) * size + ((x + size) % size))];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

function toTex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function cached(key: string, make: () => THREE.Texture) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
}

const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t) as [number, number, number];
const hex = (h: string) => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};

/** Пара карт (цвет + нормали) для PBR-материала. */
export interface MatMaps { map: THREE.Texture; normalMap: THREE.Texture }

function pair(key: string, size: number, px: Pixel, h: (u: number, v: number) => number, strength: number): MatMaps {
  const m = cache.get(key + ':c');
  if (m) return { map: m, normalMap: cache.get(key + ':n')! };
  const { canvas, heights } = fromPixels(size, px, h);
  const map = toTex(canvas);
  const normalMap = toTex(normalFromHeights(heights!, size, strength), false);
  cache.set(key + ':c', map);
  cache.set(key + ':n', normalMap);
  return { map, normalMap };
}

/** Древесина: волокна с завихрениями. */
export function wood(tone: 'warm' | 'dark' | 'light' = 'warm'): MatMaps {
  const pal = { warm: ['#5a3a28', '#9a6b48'], dark: ['#2e1c16', '#5e3d2c'], light: ['#8c6748', '#c99b6e'] }[tone];
  const a = hex(pal[0]), b = hex(pal[1]);
  const h = (u: number, v: number) => {
    const warp = tfbm(u, v, 4, 4, 7) * 3.0;
    const ring = fract(u * 9 + warp + tfbm(u, v, 2, 2, 3) * 2);
    const grain = Math.pow(Math.abs(Math.sin(ring * Math.PI)), 0.35);
    return grain * 0.8 + tnoise(u, v * 0.1 + u, 64, 1, 9) * 0.2;
  };
  return pair('wood:' + tone, 256, (u, v) => {
    const t = h(u, v);
    const c = mix(a, b, t);
    return [c[0], c[1], c[2]];
  }, h, 2.2);
}

/** Доски пола: полосы дерева со швами. */
export function planks(): MatMaps {
  const a = hex('#4a2f22'), b = hex('#8a5c3c');
  const h = (u: number, v: number) => {
    const row = Math.floor(v * 6);
    const off = hash(row, 0, 0, 4) ;
    const uu = fract(u + off);
    const seam = Math.min(fract(v * 6), 1 - fract(v * 6)) < 0.02 || Math.min(uu, 1 - uu) < 0.006 ? 0 : 1;
    const grain = Math.abs(Math.sin((v * 6 * 14 + tfbm(uu, v, 4, 3, row + 1) * 6) * Math.PI));
    return seam * (0.55 + 0.35 * grain + 0.1 * hash(row, Math.floor(uu * 3), 1, 2));
  };
  return pair('planks', 256, (u, v) => {
    const t = h(u, v);
    const c = mix(a, b, t);
    return [c[0] * (0.4 + 0.6 * Math.min(1, t * 1.6)), c[1] * (0.4 + 0.6 * Math.min(1, t * 1.6)), c[2] * (0.4 + 0.6 * Math.min(1, t * 1.6))];
  }, h, 3);
}

/** Мрамор с прожилками. */
export function marble(base = '#efe7f0', vein = '#a996b8'): MatMaps {
  const a = hex(base), b = hex(vein);
  const h = (u: number, v: number) => {
    const n = tfbm(u, v, 4, 5, 11);
    const veins = Math.pow(1 - Math.abs(Math.sin((u + v * 0.6) * Math.PI * 3 + n * 9)), 9);
    return 1 - veins * 0.6 - n * 0.1;
  };
  return pair('marble:' + base + vein, 256, (u, v) => {
    const t = h(u, v);
    return mix(b, a, t);
  }, h, 0.8);
}

/** Камень/скала. */
export function stone(base = '#7e6f95', dark = '#3a2f52'): MatMaps {
  const a = hex(dark), b = hex(base);
  const h = (u: number, v: number) => {
    const n = tfbm(u, v, 4, 5, 21);
    const cracks = Math.min(1, Math.abs(tnoise(u, v, 8, 2, 5) - 0.5) * 10);
    return n * 0.75 + cracks * 0.25;
  };
  return pair('stone:' + base, 256, (u, v) => mix(a, b, h(u, v)), h, 3);
}

/** Кора дерева: вертикальные трещины. */
export function bark(base = '#6b4f70', dark = '#2c1f33'): MatMaps {
  const a = hex(dark), b = hex(base);
  const h = (u: number, v: number) => {
    const w = tfbm(u, v, 2, 3, 31) * 0.6;
    const ridges = Math.pow(Math.abs(Math.sin((u * 7 + w) * Math.PI)), 0.6);
    return ridges * 0.7 + tfbm(u, v, 8, 3, 33) * 0.3;
  };
  return pair('bark:' + base, 256, (u, v) => mix(a, b, h(u, v)), h, 4);
}

/** Обои с орнаментом (дамаск). */
export function wallpaper(base = '#46366e', pattern = '#5a4889'): THREE.Texture {
  return cached('wallpaper:' + base, () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = pattern;
    const motif = (x: number, y: number) => {
      g.save();
      g.translate(x, y);
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(14, -10, 30, -4, 22, 14);
        g.bezierCurveTo(16, 6, 8, 6, 0, 0);
        g.fill();
      }
      g.beginPath();
      g.arc(0, 0, 5, 0, 7);
      g.fill();
      g.restore();
    };
    for (const [x, y] of [[64, 64], [192, 192], [192, 64], [64, 192], [0, 0], [256, 0], [0, 256], [256, 256], [128, 128]]) motif(x, y);
    g.globalAlpha = 0.06;
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = Math.random() > 0.5 ? '#000' : '#fff';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const t = toTex(c);
    return t;
  });
}

/** Ковёр с узором. */
export function rug(): THREE.Texture {
  return cached('rug', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#6a2f4a';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d9a95c';
    g.lineWidth = 6;
    g.strokeRect(14, 14, 228, 228);
    g.lineWidth = 2;
    g.strokeRect(26, 26, 204, 204);
    g.fillStyle = '#3d2050';
    g.fillRect(30, 30, 196, 196);
    g.fillStyle = '#d9a95c';
    g.translate(128, 128);
    for (let i = 0; i < 8; i++) {
      g.rotate(Math.PI / 4);
      g.beginPath();
      g.ellipse(0, 45, 10, 34, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#b8a1e3';
    g.beginPath();
    g.arc(0, 0, 18, 0, 7);
    g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.12;
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = Math.random() > 0.5 ? '#000' : '#fff';
      g.fillRect(Math.random() * 256, Math.random() * 256, 1, 2);
    }
    return toTex(c, true, false);
  });
}

/** Мягкое облако — альфа-текстура. */
export function cloud(seed = 1): THREE.Texture {
  return cached('cloud:' + seed, () => {
    const { canvas } = fromPixels(128, (u, v) => {
      const dx = u - 0.5, dy = (v - 0.55) * 1.6;
      const d = Math.sqrt(dx * dx + dy * dy) * 2;
      const n = tfbm(u, v, 4, 5, seed * 3);
      const a = Math.max(0, Math.min(1, (1 - d) * 1.6 + (n - 0.5) * 1.4 - 0.15));
      const shade = 0.75 + 0.25 * (1 - v) + (n - 0.5) * 0.2;
      return [shade, shade, shade, a * a];
    });
    return toTex(canvas, true, false);
  });
}

/** Кластер листвы/цветов для кроны (альфа-карта, раскрашивается цветом экземпляра). */
export function foliage(kind: 'leaf' | 'blossom' = 'leaf'): THREE.Texture {
  return cached('foliage:' + kind, () => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    let s = kind === 'leaf' ? 5 : 9;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < (kind === 'leaf' ? 46 : 60); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 44;
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
      const l = 0.55 + r() * 0.45;
      g.fillStyle = `rgb(${Math.round(255 * l)},${Math.round(255 * l)},${Math.round(255 * l)})`;
      g.save();
      g.translate(x, y);
      g.rotate(r() * Math.PI * 2);
      if (kind === 'leaf') {
        g.beginPath();
        g.ellipse(0, 0, 4 + r() * 3, 9 + r() * 4, 0, 0, 7);
        g.fill();
      } else {
        for (let p = 0; p < 5; p++) {
          g.rotate((Math.PI * 2) / 5);
          g.beginPath();
          g.ellipse(0, 4.5, 3.2, 5, 0, 0, 7);
          g.fill();
        }
        g.fillStyle = '#fff6d6';
        g.beginPath();
        g.arc(0, 0, 1.6, 0, 7);
        g.fill();
      }
      g.restore();
    }
    return toTex(c, true, false);
  });
}

/** Спиральная галактика (для дальнего космоса). */
export function galaxy(seed = 1, colors = ['#ffe8d0', '#f5b8d2', '#b8a1e3']): THREE.Texture {
  return cached('galaxy:' + seed + colors.join(), () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.globalCompositeOperation = 'lighter';
    let s = seed * 7 + 3;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const core = g.createRadialGradient(128, 128, 0, 128, 128, 40);
    core.addColorStop(0, 'rgba(255,240,220,0.9)');
    core.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = core;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const arm = i % 2;
      const t = Math.pow(r(), 0.8);
      const a = t * 9 + arm * Math.PI + (r() - 0.5) * (0.5 + t * 0.6);
      const d = t * 115;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.9;
      const col = new THREE.Color(colors[Math.floor(r() * colors.length)]);
      g.fillStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${0.05 + (1 - t) * 0.25})`;
      const rr = 1 + r() * 3 * (1 - t);
      g.beginPath();
      g.arc(x, y, rr, 0, 7);
      g.fill();
    }
    return toTex(c, true, false);
  });
}

/** Луна с кратерами (для освещённой сферы). */
export function moonMaps(): MatMaps {
  const a = hex('#8f8ca8'), b = hex('#fbf6ee');
  const craters = Array.from({ length: 40 }, (_, i) => ({ u: hash(i, 1, 0, 3), v: 0.2 + hash(i, 2, 0, 3) * 0.6, r: 0.01 + hash(i, 3, 0, 3) * 0.05 }));
  const h = (u: number, v: number) => {
    let s = tfbm(u, v, 4, 5, 41) * 0.6;
    for (const c of craters) {
      const du = Math.min(Math.abs(u - c.u), 1 - Math.abs(u - c.u)) * 2, dv = v - c.v;
      const d = Math.sqrt(du * du + dv * dv) / c.r;
      if (d < 1.3) s += d < 1 ? -0.25 * (1 - d * d) : 0.12 * (1.3 - d) / 0.3;
    }
    return s;
  };
  return pair('moon', 256, (u, v) => mix(a, b, Math.max(0, Math.min(1, h(u, v) + 0.35))), h, 3);
}

/** Крыло бабочки. */
export function wing(hue: string): THREE.Texture {
  return cached('wing:' + hue, () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(10, 32, 2, 10, 32, 60);
    grad.addColorStop(0, '#fff6ea');
    grad.addColorStop(0.35, hue);
    grad.addColorStop(1, '#2a1f45');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(2, 30);
    g.bezierCurveTo(20, -6, 62, 0, 58, 22);
    g.bezierCurveTo(56, 30, 40, 32, 30, 32);
    g.bezierCurveTo(48, 36, 56, 56, 38, 62);
    g.bezierCurveTo(24, 66, 8, 48, 2, 34);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (const [x, y, r] of [[44, 14, 4], [50, 22, 2.5], [36, 50, 3]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    return toTex(c, true, false);
  });
}

/** Корешки книг: полосы и золотое тиснение (серые — красятся цветом экземпляра). */
export function bookSpine(): THREE.Texture {
  return cached('spine', () => {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#d8d8d8';
    g.fillRect(0, 0, 32, 128);
    g.fillStyle = '#f0d9a0';
    for (const y of [12, 18, 104, 110]) g.fillRect(0, y, 32, 3);
    g.fillRect(8, 40, 16, 30);
    g.fillStyle = '#b0b0b0';
    g.fillRect(10, 44, 12, 22);
    const t = toTex(c, true, false);
    return t;
  });
}

/** Тёплая бумага. */
export function paper(): THREE.Texture {
  return cached('paper', () => {
    const { canvas } = fromPixels(128, (u, v) => {
      const n = tfbm(u, v, 8, 4, 51);
      const k = 0.92 + n * 0.08;
      return [0.99 * k, 0.95 * k, 0.88 * k];
    });
    return toTex(canvas);
  });
}

/** Трава/земля для лугов. */
export function meadow(): MatMaps {
  const a = hex('#2f4a46'), b = hex('#5f8f78');
  const h = (u: number, v: number) => tfbm(u, v, 8, 5, 61);
  return pair('meadow', 256, (u, v) => {
    const t = h(u, v);
    const c = mix(a, b, t);
    const fl = tnoise(u, v, 64, 1, 63) > 0.93 ? 1 : 0;
    return fl ? [0.96, 0.78, 0.86] : c;
  }, h, 2);
}
