import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, LETTER_CATEGORIES, SPECIAL } from '../../content';
import { PREFIX, useSave } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { rng } from '../../lib/rng';
import { LetterDrawer, SEAL_COLORS } from './Drawer';
import { useSize } from '../flat2d';

export const STACK_POS: [number, number][] = [
  [330, 610], [500, 595], [670, 610],
  [345, 695], [500, 690], [655, 695],
  [330, 780], [500, 785], [670, 780],
];

export function Stack({ i, n }: { i: number; n: number }) {
  return (
    <svg width="62" height="46" viewBox="0 0 62 46" aria-hidden>
      {Array.from({ length: Math.min(4, 1 + Math.ceil(n / 5)) }, (_, k) => (
        <g key={k} transform={`translate(${4 + k * 1.5} ${14 - k * 3.5}) rotate(${(k % 2 ? 3 : -4) + i})`}>
          <rect width="50" height="30" rx="3" fill={k % 2 ? '#f3e3d3' : '#fbefe4'} stroke="#cdb59c" />
          <path d="M0 2 L25 18 L50 2" fill="none" stroke="#cdb59c" />
        </g>
      ))}
      <circle cx="31" cy="24" r="5.5" fill={SEAL_COLORS[i]} />
    </svg>
  );
}

/** Лёгкая версия Дома писем: SVG-комната, дождь за окном, Локи на подоконнике, стопки писем. */
export default function Letters2D(_: SceneProps) {
  const data = useSave();
  const [cat, setCat] = useState<number | null>(null);
  const { w, h } = useSize();
  const sc = Math.max(w / 1000, h / 1000);
  const ox = (w - 1000 * sc) / 2, oy = (h - 1000 * sc) / 2;
  useFocusRequest(PREFIX.letters, (id) => reveal(id));
  const drops = useMemo(() => {
    const r = rng(12);
    return Array.from({ length: 70 }, () => ({ x: 300 + r() * 400, y: r() * 400, l: 10 + r() * 16, d: (r() * 1.2).toFixed(2), s: (0.6 + r() * 0.5).toFixed(2) }));
  }, []);
  const remaining = (c: string) => CONTENT.letters.filter((e) => e.category === c && !data.opened.includes(e.id)).length;
  return (
    <div className="flat" data-testid="letters-2d">
      <svg className="scene" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <linearGradient id="l-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a2d5e" />
            <stop offset="1" stopColor="#5b4683" />
          </linearGradient>
          <linearGradient id="l-night" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d1846" />
            <stop offset="1" stopColor="#5d4d8f" />
          </linearGradient>
          <radialGradient id="l-candle">
            <stop offset="0" stopColor="#ffd9a0" stopOpacity=".55" />
            <stop offset="1" stopColor="#ffd9a0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="l-desk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7a5640" />
            <stop offset="1" stopColor="#4a3226" />
          </linearGradient>
          <clipPath id="l-win"><path d="M330 520 V250 Q330 170 500 150 Q670 170 670 250 V520Z" /></clipPath>
        </defs>
        <rect width="1000" height="1000" fill="url(#l-wall)" />
        {/* полки по бокам */}
        {[160, 840].map((x) => (
          <g key={x}>
            {[260, 380, 500].map((y, k) => (
              <g key={y}>
                <rect x={x - 90} y={y} width="180" height="10" fill="#4a3226" />
                {Array.from({ length: 9 }, (_, j) => (
                  <rect key={j} x={x - 82 + j * 19} y={y - 50 + ((j * 7 + k) % 3) * 6} width="15" height={50 - ((j * 7 + k) % 3) * 6} fill={['#8a5a7a', '#5a6a9a', '#b07a5a', '#6a8a7a', '#9a6a8a'][(j + k) % 5]} rx="1.5" />
                ))}
              </g>
            ))}
          </g>
        ))}
        {/* окно */}
        <g clipPath="url(#l-win)">
          <rect x="300" y="140" width="400" height="400" fill="url(#l-night)" />
          <circle cx="560" cy="250" r="46" fill="#fff6e6" />
          <circle cx="585" cy="236" r="44" fill="#2a2257" />
          {Array.from({ length: 24 }, (_, k) => <circle key={k} cx={340 + ((k * 73) % 320)} cy={170 + ((k * 41) % 200)} r={k % 4 ? 1 : 1.8} fill="#fff1f5" className={`tw tw${k % 3}`} />)}
          <path d="M300 470 L360 420 L420 450 L470 400 L540 445 L600 410 L700 460 V540 H300Z" fill="#2c2550" />
          {drops.map((d, k) => (
            <line key={k} x1={d.x} y1={d.y} x2={d.x - 4} y2={d.y + d.l} stroke="#cfe0ff" strokeOpacity=".45" strokeWidth="1.2" className="rain" style={{ animationDelay: `-${d.d}s`, animationDuration: `${d.s}s` }} />
          ))}
        </g>
        <path d="M330 520 V250 Q330 170 500 150 Q670 170 670 250 V520Z" fill="none" stroke="#6b4c3a" strokeWidth="14" />
        <path d="M500 150 V520 M330 340 H670" stroke="#6b4c3a" strokeWidth="8" />
        <rect x="300" y="515" width="400" height="18" rx="3" fill="#6b4c3a" />
        {/* Локи на подоконнике (пасхалка) */}
        <g className="hit" onClick={() => egg('cat', SPECIAL.eggs.cat)} role="button" aria-label="Кот на подоконнике" transform="translate(395 470)">
          <ellipse cx="20" cy="38" rx="26" ry="12" fill="#1d1730" />
          <circle cx="20" cy="14" r="14" fill="#1d1730" />
          <path d="M8 6 L6 -8 L16 2Z M32 6 L34 -8 L24 2Z" fill="#1d1730" />
          <path d="M44 40 Q60 36 56 18" stroke="#1d1730" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="15" cy="13" r="2" fill="#b8e0d2" className="tw" />
          <circle cx="25" cy="13" r="2" fill="#b8e0d2" className="tw" />
        </g>
        {/* стол */}
        <path d="M120 560 H880 L940 1000 H60Z" fill="url(#l-desk)" />
        <rect x="120" y="552" width="760" height="14" fill="#8a6650" />
        {/* свечи */}
        {[[230, 520], [770, 520]].map(([x, y], k) => (
          <g key={k}>
            <circle cx={x} cy={y - 30} r="90" fill="url(#l-candle)" className="breathe" />
            <rect x={x - 12} y={y} width="24" height="44" rx="3" fill="#f6e7c8" />
            <path d={`M${x} ${y - 26} q10 14 0 24 q-10 -10 0 -24Z`} fill="#ffcf6b" className="flame" />
          </g>
        ))}
        {/* перо и чернильница */}
        <g transform="translate(820 600) rotate(-25)">
          <rect x="-14" y="0" width="28" height="26" rx="5" fill="#2a2240" />
          <path d="M0 0 Q 26 -60 10 -110 Q -6 -60 0 0Z" fill="#e9e3f2" opacity=".9" />
        </g>
      </svg>
      {LETTER_CATEGORIES.map((c, i) => {
        const [x, y] = STACK_POS[i];
        return (
          <button key={c} className="stack-btn" style={{ left: ox + x * sc, top: oy + y * sc }} onClick={() => setCat(i)} data-testid={`stack-${i}`}>
            <Stack i={i} n={remaining(c)} />
            <span className="lbl">{c.replace(/^Когда /, '')}</span>
          </button>
        );
      })}
      <AnimatePresence>{cat !== null && <LetterDrawer key="d" cat={LETTER_CATEGORIES[cat]} index={cat} onClose={() => setCat(null)} />}</AnimatePresence>
      <div className="hint">Выбери стопку писем</div>
    </div>
  );
}
