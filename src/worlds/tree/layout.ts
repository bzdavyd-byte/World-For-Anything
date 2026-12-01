import { rng } from '../../lib/rng';

export interface Branch { a: [number, number, number]; b: [number, number, number]; r0: number; r1: number; depth: number }
export interface Leaf { p: [number, number, number]; rot: number; tilt: number; s: number }

/** Детерминированное дерево: ветви и 200 интерактивных листьев (одно и то же для 2D и 3D). */
export const TREE = (() => {
  const r = rng(77);
  const branches: Branch[] = [];
  const tips: { p: [number, number, number]; d: [number, number, number]; depth: number }[] = [];
  const grow = (a: [number, number, number], dir: [number, number, number], len: number, rad: number, depth: number) => {
    const b: [number, number, number] = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len];
    branches.push({ a, b, r0: rad, r1: rad * 0.68, depth });
    if (depth >= 5) {
      tips.push({ p: b, d: dir, depth });
      return;
    }
    if (depth >= 3) tips.push({ p: b, d: dir, depth });
    const kids = depth === 0 ? 3 : r() < 0.35 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const yaw = (k / kids) * Math.PI * 2 + r() * 1.2 + depth;
      const spread = depth === 0 ? 0.75 : 0.55 + r() * 0.35;
      let dx = dir[0] + Math.cos(yaw) * spread;
      let dy = dir[1] + 0.25 + (depth > 2 ? -0.15 : 0);
      let dz = dir[2] + Math.sin(yaw) * spread;
      const l = Math.hypot(dx, dy, dz);
      dx /= l; dy /= l; dz /= l;
      grow(b, [dx, dy, dz], len * (0.7 + r() * 0.12), rad * 0.68, depth + 1);
    }
  };
  grow([0, 0, 0], [0, 1, 0], 2.6, 0.42, 0);
  // листья у концов ветвей
  const leaves: Leaf[] = [];
  let i = 0;
  while (leaves.length < 200) {
    const t = tips[i++ % tips.length];
    const jit = 0.55 + (t.depth < 5 ? 0.25 : 0);
    leaves.push({
      p: [t.p[0] + (r() - 0.5) * jit, t.p[1] + (r() - 0.35) * jit * 0.8, t.p[2] + (r() - 0.5) * jit],
      rot: r() * Math.PI * 2,
      tilt: (r() - 0.5) * 1.2,
      s: 0.85 + r() * 0.4,
    });
  }
  // декоративная крона: облака вокруг концов
  const canopy = tips.flatMap((t) => {
    const n = 3;
    return Array.from({ length: n }, () => ({ p: [t.p[0] + (r() - 0.5) * 0.9, t.p[1] + (r() - 0.3) * 0.7, t.p[2] + (r() - 0.5) * 0.9] as [number, number, number], s: 0.35 + r() * 0.35 }));
  });
  let minX = 0, maxX = 0, maxY = 0;
  for (const l of leaves) {
    minX = Math.min(minX, l.p[0]);
    maxX = Math.max(maxX, l.p[0]);
    maxY = Math.max(maxY, l.p[1]);
  }
  return { branches, leaves, canopy, bounds: { minX, maxX, maxY } };
})();

export const SEASONS = [
  { name: 'Весна', leaf: ['#f7b6cf', '#f9cadb', '#f2a7c3', '#ffd9e6'], canopy: '#f2a7c3', fall: 'petal' },
  { name: 'Лето', leaf: ['#8fd1b4', '#b8e0d2', '#7cc3a4', '#a6dcc0'], canopy: '#7fbf9f', fall: 'firefly' },
  { name: 'Осень', leaf: ['#e07a4f', '#d9583f', '#e8964a', '#c94f3f'], canopy: '#b8653f', fall: 'leaf' },
  { name: 'Зима', leaf: ['#e8f1ff', '#d6e5ff', '#f4f7ff', '#c9d8f5'], canopy: '#c9d8f5', fall: 'snow' },
] as const;

export function currentSeason(): number {
  const m = new Date().getMonth();
  return m >= 2 && m <= 4 ? 0 : m >= 5 && m <= 7 ? 1 : m >= 8 && m <= 10 ? 2 : 3;
}
