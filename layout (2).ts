import { CONTENT, MUSEUM_HALLS } from '../../content';
import type { Entry } from '../../types';

export const COLS = 5;
export const ROWS = 5;
export type ExhibitKind = 'painting' | 'portrait' | 'letter' | 'medallion' | 'wide';
const KINDS: ExhibitKind[] = ['painting', 'portrait', 'letter', 'medallion', 'wide'];

export interface Exhibit {
  entry: Entry;
  hall: number;
  col: number;
  row: number;
  kind: ExhibitKind;
  hue: number;
}

/** Экспонаты по залам: запись → зал по её категории, внутри зала — сетка 5×5. */
export const EXHIBITS: Exhibit[] = (() => {
  const out: Exhibit[] = [];
  MUSEUM_HALLS.forEach((hall, h) => {
    const list = CONTENT.museum.filter((e) => e.category === hall);
    list.forEach((entry, i) => {
      const kind: ExhibitKind = entry.optionalImage ? 'portrait' : /история/.test(entry.title) ? 'letter' : KINDS[(i * 7 + h) % KINDS.length];
      out.push({ entry, hall: h, col: i % COLS, row: Math.floor(i / COLS), kind, hue: ((i * 0.618 + h * 0.13) % 1) });
    });
  });
  return out;
})();

export const KIND_SIZE: Record<ExhibitKind, [number, number]> = {
  painting: [1.45, 1.0],
  portrait: [0.95, 1.25],
  letter: [0.8, 1.05],
  medallion: [1.05, 1.05],
  wide: [1.6, 0.8],
};

export const KIND_LABEL: Record<ExhibitKind, string> = {
  painting: 'Картина',
  portrait: 'Рамка для фото',
  letter: 'Письмо',
  medallion: 'Медальон',
  wide: 'Панорама',
};
