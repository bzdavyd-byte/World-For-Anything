import { motion } from 'framer-motion';
import { SPECIAL, dailyEntry } from '../../content';
import { reveal } from '../../lib/actions';
import type { SceneId, WorldId } from '../../types';
import { WORLD_META } from '../../types';

export interface IslandDef {
  id: WorldId | 'infinity';
  angle: number; // радианы вокруг центра
  height: number;
  radius: number;
  size: number;
}

export const ISLANDS: IslandDef[] = [
  { id: 'stars', angle: -Math.PI / 2, height: 1.4, radius: 7.2, size: 1.15 },
  { id: 'garden', angle: -Math.PI / 2 + (2 * Math.PI) / 5, height: -0.3, radius: 7.4, size: 1.2 },
  { id: 'museum', angle: -Math.PI / 2 + (4 * Math.PI) / 5, height: 0.7, radius: 7.0, size: 1.1 },
  { id: 'tree', angle: -Math.PI / 2 + (6 * Math.PI) / 5, height: -0.1, radius: 7.3, size: 1.25 },
  { id: 'letters', angle: -Math.PI / 2 + (8 * Math.PI) / 5, height: 0.9, radius: 7.1, size: 1.05 },
];
export const INFINITY_ISLAND: IslandDef = { id: 'infinity', angle: Math.PI / 2, height: 1.6, radius: 5.2, size: 1 };

export const islandName = (id: SceneId) => (id === 'infinity' ? 'Бесконечность' : id in WORLD_META ? WORLD_META[id as WorldId].name : '');

export function DailyCard() {
  const e = dailyEntry();
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 'calc(66px + var(--sat))', display: 'flex', justifyContent: 'center', zIndex: 21, pointerEvents: 'none' }}>
      <motion.button
        className="daily"
        style={{ position: 'static', transform: 'none', pointerEvents: 'auto' }}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2, duration: 0.8 }}
        onClick={() => reveal(e.id)}
        aria-label="Доброе послание дня"
        data-testid="daily"
      >
        <svg viewBox="0 0 30 30" aria-hidden>
          <circle cx="15" cy="15" r="13" fill="none" stroke="currentColor" strokeOpacity=".35" />
          <path d="M15 6l2 6.5 6.5 2.5-6.5 2-2 7-2-7-6.5-2 6.5-2.5z" fill="currentColor" />
        </svg>
        <span style={{ minWidth: 0 }}>
          <div className="t">{SPECIAL.dailyTitle}</div>
          <div className="p">{e.text}</div>
        </span>
      </motion.button>
    </div>
  );
}
