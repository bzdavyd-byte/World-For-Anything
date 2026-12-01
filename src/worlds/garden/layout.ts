import { CONTENT } from '../../content';
import { store } from '../../lib/store';
import type { GardenFlower } from '../../types';

/** Поляна — единичный круг в нормализованных координатах (x, z ∈ [-1, 1]); одинаково для 2D и 3D. */
export const POND = { x: -0.42, z: 0.28, r: 0.22 };
export const MIN_GAP = 0.075;

/** Каменная дорожка через поляну и мостик над прудом (нормализованные координаты). */
export const PATH: [number, number][] = [
  [-1.05, 0.05], [-0.86, 0.16], [-0.7, 0.28],
  [-0.14, 0.28], [0.02, 0.4], [0.12, 0.58], [0.2, 0.78], [0.26, 1.02],
];
export const BRIDGE = { from: [-0.7, 0.28] as [number, number], to: [-0.14, 0.28] as [number, number] };
const PATH_W = 0.055;

function distToSeg(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
export function onPath(x: number, z: number) {
  for (let i = 0; i < PATH.length - 1; i++) if (distToSeg(x, z, PATH[i], PATH[i + 1]) < PATH_W) return true;
  return false;
}

export function canPlant(x: number, z: number, flowers: GardenFlower[]): boolean {
  if (x * x + z * z > 0.88 * 0.88) return false;
  if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 0.05) ** 2) return false;
  if (onPath(x, z)) return false;
  for (const f of flowers) if ((f.x - x) ** 2 + (f.z - z) ** 2 < MIN_GAP * MIN_GAP) return false;
  return true;
}

/** Следующий комплимент для нового цветка: сначала готовые тексты, потом заготовки. */
export function nextGardenEntry(preferId?: string): string | null {
  const used = new Set(store.get().garden.map((f) => f.id));
  if (preferId && !used.has(preferId)) return preferId;
  const free = CONTENT.garden.filter((e) => !used.has(e.id));
  if (!free.length) return null;
  const ready = free.filter((e) => !e.isPlaceholder);
  const pool = ready.length ? ready : free;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function randomFreeSpot(flowers: GardenFlower[]): { x: number; z: number } | null {
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.85;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (canPlant(x, z, flowers)) return { x, z };
  }
  return null;
}

/** Посадка цветка: отмечаем запись (без повторного начисления) и сохраняем цветок. */
export function makeFlower(id: string, x: number, z: number): GardenFlower {
  return { id, x, z, kind: Math.floor(Math.random() * 5), hue: Math.random() };
}

export const FLOWER_COLORS: string[][] = [
  ['#f27a9b', '#e8577e', '#f5a0b8', '#d9466f'], // роза
  ['#f5b8d2', '#f7d28b', '#b8a1e3', '#ff9a8a'], // тюльпан
  ['#fff8f2', '#fff1f5', '#fdf6e8', '#f8f4ff'], // ромашка
  ['#fff1f5', '#f9e3ef', '#ffd9e8', '#ecdcff'], // лилия
  ['#f9c3d6', '#f5b8d2', '#ffd3e2', '#f2a7c3'], // сакура
];
export const flowerColor = (kind: number, hue: number) => FLOWER_COLORS[kind][Math.floor(hue * 4) % 4];
