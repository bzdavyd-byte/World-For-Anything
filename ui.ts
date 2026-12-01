import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { SceneId } from '../types';

export type Panel = 'collection' | 'settings' | 'final' | null;

interface UIState {
  scene: SceneId;
  reading: string | null; // id записи
  readingFresh: boolean; // запись открыта впервые
  panel: Panel;
  toast: string | null;
  webglBroken: boolean;
  /** запрос к текущему миру открыть конкретную запись (например, из «случайной») */
  focusRequest: { id: string; n: number } | null;
}

let s: UIState = {
  scene: 'intro',
  reading: null,
  readingFresh: false,
  panel: null,
  toast: null,
  webglBroken: false,
  focusRequest: null,
};
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());
let toastTimer = 0;
let focusN = 0;

export const ui = {
  get: () => s,
  subscribe(l: () => void) {
    ls.add(l);
    return () => ls.delete(l);
  },
  patch(p: Partial<UIState>) {
    s = { ...s, ...p };
    emit();
  },
  read(id: string, fresh = false) {
    s = { ...s, reading: id, readingFresh: fresh };
    emit();
  },
  closeReader() {
    s = { ...s, reading: null };
    emit();
  },
  toast(msg: string, ms = 2600) {
    clearTimeout(toastTimer);
    s = { ...s, toast: msg };
    emit();
    toastTimer = window.setTimeout(() => ui.patch({ toast: null }), ms);
  },
  focus(id: string) {
    s = { ...s, focusRequest: { id, n: ++focusN } };
    emit();
  },
};

export function useUI(): UIState {
  return useSyncExternalStore(ui.subscribe, ui.get, ui.get);
}

/* ───── навигация через hash: работает кнопка «назад» на телефоне ───── */
const SCENES: SceneId[] = ['intro', 'map', 'stars', 'garden', 'museum', 'tree', 'letters', 'infinity'];

export function sceneFromHash(): SceneId | null {
  const h = location.hash.replace(/^#\/?/, '');
  return (SCENES as string[]).includes(h) ? (h as SceneId) : null;
}

export function go(scene: SceneId) {
  if (scene === s.scene) return;
  const h = `#/${scene}`;
  if (location.hash !== h) history.pushState(null, '', h);
  s = { ...s, scene, reading: null, panel: null };
  emit();
}

export function syncFromHash(fallback: SceneId) {
  const sc = sceneFromHash() ?? fallback;
  s = { ...s, scene: sc, reading: null, panel: null };
  emit();
}

/* ───── запросы «открыть конкретную запись» для текущего мира ───── */
let handledFocus = 0;

export function useFocusRequest(prefix: string, handler: (id: string) => void) {
  const { focusRequest } = useUI();
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    if (!focusRequest || focusRequest.n <= handledFocus) return;
    if (!focusRequest.id.startsWith(prefix)) return;
    // небольшая задержка — даём сцене смонтироваться
    const t = setTimeout(() => {
      if (focusRequest.n <= handledFocus) return;
      handledFocus = focusRequest.n;
      h.current(focusRequest.id);
    }, 120);
    return () => clearTimeout(t);
  }, [focusRequest, prefix]);
}
