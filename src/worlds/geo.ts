/* Геометрия: шум, сужающиеся трубки (ветви, корни), детальные парящие острова. */
import * as THREE from 'three';
import { rng } from '../lib/rng';

const fract = (x: number) => x - Math.floor(x);
const h3 = (x: number, y: number, z: number, s: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 13.3) * 43758.5453);
const sm = (t: number) => t * t * (3 - 2 * t);

/** 3D value noise ∈ [0,1]. */
export function noise3(x: number, y: number, z: number, seed = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => h3(xi + dx, yi + dy, zi + dz, seed);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
}
export function fbm3(x: number, y: number, z: number, oct = 4, seed = 1) {
  let s = 0, a = 0.5, n = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    s += noise3(x * f, y * f, z * f, seed + i) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

/** Трубка с меняющимся радиусом вдоль кривой: ветви, корни, стебли. */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, segs: number, radial: number, radius: (t: number) => number, vScale = 1, bumpy = 0, seed = 1) {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  const len = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    const r0 = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const s = Math.sin(a), c = -Math.cos(a);
      N.set(0, 0, 0).addScaledVector(frames.normals[i], c).addScaledVector(frames.binormals[i], s).normalize();
      const r = bumpy ? r0 * (1 + (noise3(Math.cos(a) * 2, t * len * 1.3, Math.sin(a) * 2, seed) - 0.5) * bumpy) : r0;
      pos.push(P.x + N.x * r, P.y + N.y * r, P.z + N.z * r);
      nor.push(N.x, N.y, N.z);
      uv.push(j / radial, t * len * vScale);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface IslandGeo {
  rock: THREE.BufferGeometry;
  top: THREE.BufferGeometry;
  /** радиус кромки в направлении угла a */
  rim: (a: number) => number;
  /** высота поверхности в точке (x, z) */
  heightAt: (x: number, z: number) => number;
  hangs: { x: number; y: number; z: number; len: number }[];
}

/**
 * Детальный парящий остров: неровная кромка, слоистая порода (страты),
 * сужающееся «корневище» снизу, сосульки-сталактиты, травяная шапка с холмиками.
 */
export function makeIsland(opts: { seed: number; radius: number; depth: number; seg?: number; rings?: number; topColor?: string; grass?: string[]; rockColors?: [string, string, string]; dome?: number }): IslandGeo {
  const { seed, radius: R, depth: D } = opts;
  const S = opts.seg ?? 48, K = opts.rings ?? 14;
  const r = rng(seed);
  const rim = (a: number) => R * (0.86 + 0.22 * fbm3(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3 + 5, seed * 0.37, 3, seed));
  const dome = opts.dome ?? 0.08;
  const heightAt = (x: number, z: number) => {
    const d = Math.hypot(x, z) / R;
    return Math.max(0, 1 - d * d) * R * dome + (fbm3(x * 0.6, z * 0.6, seed, 3, seed + 9) - 0.5) * R * 0.05;
  };
  const [cTop, cMid, cBot] = (opts.rockColors ?? ['#8a6f7e', '#5b4a7a', '#221a3a']).map((c) => new THREE.Color(c));
  const col = new THREE.Color();

  /* порода */
  const grid: THREE.Vector3[][] = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K;
    const row: THREE.Vector3[] = [];
    // профиль: короткий «обрыв» под кромкой, затем сужение к острию
    const prof = t < 0.12 ? 1 - t * 0.6 : Math.pow(1 - (t - 0.12) / 0.88, 1.25) * 0.93;
    const y = -t * D;
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const n = fbm3(Math.cos(a) * 2.2, y * 0.9, Math.sin(a) * 2.2, 4, seed + 3);
      const strata = Math.sin(y * 7 + n * 3) * 0.04;
      const rr = rim(a) * Math.max(0.02, prof) * (0.82 + n * 0.36 + strata);
      row.push(new THREE.Vector3(Math.cos(a) * rr, y + (n - 0.5) * D * 0.08 * (t > 0 ? 1 : 0), Math.sin(a) * rr));
    }
    grid.push(row);
  }
  const tip = new THREE.Vector3((r() - 0.5) * R * 0.2, -D * 1.08, (r() - 0.5) * R * 0.2);
  const pos: number[] = [], cols: number[] = [], uvs: number[] = [];
  const colorFor = (p: THREE.Vector3) => {
    const t = Math.min(1, -p.y / D);
    if (t < 0.5) col.copy(cTop).lerp(cMid, t / 0.5);
    else col.copy(cMid).lerp(cBot, (t - 0.5) / 0.5);
    const band = 0.86 + 0.14 * Math.sin(p.y * 9 + Math.atan2(p.z, p.x) * 0.5);
    const n = 0.9 + fbm3(p.x * 1.5, p.y * 1.5, p.z * 1.5, 2, seed + 7) * 0.2;
    col.multiplyScalar(band * n);
    return col;
  };
  const push = (p: THREE.Vector3, u: number) => {
    pos.push(p.x, p.y, p.z);
    const c = colorFor(p);
    cols.push(c.r, c.g, c.b);
    uvs.push(u * 4, -p.y / D * 2);
  };
  for (let k = 0; k < K; k++)
    for (let s = 0; s < S; s++) {
      const s2 = (s + 1) % S;
      const a = grid[k][s], b = grid[k][s2], c = grid[k + 1][s], d = grid[k + 1][s2];
      const u0 = s / S, u1 = (s + 1) / S;
      push(a, u0); push(c, u0); push(b, u1);
      push(b, u1); push(c, u0); push(d, u1);
    }
  for (let s = 0; s < S; s++) {
    const s2 = (s + 1) % S;
    push(grid[K][s], s / S); push(tip, (s + 0.5) / S); push(grid[K][s2], (s + 1) / S);
  }
  // сталактиты
  const hangs: IslandGeo['hangs'] = [];
  const nH = Math.round(5 + r() * 4);
  for (let i = 0; i < nH; i++) {
    const a = r() * Math.PI * 2;
    const k = Math.floor(K * (0.25 + r() * 0.45));
    const base = grid[k][Math.floor((a / (Math.PI * 2)) * S) % S];
    const len = D * (0.25 + r() * 0.35);
    const w = R * (0.06 + r() * 0.06);
    const tipP = new THREE.Vector3(base.x * 0.9, base.y - len, base.z * 0.9);
    for (let j = 0; j < 5; j++) {
      const a0 = (j / 5) * Math.PI * 2, a1 = ((j + 1) / 5) * Math.PI * 2;
      const p0 = new THREE.Vector3(base.x * 0.92 + Math.cos(a0) * w, base.y + 0.05, base.z * 0.92 + Math.sin(a0) * w);
      const p1 = new THREE.Vector3(base.x * 0.92 + Math.cos(a1) * w, base.y + 0.05, base.z * 0.92 + Math.sin(a1) * w);
      push(p0, 0); push(tipP, 0.5); push(p1, 1);
    }
    hangs.push({ x: base.x, y: base.y, z: base.z, len });
  }
  const rock = new THREE.BufferGeometry();
  rock.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rock.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  rock.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  rock.computeVertexNormals();

  /* травяная шапка: концентрические кольца с холмиками и нависающей кромкой */
  const G = (opts.grass ?? ['#5f9a7f', '#8cc4a2', '#b7d8a8']).map((c) => new THREE.Color(c));
  const RR = 7;
  const tp: number[] = [], tc: number[] = [], ti: number[] = [], tu: number[] = [];
  tp.push(0, heightAt(0, 0), 0);
  tc.push(G[1].r, G[1].g, G[1].b);
  tu.push(0.5, 0.5);
  for (let k = 1; k <= RR; k++) {
    const f = k / RR;
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const rr = rim(a) * f * (k === RR ? 1.035 : 1);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const y = k === RR ? -R * 0.03 : heightAt(x, z);
      tp.push(x, y, z);
      const n = fbm3(x * 0.9, 0, z * 0.9, 3, seed + 21);
      col.copy(G[0]).lerp(G[1], n).lerp(G[2], Math.max(0, n - 0.6) * 1.5);
      if (k === RR) col.multiplyScalar(0.75);
      tc.push(col.r, col.g, col.b);
      tu.push(0.5 + x / (2 * R), 0.5 + z / (2 * R));
    }
  }
  for (let s = 0; s < S; s++) ti.push(0, 1 + ((s + 1) % S), 1 + s);
  for (let k = 1; k < RR; k++)
    for (let s = 0; s < S; s++) {
      const a = 1 + (k - 1) * S + s, b = 1 + (k - 1) * S + ((s + 1) % S);
      const c = 1 + k * S + s, d = 1 + k * S + ((s + 1) % S);
      ti.push(a, b, c, b, d, c);
    }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  top.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2));
  top.setIndex(ti);
  top.computeVertexNormals();
  return { rock, top, rim, heightAt, hangs };
}

/** Вращение профиля (вазы, подсвечники, колонны). */
export function lathe(profile: [number, number][], seg = 16) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}
