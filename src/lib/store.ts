import { useSyncExternalStore } from 'react';
import type { Entry, GardenFlower, Quality, SaveData, Settings, WorldId } from '../types';
import { CONTENT, ENTRY_BY_ID } from '../content';
import { TOTAL_ENTRIES } from '../types';

const KEY = 'alesya-universe:v1';

export function detectQuality(): Quality {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'low';
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
  } catch {
    return 'low';
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const mem = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  if (mem <= 2 || cores <= 2) return 'low';
  if (coarse || small || mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}

function defaultSettings(): Settings {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    quality: typeof window !== 'undefined' ? detectQuality() : 'medium',
    qualityAuto: true,
    volume: 0.6,
    music: true,
    ambience: true,
    reducedMotion: !!reduced,
    postfx: true,
  };
}

function fresh(): SaveData {
  return {
    version: 1,
    introSeen: false,
    opened: [],
    openedAt: {},
    favorites: [],
    garden: [],
    infinitySeen: false,
    finalUnlocked: false,
    eggs: [],
    settings: defaultSettings(),
  };
}

/** Приводит произвольный объект (из localStorage или импорта) к корректному SaveData. */
export function sanitize(raw: unknown): SaveData {
  const base = fresh();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const valid = (id: unknown): id is string => typeof id === 'string' && ENTRY_BY_ID.has(id);
  const uniq = (a: unknown) => Array.from(new Set(Array.isArray(a) ? a.filter(valid) : []));
  const s = (r.settings ?? {}) as Partial<Settings>;
  const garden = Array.isArray(r.garden)
    ? r.garden.filter(
        (f): f is GardenFlower =>
          !!f && valid((f as GardenFlower).id) && ENTRY_BY_ID.get((f as GardenFlower).id)?.world === 'garden' &&
          Number.isFinite(f.x) && Number.isFinite(f.z),
      )
    : [];
  const opened = uniq(r.opened);
  // каждый цветок сада обязан соответствовать открытой записи
  for (const f of garden) if (!opened.includes(f.id)) opened.push(f.id);
  return {
    version: 1,
    introSeen: !!r.introSeen,
    opened,
    openedAt: typeof r.openedAt === 'object' && r.openedAt ? (r.openedAt as Record<string, number>) : {},
    favorites: uniq(r.favorites),
    garden: dedupeGarden(garden),
    infinitySeen: !!r.infinitySeen,
    finalUnlocked: !!r.finalUnlocked,
    eggs: Array.isArray(r.eggs) ? r.eggs.filter((x) => typeof x === 'string') : [],
    settings: {
      quality: s.quality === 'high' || s.quality === 'medium' || s.quality === 'low' ? s.quality : base.settings.quality,
      qualityAuto: typeof s.qualityAuto === 'boolean' ? s.qualityAuto : true,
      volume: typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : base.settings.volume,
      music: typeof s.music === 'boolean' ? s.music : true,
      ambience: typeof s.ambience === 'boolean' ? s.ambience : true,
      reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : base.settings.reducedMotion,
      postfx: typeof s.postfx === 'boolean' ? s.postfx : true,
    },
  };
}

function dedupeGarden(g: GardenFlower[]) {
  const seen = new Set<string>();
  return g.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const data = sanitize(JSON.parse(raw));
    if (data.settings.qualityAuto) data.settings.quality = detectQuality();
    return data;
  } catch {
    return fresh();
  }
}

let state: SaveData = typeof window !== 'undefined' ? load() : fresh();
let openedSet = new Set(state.opened);
const listeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* приватный режим / переполнение — продолжаем без сохранения */
  }
}

function set(next: SaveData) {
  state = next;
  openedSet = new Set(state.opened);
  persist();
  listeners.forEach((l) => l());
}

export const store = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  isOpened: (id: string) => openedSet.has(id),
  /** Отмечает запись открытой. Повторное открытие не увеличивает счётчик. Возвращает true, если запись новая. */
  open(id: string): boolean {
    if (!ENTRY_BY_ID.has(id) || openedSet.has(id)) return false;
    set({ ...state, opened: [...state.opened, id], openedAt: { ...state.openedAt, [id]: Date.now() } });
    return true;
  },
  plantFlower(f: GardenFlower) {
    if (state.garden.some((g) => g.id === f.id)) return;
    const opened = openedSet.has(f.id) ? state.opened : [...state.opened, f.id];
    set({ ...state, garden: [...state.garden, f], opened, openedAt: { ...state.openedAt, [f.id]: state.openedAt[f.id] ?? Date.now() } });
  },
  toggleFavorite(id: string) {
    const fav = state.favorites.includes(id) ? state.favorites.filter((x) => x !== id) : [...state.favorites, id];
    set({ ...state, favorites: fav });
  },
  setIntroSeen() {
    if (!state.introSeen) set({ ...state, introSeen: true });
  },
  /** Открывает финальный остров досрочно (кнопка «К финалу»). */
  unlockFinal() {
    if (!state.finalUnlocked) set({ ...state, finalUnlocked: true });
  },
  setInfinitySeen() {
    if (!state.infinitySeen) set({ ...state, infinitySeen: true });
  },
  findEgg(name: string): boolean {
    if (state.eggs.includes(name)) return false;
    set({ ...state, eggs: [...state.eggs, name] });
    return true;
  },
  setSettings(p: Partial<Settings>) {
    set({ ...state, settings: { ...state.settings, ...p } });
  },
  exportJSON(): string {
    return JSON.stringify({ app: 'alesya-universe', exportedAt: new Date().toISOString(), data: state }, null, 2);
  },
  importJSON(text: string): { ok: true; count: number } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(text);
      const data = sanitize(parsed?.data ?? parsed);
      set({ ...data, settings: state.settings });
      return { ok: true, count: data.opened.length };
    } catch {
      return { ok: false, error: 'Не удалось прочитать файл прогресса.' };
    }
  },
  reset() {
    const s = state.settings;
    set({ ...fresh(), settings: s, introSeen: true });
  },
};

export function useSave(): SaveData {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function worldProgress(data: SaveData, world: WorldId) {
  const total = CONTENT[world].length;
  const p = PREFIX[world];
  let n = 0;
  for (const id of data.opened) if (id.startsWith(p)) n++;
  return { opened: n, total };
}

export function useWorldOpenedSet(world: WorldId): Set<string> {
  const data = useSave();
  const s = new Set<string>();
  for (const id of data.opened) if (id.startsWith(PREFIX[world])) s.add(id);
  return s;
}

export const PREFIX: Record<WorldId, string> = {
  stars: 'star-',
  garden: 'garden-',
  museum: 'museum-',
  tree: 'tree-',
  letters: 'letter-',
};

export function randomUnread(world?: WorldId): Entry | null {
  const all = (world ? CONTENT[world] : Object.values(CONTENT).flat()).filter((e) => !openedSet.has(e.id));
  if (!all.length) return null;
  // сначала — готовые тексты, заготовки — в последнюю очередь
  const ready = all.filter((e) => !e.isPlaceholder);
  const pool = ready.length ? ready : all;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function allOpened(data: SaveData) {
  return data.opened.length >= TOTAL_ENTRIES;
}

/** Доступен ли финальный остров: прочитано всё ИЛИ путешественница сама решила пройти к финалу. */
export function finalAvailable(data: SaveData) {
  return allOpened(data) || data.finalUnlocked;
}
