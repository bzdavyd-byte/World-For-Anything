/* Общие элементы лёгкой 2D-версии: звёздный фон, иллюстрации островов, хук размеров. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { rng } from '../lib/rng';

export function useSize(): { w: number; h: number } {
  const [s, set] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const f = () => set({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return s;
}

export function StarField({ w, h, count = 160, seed = 1, colors = ['#FFF1F5', '#D6E5FF', '#EBCB91'] }: { w: number; h: number; count?: number; seed?: number; colors?: string[] }) {
  const stars = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, (_, i) => ({ x: r() * w, y: r() * h, r: r() * 1.3 + 0.3, c: colors[i % colors.length], d: (r() * 4).toFixed(2), g: i % 3 }));
  }, [w, h, count, seed, colors]);
  return (
    <g>
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} className={`tw tw${s.g}`} style={{ animationDelay: `${s.d}s` }} />
      ))}
    </g>
  );
}

export function SvgDefs() {
  return (
    <defs>
      <radialGradient id="g-glow">
        <stop offset="0" stopColor="#fff" stopOpacity="1" />
        <stop offset=".3" stopColor="#fff" stopOpacity=".45" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="g-rock" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#6d5a8e" />
        <stop offset="1" stopColor="#1e1736" />
      </linearGradient>
      <linearGradient id="g-grass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a6d9bd" />
        <stop offset="1" stopColor="#6f9f8c" />
      </linearGradient>
      <linearGradient id="g-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe8bf" />
        <stop offset="1" stopColor="#c9a061" />
      </linearGradient>
      <filter id="f-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </defs>
  );
}

/** Основание парящего острова (200×200, центр верхней поверхности в 100,100). */
export function Rock2D({ seed = 1, grass = 'url(#g-grass)' }: { seed?: number; grass?: string }) {
  const d = useMemo(() => {
    const r = rng(seed);
    const pts: string[] = ['M18 100'];
    const n = 9;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = 18 + t * 164;
      const depth = Math.sin(t * Math.PI) * (60 + r() * 25) + 8;
      pts.push(`L${x.toFixed(1)} ${(100 + depth + (r() - 0.5) * 12).toFixed(1)}`);
    }
    pts.push('L182 100 Z');
    return pts.join(' ');
  }, [seed]);
  return (
    <g>
      <path d={d} fill="url(#g-rock)" />
      <path d={d} fill="none" stroke="rgba(214,229,255,.18)" />
      <ellipse cx="100" cy="100" rx="84" ry="16" fill={grass} />
      <ellipse cx="100" cy="97" rx="78" ry="11" fill="rgba(255,255,255,.08)" />
    </g>
  );
}

export function IslandArt({ id }: { id: string }): ReactNode {
  switch (id) {
    case 'stars':
      return (
        <g>
          <Rock2D seed={3} grass="#8a86c4" />
          {[[100, 30, 70, '#D6E5FF'], [78, 62, 38, '#B8A1E3'], [122, 58, 42, '#F5B8D2'], [60, 80, 22, '#FFF1F5'], [140, 82, 20, '#D6E5FF']].map(([x, y, hh, c], i) => (
            <path key={i} d={`M${x} ${y} l${(hh as number) * 0.18} ${(hh as number) * 0.55} l-${(hh as number) * 0.18} ${(hh as number) * 0.45} l-${(hh as number) * 0.18} -${(hh as number) * 0.45}z`} fill={c as string} opacity=".9" />
          ))}
          <circle cx="100" cy="60" r="30" fill="url(#g-glow)" opacity=".35" />
        </g>
      );
    case 'garden':
      return (
        <g>
          <Rock2D seed={5} />
          {Array.from({ length: 16 }, (_, i) => {
            const x = 30 + ((i * 37) % 140);
            const y = 90 + ((i * 13) % 14);
            const c = ['#F5B8D2', '#FFF1F5', '#B8A1E3', '#EBCB91'][i % 4];
            return <circle key={i} cx={x} cy={y - 6} r={4 + (i % 3)} fill={c} />;
          })}
          <rect x="48" y="52" width="3" height="44" fill="#3a2e4f" />
          <circle cx="49.5" cy="50" r="6" fill="#ffd9a0" />
          <circle cx="49.5" cy="50" r="18" fill="url(#g-glow)" opacity=".5" />
        </g>
      );
    case 'museum':
      return (
        <g>
          <Rock2D seed={7} grass="#a8b9a2" />
          <rect x="52" y="86" width="96" height="10" fill="#e9dfe9" />
          {[60, 78, 96, 114, 132].map((x) => <rect key={x} x={x} y="52" width="7" height="36" fill="#fff1f5" />)}
          <rect x="48" y="46" width="104" height="8" fill="url(#g-gold)" />
          <path d="M50 46 L100 22 L150 46Z" fill="url(#g-gold)" />
          <rect x="88" y="60" width="24" height="26" fill="#ffd9a0" opacity=".7" />
        </g>
      );
    case 'tree':
      return (
        <g>
          <Rock2D seed={9} />
          <path d="M96 98 C94 70 92 60 84 48 M100 98 C102 70 108 58 118 46 M98 80 C90 70 76 66 66 62" stroke="#5c4466" strokeWidth="7" strokeLinecap="round" fill="none" />
          {[[78, 40, 26], [112, 36, 28], [96, 24, 26], [64, 56, 18], [130, 54, 18]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill={['#f2a7c3', '#f6c3d7', '#e994b5'][i % 3]} />
          ))}
          {[[80, 30], [104, 20], [120, 44], [70, 52], [94, 42]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#fff6d8" />)}
        </g>
      );
    case 'letters':
      return (
        <g>
          <Rock2D seed={11} />
          <rect x="66" y="58" width="68" height="38" fill="#a77f6b" />
          <path d="M60 60 L100 30 L140 60Z" fill="#6c4f7e" />
          <rect x="118" y="34" width="9" height="18" fill="#5a4357" />
          <rect x="74" y="66" width="14" height="14" fill="#ffd38a" />
          <rect x="112" y="66" width="14" height="14" fill="#ffd38a" />
          <rect x="93" y="72" width="14" height="24" fill="#5a4357" />
          <circle cx="100" cy="72" r="40" fill="url(#g-glow)" opacity=".18" />
        </g>
      );
    case 'infinity':
      return (
        <g>
          <circle cx="100" cy="80" r="60" fill="url(#g-glow)" opacity=".5" />
          <path d="M100 80 C120 50 160 50 160 80 C160 110 120 110 100 80 C80 50 40 50 40 80 C40 110 80 110 100 80Z" fill="none" stroke="#ffe3b0" strokeWidth="6" />
        </g>
      );
    default:
      return null;
  }
}
