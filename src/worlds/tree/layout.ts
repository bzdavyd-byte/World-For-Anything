import { rng } from '../../lib/rng';

type V3 = [number, number, number];
export interface Branch { a: V3; b: V3; r0: number; r1: number; depth: number }
export interface Chain { pts: V3[]; r0: number; r1: number; depth: number }
export interface Leaf { p: V3; rot: number; tilt: number; s: number }

/**
 * Детерминированное сказочное дерево (одно и то же для 2D и 3D):
 * ветви растут цепочками коротких изогнутых сегментов, дети отходят по всей длине,
 * к свету тянутся вверх, под тяжестью — немного вниз. 200 интерактивных листьев — у концов ветвей.
 */
export const TREE = (() => {
  const r = rng(77);
  const chains: Chain[] = [];
  const tips: { p: V3; d: V3; depth: number }[] = [];
  const norm = (v: V3): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const grow = (start: V3, dir: V3, len: number, rad: number, depth: number) => {
    const n = depth === 0 ? 7 : 5;
    const pts: V3[] = [start];
    let d = dir;
    let p = start;
    for (let i = 1; i <= n; i++) {
      // изгиб: шум + тяга вверх у молодых веток, провисание у длинных
      const up = depth === 0 ? 0.12 : depth < 3 ? 0.08 : -0.04;
      d = norm([d[0] + (r() - 0.5) * 0.35, d[1] + up + (r() - 0.5) * 0.15, d[2] + (r() - 0.5) * 0.35]);
      p = [p[0] + d[0] * (len / n), p[1] + d[1] * (len / n), p[2] + d[2] * (len / n)];
      pts.push(p);
    }
    chains.push({ pts, r0: rad, r1: rad * (depth === 0 ? 0.45 : 0.55), depth });
    if (depth >= 4) {
      tips.push({ p, d, depth });
      return;
    }
    if (depth >= 2) tips.push({ p, d, depth });
    const kids = depth === 0 ? 4 : depth === 1 ? 3 : r() < 0.4 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const at = depth === 0 ? 0.55 + (k / kids) * 0.45 : 0.45 + r() * 0.55;
      const idx = Math.min(n, Math.max(1, Math.round(at * n)));
      const sp = pts[idx];
      const yaw = (k / kids) * Math.PI * 2 + r() * 1.3 + depth * 0.9;
      const spread = depth === 0 ? 1.1 : 0.75 + r() * 0.4;
      const cd = norm([d[0] * 0.6 + Math.cos(yaw) * spread, 0.55 + r() * 0.35 - depth * 0.08, d[2] * 0.6 + Math.sin(yaw) * spread]);
      const childLen = len * (depth === 0 ? 0.62 : 0.68 + r() * 0.12);
      const childRad = rad * (depth === 0 ? 0.48 : 0.6) * (1 - (idx / n) * 0.25);
      grow(sp, cd, childLen, childRad, depth + 1);
    }
  };
  grow([0, 0, 0], [0.04, 1, 0], 4.4, 0.62, 0);

  // корни: расходятся по поверхности острова и местами свешиваются с края
  const roots: Chain[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const len = 2.2 + r() * 1.6;
    const pts: V3[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const d = 0.15 + t * len;
      const wob = Math.sin(t * 5 + i) * 0.18;
      pts.push([Math.cos(a + wob) * d, 0.35 * (1 - t) * (1 - t) - (t > 0.75 ? (t - 0.75) * 1.2 : 0) + 0.02, Math.sin(a + wob) * d]);
    }
    roots.push({ pts, r0: 0.34, r1: 0.05, depth: 1 });
  }

  // плоский список сегментов — для 2D-версии
  const branches: Branch[] = [];
  for (const c of chains)
    for (let i = 0; i < c.pts.length - 1; i++) {
      const t0 = i / (c.pts.length - 1), t1 = (i + 1) / (c.pts.length - 1);
      branches.push({ a: c.pts[i], b: c.pts[i + 1], r0: c.r0 + (c.r1 - c.r0) * t0, r1: c.r0 + (c.r1 - c.r0) * t1, depth: c.depth });
    }

  const leaves: Leaf[] = [];
  const outer = tips.filter((t) => t.depth >= 3);
  let i = 0;
  while (leaves.length < 200) {
    const t = outer[i++ % outer.length];
    const jit = 0.75;
    leaves.push({
      p: [t.p[0] + (r() - 0.5) * jit, t.p[1] + (r() - 0.3) * jit * 0.8, t.p[2] + (r() - 0.5) * jit],
      rot: r() * Math.PI * 2,
      tilt: (r() - 0.5) * 1.2,
      s: 0.85 + r() * 0.4,
    });
  }
  // облака кроны вокруг концов ветвей (для 2D и как центры листвы в 3D)
  const canopy = tips.flatMap((t) =>
    Array.from({ length: t.depth >= 3 ? 3 : 2 }, () => ({ p: [t.p[0] + (r() - 0.5) * 1.1, t.p[1] + (r() - 0.25) * 0.8, t.p[2] + (r() - 0.5) * 1.1] as V3, s: 0.45 + r() * 0.4 })),
  );
  let minX = 0, maxX = 0, maxY = 0;
  for (const l of [...leaves, ...canopy]) {
    minX = Math.min(minX, l.p[0]);
    maxX = Math.max(maxX, l.p[0]);
    maxY = Math.max(maxY, l.p[1]);
  }
  return { chains, roots, branches, leaves, canopy, tips, bounds: { minX, maxX, maxY } };
})();

export const SEASONS = [
  { name: 'Весна', leaf: ['#f7b6cf', '#f9cadb', '#f2a7c3', '#ffd9e6'], canopy: '#f2a7c3', fall: 'petal' },
  { name: 'Лето', leaf: ['#8fd1b4', '#b8e0d2', '#7cc3a4', '#a6dcc0'], canopy: '#6fb08f', fall: 'firefly' },
  { name: 'Осень', leaf: ['#e07a4f', '#d9583f', '#e8964a', '#c94f3f'], canopy: '#d0703f', fall: 'leaf' },
  { name: 'Зима', leaf: ['#e8f1ff', '#d6e5ff', '#f4f7ff', '#c9d8f5'], canopy: '#c9d8f5', fall: 'snow' },
] as const;

export function currentSeason(): number {
  const m = new Date().getMonth();
  return m >= 2 && m <= 4 ? 0 : m >= 5 && m <= 7 ? 1 : m >= 8 && m <= 10 ? 2 : 3;
}
