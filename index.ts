import stars from './stars.json';
import garden from './garden.json';
import museum from './museum.json';
import tree from './tree.json';
import letters from './letters.json';
import special from './special.json';
import type { Entry, WorldId } from '../types';

export const CONTENT: Record<WorldId, Entry[]> = {
  stars: stars as Entry[],
  garden: garden as Entry[],
  museum: museum as Entry[],
  tree: tree as Entry[],
  letters: letters as Entry[],
};

export const ALL_ENTRIES: Entry[] = Object.values(CONTENT).flat();
export const ENTRY_BY_ID: Map<string, Entry> = new Map(ALL_ENTRIES.map((e) => [e.id, e]));

export interface SpecialTexts {
  introName: string;
  introText: string;
  introButton: string;
  finalTitle: string;
  finalOpening: string;
  /** вариант вступления, если финал открыт кнопкой «К финалу» (прочитано меньше 1000) */
  finalOpeningSkipped: string;
  finalLetter: string[];
  /** замена первого и последнего абзацев письма при досрочном переходе */
  finalLetterSkipped: { first: string; last: string };
  finalSignature: string;
  dailyTitle: string;
  eggs: Record<string, string>;
}
export const SPECIAL = special as SpecialTexts;

export const STAR_CONSTELLATIONS = [
  'Тепло', 'Улыбка', 'Голос', 'Смех', 'Доброта', 'Искренность', 'Нежность', 'Свет',
  'Сила', 'Мечта', 'Тишина', 'Забота', 'Смелость', 'Радость', 'Вдохновение',
  'Любопытство', 'Спокойствие', 'Восхищение', 'Уют', 'Ты',
];

export const MUSEUM_HALLS = [
  'Наше знакомство', 'Смешные моменты', 'Маленькие радости',
  'Дорогие воспоминания', 'Наши разговоры', 'Особенные дни',
];

export const LETTER_CATEGORIES = [
  'Когда тебе грустно', 'Когда ты устала', 'Когда ты скучаешь', 'Когда тебе одиноко',
  'Когда ты сомневаешься в себе', 'Когда у тебя прекрасный день', 'Когда хочется улыбнуться',
  'Когда тебе нужны добрые слова', 'Когда хочется прочитать что-нибудь приятное',
];

export const FLOWER_KINDS = ['Роза', 'Тюльпан', 'Ромашка', 'Лилия', 'Сакура'];

/** Ежедневное послание: детерминированно по дате, без привязки к посещениям. */
export function dailyEntry(date = new Date()): Entry {
  const pool = ALL_ENTRIES.filter((e) => !e.isPlaceholder && (e.world === 'letters' || e.world === 'garden' || e.world === 'tree'));
  const src = pool.length ? pool : ALL_ENTRIES;
  const key = date.getFullYear() * 1000 + Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000);
  let h = key;
  h = ((h >>> 16) ^ h) * 0x45d9f3b;
  h = ((h >>> 16) ^ h) * 0x45d9f3b;
  h = (h >>> 16) ^ h;
  return src[Math.abs(h) % src.length];
}
