import { useState } from 'react';
import { motion } from 'framer-motion';
import type { SceneProps } from '../../scenes/WorldView';
import { finalAvailable, useSave, worldProgress } from '../../lib/store';
import { go } from '../../lib/ui';
import { audio } from '../../lib/audio';
import { IslandArt, StarField, SvgDefs, useSize } from '../flat2d';
import { DailyCard, INFINITY_ISLAND, ISLANDS, islandName } from './common';

export default function Map2D(_: SceneProps) {
  const { w, h } = useSize();
  const data = useSave();
  const unlocked = finalAvailable(data);
  const [hot, setHot] = useState<string | null>(null);
  const portrait = h > w;
  const cx = w / 2;
  const cy = h * (portrait ? 0.56 : 0.55);
  const rx = portrait ? w * 0.33 : Math.min(w * 0.3, 420);
  const ry = portrait ? h * 0.25 : h * 0.27;
  const size = Math.max(96, Math.min(Math.min(w, h) * (portrait ? 0.3 : 0.24), 210));
  const pos = ISLANDS.map((d) => ({ d, x: cx + Math.cos(d.angle) * rx, y: cy + Math.sin(d.angle) * ry * 0.95 }));
  const all = unlocked ? [...pos, { d: INFINITY_ISLAND, x: cx, y: cy + ry * 0.62 }] : pos;

  return (
    <div className="flat map2d" data-testid="map-2d">
      <svg className="scene" viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <SvgDefs />
        <defs>
          <radialGradient id="m-sky" cx="50%" cy="35%" r="80%">
            <stop offset="0" stopColor="#2e2459" />
            <stop offset=".55" stopColor="#191338" />
            <stop offset="1" stopColor="#0d0a22" />
          </radialGradient>
          <radialGradient id="m-gal" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ffe8d0" stopOpacity=".7" />
            <stop offset=".25" stopColor="#F5B8D2" stopOpacity=".35" />
            <stop offset=".6" stopColor="#B8A1E3" stopOpacity=".15" />
            <stop offset="1" stopColor="#B8A1E3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={w} height={h} fill="url(#m-sky)" />
        <ellipse cx={w * 0.62} cy={h * 0.18} rx={w * 0.4} ry={h * 0.12} fill="url(#m-gal)" transform={`rotate(-14 ${w * 0.62} ${h * 0.18})`} />
        <StarField w={w} h={h} count={portrait ? 140 : 220} seed={4} />
        {/* дорожки */}
        {pos.map((p, i) => {
          const q = pos[(i + 1) % pos.length];
          const mx = (p.x + q.x) / 2 + (((p.x + q.x) / 2 - cx) * 0.18);
          const my = (p.y + q.y) / 2 + (((p.y + q.y) / 2 - cy) * 0.18) - 10;
          return (
            <g key={i}>
              <path d={`M${p.x} ${p.y} Q${mx} ${my} ${q.x} ${q.y}`} stroke="#EBCB91" strokeOpacity=".25" strokeWidth="6" fill="none" filter="url(#f-soft)" />
              <path d={`M${p.x} ${p.y} Q${mx} ${my} ${q.x} ${q.y}`} stroke="#ffe6c4" strokeOpacity=".8" strokeWidth="1.5" fill="none" strokeDasharray="2 7" className="flow" />
              <path d={`M${p.x} ${p.y} L${cx} ${cy}`} stroke="#B8A1E3" strokeOpacity=".22" strokeWidth="1" fill="none" />
            </g>
          );
        })}
        {/* центральное сияние */}
        <circle cx={cx} cy={cy} r={size * 0.9} fill="url(#g-glow)" opacity=".25" className="breathe" />
        <circle cx={cx} cy={cy} r={size * 0.35} fill="url(#g-glow)" opacity=".7" />
        <circle cx={cx} cy={cy} r={size * 0.09} fill="#fff6ea" />
        <ellipse cx={cx} cy={cy} rx={size * 0.3} ry={size * 0.09} fill="none" stroke="#EBCB91" strokeOpacity=".6" />
      </svg>
      {all.map(({ d, x, y }, i) => {
        const p = d.id === 'infinity' ? null : worldProgress(data, d.id);
        const s = d.id === 'infinity' ? size * 0.8 : size;
        return (
          <motion.button
            key={d.id}
            className="island2d"
            data-testid={`island-${d.id}`}
            aria-label={`${islandName(d.id)}${p ? `, открыто ${p.opened} из ${p.total}` : ''}`}
            onClick={() => { audio.chime('soft'); go(d.id); }}
            onMouseEnter={() => setHot(d.id)}
            onMouseLeave={() => setHot(null)}
            onFocus={() => setHot(d.id)}
            onBlur={() => setHot(null)}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: [0, -6, 0] }}
            transition={{ opacity: { delay: 0.2 + i * 0.12, duration: 0.8 }, y: { duration: 5 + i * 0.4, repeat: Infinity, ease: 'easeInOut', delay: i * 0.3 } }}
            style={{ position: 'absolute', left: x - s / 2, top: y - s * 0.55, width: s, height: s * 0.95, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
          >
            <svg viewBox="0 0 200 190" width="100%" height="100%" style={{ overflow: 'visible', filter: hot === d.id ? 'drop-shadow(0 0 14px rgba(235,203,145,.55)) brightness(1.15)' : 'none', transition: 'filter .3s' }}>
              <SvgDefs />
              <IslandArt id={d.id} />
            </svg>
            <span className="island-label" style={{ position: 'absolute', left: '50%', top: '86%', opacity: 1, transform: `translate(-50%, 0) ${hot === d.id ? 'scale(1.08)' : ''}`, transition: 'transform .3s' }}>
              <span className="n" style={hot === d.id ? { color: 'var(--gold)' } : undefined}>{islandName(d.id)}</span>
              <span className="p">{p ? `${p.opened} / ${p.total}` : 'открыто'}</span>
            </span>
          </motion.button>
        );
      })}
      <DailyCard />
    </div>
  );
}
