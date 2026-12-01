import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { SceneProps } from '../../scenes/WorldView';
import { MUSEUM_HALLS, SPECIAL } from '../../content';
import { PREFIX, useSave } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { EXHIBITS, KIND_LABEL, KIND_SIZE, type Exhibit } from './layout';
import { HallTabs } from './HallTabs';

const BASE = import.meta.env.BASE_URL;

function pal(h: number, k: number) {
  const c = [0, 1, 2].map((i) => Math.round(255 * (0.55 + 0.45 * Math.cos(6.2831 * ([0.95, 0.75, 0.85][i] * (h + k) + [0, 0.15, 0.3][i])))));
  return `rgb(${c.join(',')})`;
}

function Art({ ex, open }: { ex: Exhibit; open: boolean }) {
  const [w, h] = KIND_SIZE[ex.kind];
  const W = 100, H = (h / w) * 100;
  const id = ex.entry.id;
  if (open && ex.entry.optionalImage) {
    return <img src={`${BASE}${ex.entry.optionalImage.replace(/^\//, '')}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} loading="lazy" />;
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`s-${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={pal(ex.hue, 0.1)} />
          <stop offset="1" stopColor={pal(ex.hue, 0.45)} />
        </linearGradient>
      </defs>
      {ex.kind === 'letter' ? (
        <g>
          <rect width={W} height={H} fill="#faf0e1" />
          {Array.from({ length: 7 }, (_, i) => <rect key={i} x="15" y={H * 0.2 + i * H * 0.08} width={i === 6 ? 40 : 70} height="1.6" fill="#cdb9a2" />)}
          <circle cx={W / 2} cy={H * 0.86} r="7" fill="#a55a6f" />
        </g>
      ) : (
        <g>
          <rect width={W} height={H} fill={`url(#s-${id})`} />
          <circle cx={30 + ex.hue * 40} cy={H * 0.32} r={H * 0.12} fill="#fff6e8" opacity=".9" />
          <path d={`M0 ${H * 0.68} Q ${W * 0.3} ${H * (0.5 + ex.hue * 0.1)} ${W * 0.6} ${H * 0.66} T ${W} ${H * 0.6} V ${H} H 0Z`} fill={pal(ex.hue, 0.7)} opacity=".7" />
          <path d={`M0 ${H * 0.8} Q ${W * 0.4} ${H * 0.7} ${W} ${H * 0.82} V ${H} H 0Z`} fill={pal(ex.hue, 0.9)} opacity=".6" />
        </g>
      )}
      {!open && <rect width={W} height={H} fill="#2b2448" opacity=".86" className="veil-shimmer" />}
      {!open && <path d={`M${W / 2} ${H / 2 - 7} l2.4 4.6 5 .8-3.6 3.5.9 5-4.7-2.4-4.7 2.4.9-5-3.6-3.5 5-.8z`} fill="#EBCB91" opacity=".7" />}
    </svg>
  );
}

/** Лёгкая версия музея: залы-вкладки и стена с рамами (обычный DOM — доступно с клавиатуры). */
export default function Museum2D({ reduced }: SceneProps) {
  const data = useSave();
  const [hall, setHall] = useState(0);
  const [pulse, setPulse] = useState<string | null>(null);
  const openedSet = useMemo(() => new Set(data.opened.filter((id) => id.startsWith(PREFIX.museum))), [data.opened]);
  const list = EXHIBITS.filter((e) => e.hall === hall);
  const wallRef = useRef<HTMLDivElement>(null);
  const open = (ex: Exhibit) => {
    setPulse(ex.entry.id);
    reveal(ex.entry.id, reduced ? 0 : 450);
  };
  useFocusRequest(PREFIX.museum, (id) => {
    const ex = EXHIBITS.find((e) => e.entry.id === id);
    if (!ex) return;
    setHall(ex.hall);
    setTimeout(() => open(ex), 200);
  });
  useEffect(() => {
    wallRef.current?.scrollTo({ top: 0 });
  }, [hall]);
  const swipe = useRef(0);
  return (
    <div
      className="flat museum2d"
      data-testid="museum-2d"
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => {
        const dx = e.clientX - swipe.current;
        if (Math.abs(dx) > 80) setHall((h) => (h + (dx < 0 ? 1 : 5)) % 6);
      }}
    >
      <div className="museum-wall" ref={wallRef}>
        <motion.div key={hall} className="museum-grid" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}>
          <div className="museum-hall-title">
            <div className="eyebrow">Зал {hall + 1} из 6</div>
            <div className="title-l">{MUSEUM_HALLS[hall]}</div>
            {hall === 5 && (
              <button className="egg-frame" onClick={() => egg('frame', SPECIAL.eggs.frame)} aria-label="Пустая рамка" />
            )}
          </div>
          {list.map((ex) => {
            const o = openedSet.has(ex.entry.id);
            const [w, h] = KIND_SIZE[ex.kind];
            return (
              <button
                key={ex.entry.id}
                className={`exhibit k-${ex.kind} ${o ? 'open' : ''} ${pulse === ex.entry.id ? 'pulse' : ''}`}
                onClick={() => open(ex)}
                aria-label={`${KIND_LABEL[ex.kind]}: ${o ? ex.entry.title : 'ещё не открыт'}`}
                style={{ aspectRatio: `${w} / ${h}` }}
              >
                <span className="frame-inner"><Art ex={ex} open={o} /></span>
                {o && <span className="plaque">{ex.entry.title}</span>}
              </button>
            );
          })}
        </motion.div>
      </div>
      <HallTabs hall={hall} setHall={setHall} count={list.filter((e) => openedSet.has(e.entry.id)).length} />
    </div>
  );
}
