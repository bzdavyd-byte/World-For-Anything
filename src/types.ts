export type WorldId = 'stars' | 'garden' | 'museum' | 'tree' | 'letters';
export type SceneId = 'intro' | 'map' | WorldId | 'infinity';

export interface Entry {
  id: string;
  world: WorldId;
  category: string;
  title: string;
  text: string;
  optionalImage: string | null;
  optionalDate: string | null;
  isPlaceholder: boolean;
}

export type Quality = 'high' | 'medium' | 'low';

export interface Settings {
  quality: Quality;
  qualityAuto: boolean;
  volume: number; // 0..1
  music: boolean;
  ambience: boolean;
  reducedMotion: boolean;
  /** bloom, виньетка, отражения — только в режиме High */
  postfx: boolean;
}

export interface GardenFlower {
  id: string; // id записи
  x: number; // -1..1 (нормализованные координаты поляны)
  z: number;
  kind: number; // 0..4 — роза, тюльпан, ромашка, лилия, сакура
  hue: number; // 0..1 — небольшой разброс оттенка
}

export interface SaveData {
  version: 1;
  introSeen: boolean;
  opened: string[];
  openedAt: Record<string, number>;
  favorites: string[];
  garden: GardenFlower[];
  infinitySeen: boolean;
  /** финальный остров открыт кнопкой «К финалу», не дожидаясь всех 1000 записей */
  finalUnlocked: boolean;
  eggs: string[];
  settings: Settings;
}

export const WORLD_ORDER: WorldId[] = ['stars', 'garden', 'museum', 'tree', 'letters'];

export const WORLD_META: Record<WorldId, { name: string; short: string; total: number; accent: string; verb: string }> = {
  stars: { name: 'Мир звёзд', short: 'Звёзды', total: 300, accent: '#D6E5FF', verb: 'звёзд зажжено' },
  garden: { name: 'Сад нежности', short: 'Сад', total: 200, accent: '#F5B8D2', verb: 'цветов выращено' },
  museum: { name: 'Музей воспоминаний', short: 'Музей', total: 150, accent: '#EBCB91', verb: 'экспонатов открыто' },
  tree: { name: 'Дерево благодарности', short: 'Дерево', total: 200, accent: '#B8E0D2', verb: 'листьев прочитано' },
  letters: { name: 'Дом писем', short: 'Письма', total: 150, accent: '#B8A1E3', verb: 'писем открыто' },
};

export const TOTAL_ENTRIES = 1000;
