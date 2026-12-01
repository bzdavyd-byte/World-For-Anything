import { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { CONTENT, LETTER_CATEGORIES } from '../content';
import { SEAL_COLORS } from '../worlds/letters/Drawer';
import { IconClose, IconDice, IconHeart } from './icons';
import type { Entry } from '../types';

/** Бумага для каждой категории писем: цвет, чернила, рисунок в уголке. */
interface Theme { paper: [string, string]; ink: string; rule: string; motif: string; stamp: string }
const THEMES: Theme[] = [
  { paper: ['#eef0f8', '#dde3f0'], ink: '#2c3556', rule: 'rgba(80,100,160,.22)', motif: 'rain', stamp: 'капля' },
  { paper: ['#f1ecf8', '#e1d8f0'], ink: '#38306a', rule: 'rgba(110,90,170,.22)', motif: 'moon', stamp: 'луна' },
  { paper: ['#fbeee4', '#f1d9c6'], ink: '#4a2f26', rule: 'rgba(170,110,80,.24)', motif: 'star', stamp: 'звезда' },
  { paper: ['#eaf1f9', '#d6e4f3'], ink: '#243a58', rule: 'rgba(80,120,170,.22)', motif: 'cloud', stamp: 'облако' },
  { paper: ['#f4e9f5', '#e6d3e9'], ink: '#4a2a58', rule: 'rgba(140,90,160,.22)', motif: 'sparkle', stamp: 'искра' },
  { paper: ['#fdf3dd', '#f4e1b8'], ink: '#4e3512', rule: 'rgba(190,140,60,.26)', motif: 'sun', stamp: 'солнце' },
  { paper: ['#fdecf0', '#f6d3dd'], ink: '#5a2a3c', rule: 'rgba(200,100,130,.24)', motif: 'heart', stamp: 'сердце' },
  { paper: ['#e9f4ef', '#d2e8df'], ink: '#244a3e', rule: 'rgba(80,150,120,.24)', motif: 'leaf', stamp: 'лист' },
  { paper: ['#f6eef2', '#ead9e2'], ink: '#4c2e42', rule: 'rgba(160,100,130,.22)', motif: 'flower', stamp: 'цветок' },
];

/** Номер письма внутри своей категории (совпадает с номером в ящике). */
function numberIn(entry: Entry) {
  return CONTENT.letters.filter((e) => e.category === entry.category).findIndex((e) => e.id === entry.id) + 1 || 1;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Рисунок-эмблема: углы письма и марка. */
export function Motif({ kind, color, size = 40 }: { kind: string; color: string; size?: number }) {
  const common = { fill: 'none', stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<string, JSX.Element> = {
    rain: <><path {...common} d="M12 28c-5 0-8-3-8-7s3-7 7-7c1-5 5-8 10-8 6 0 10 4 10 9 4 0 7 3 7 6s-3 7-7 7z" transform="translate(2 -3)" /><path {...common} d="M14 34l-2 5M22 34l-2 5M30 34l-2 5" /></>,
    moon: <path {...common} d="M30 8a15 15 0 1 0 6 26A13 13 0 0 1 30 8z" transform="translate(-2 1)" />,
    star: <path {...common} d="M20 5l4.6 10 10.4 1-7.9 7 2.4 10.4L20 28l-9.5 5.4 2.4-10.4-7.9-7 10.4-1z" />,
    cloud: <path {...common} d="M12 30c-5 0-8-3-8-7s3-7 7-7c1-5 5-8 10-8 6 0 10 4 10 9 4 0 7 3 7 6s-3 7-7 7z" transform="translate(0 -2)" />,
    sparkle: <><path {...common} d="M20 4v12M20 24v12M4 20h12M24 20h12" /><path {...common} d="M10 10l5 5M25 25l5 5M30 10l-5 5M15 25l-5 5" opacity=".6" /></>,
    sun: <><circle {...common} cx="20" cy="20" r="7" /><path {...common} d="M20 4v5M20 31v5M4 20h5M31 20h5M9 9l3.5 3.5M27.5 27.5L31 31M31 9l-3.5 3.5M12.5 27.5L9 31" /></>,
    heart: <path {...common} d="M20 34C6 24 6 12 14 10c3-.6 5 1 6 3 1-2 3-3.6 6-3 8 2 8 14-6 24z" />,
    leaf: <><path {...common} d="M8 32C6 16 18 6 34 6c0 16-8 28-24 26" /><path {...common} d="M8 32C16 24 22 18 28 12" /></>,
    flower: <><circle {...common} cx="20" cy="20" r="4" />{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} {...common} cx="20" cy="9.5" rx="4.2" ry="6" transform={`rotate(${a} 20 20)`} />)}</>,
  };
  return <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>{paths[kind] ?? paths.sparkle}</svg>;
}

/** Сургучная печать с сердцем. */
export function WaxSeal({ color, size = 64, broken = false }: { color: string; size?: number; broken?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id="wx" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".45" stopColor={color} />
          <stop offset="1" stopColor="#000" stopOpacity=".35" />
        </radialGradient>
      </defs>
      <path d="M32 4c5 0 7 3 12 4s9 5 10 10 3 8 2 13-3 8-6 12-7 6-12 7-8 3-13 2-9-3-13-7-6-8-7-13 1-8 3-12 5-9 10-11 9-5 14-5z" fill={color} />
      <path d="M32 4c5 0 7 3 12 4s9 5 10 10 3 8 2 13-3 8-6 12-7 6-12 7-8 3-13 2-9-3-13-7-6-8-7-13 1-8 3-12 5-9 10-11 9-5 14-5z" fill="url(#wx)" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth=".8" transform="translate(.6 .6)" />
      <path d="M32 44C21 36 20 28 25 25c3-1.6 5 .4 7 3 2-2.6 4-4.6 7-3 5 3 4 11-7 19z" fill="#000" fillOpacity=".22" transform="translate(.8 1)" />
      <path d="M32 44C21 36 20 28 25 25c3-1.6 5 .4 7 3 2-2.6 4-4.6 7-3 5 3 4 11-7 19z" fill={color} />
      <path d="M32 44C21 36 20 28 25 25c3-1.6 5 .4 7 3 2-2.6 4-4.6 7-3 5 3 4 11-7 19z" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth=".8" />
      {broken && <path d="M32 6l-3 12 5 8-4 10 3 14" stroke="#000" strokeOpacity=".4" strokeWidth="1.2" fill="none" />}
    </svg>
  );
}

/** Конверт: приближается, печать трескается, клапан раскрывается, письмо выезжает. */
export function Envelope({ onDone, entry }: { onDone: () => void; entry: Entry }) {
  const ci = Math.max(0, LETTER_CATEGORIES.indexOf(entry.category));
  const th = THEMES[ci % THEMES.length];
  const seal = SEAL_COLORS[ci % SEAL_COLORS.length];
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  const num = String(numberIn(entry));
  return (
    <motion.div
      className="envelope-anim"
      initial={{ scale: 0.45, y: 140, rotate: -9, opacity: 0 }}
      animate={{ scale: 1, y: 0, rotate: -1.5, opacity: 1 }}
      exit={{ opacity: 0, scale: 1.06, y: -20 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      style={{ width: 'min(360px, 88vw)', aspectRatio: '1.55', position: 'relative', filter: 'drop-shadow(0 24px 30px rgba(0,0,0,.5))', cursor: 'pointer' }}
      onClick={onDone}
      role="button"
      aria-label="Открыть письмо"
    >
      <svg viewBox="0 0 310 200" width="100%" height="100%" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="env-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={th.paper[0]} /><stop offset="1" stopColor={th.paper[1]} /></linearGradient>
          <linearGradient id="env-flap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={th.paper[1]} /><stop offset="1" stopColor={th.paper[0]} /></linearGradient>
          <filter id="env-paper"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3" /><feColorMatrix values="0 0 0 0 0.4  0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 .09 0" /></filter>
        </defs>
        {/* письмо внутри */}
        <motion.g initial={{ y: 0 }} animate={{ y: -78 }} transition={{ delay: 1.75, duration: 0.8, ease: 'easeOut' }}>
          <rect x="24" y="22" width="262" height="168" rx="4" fill="#fffaf2" stroke={th.rule} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="44" y={42 + i * 14} width={i === 3 ? 90 : 222} height="3" rx="1.5" fill={th.ink} opacity=".16" />)}
        </motion.g>
        {/* корпус */}
        <rect x="6" y="40" width="298" height="156" rx="7" fill="url(#env-body)" stroke={th.rule} strokeWidth="1.2" />
        <rect x="6" y="40" width="298" height="156" rx="7" filter="url(#env-paper)" />
        <path d="M6 196 L155 112 L304 196" fill="none" stroke={th.rule} strokeWidth="1.2" />
        <path d="M6 44 L130 132 M304 44 L180 132" stroke={th.rule} strokeWidth="1" opacity=".5" fill="none" />
        {/* марка и адрес */}
        <g transform="translate(244 150)">
          <rect width="38" height="30" rx="2" fill="#fffaf2" stroke={th.rule} strokeDasharray="2 2" />
          <g transform="translate(5 2) scale(.7)"><Motif kind={th.motif} color={seal} size={40} /></g>
        </g>
        <rect x="26" y="150" width="96" height="3" rx="1.5" fill={th.ink} opacity=".28" />
        <rect x="26" y="162" width="70" height="3" rx="1.5" fill={th.ink} opacity=".22" />
        <text x="26" y="185" fontSize="10" fill={th.ink} opacity=".45" fontFamily="Marck Script, serif">№ {num}</text>
        {/* клапан */}
        <motion.g style={{ transformOrigin: '155px 44px', transformBox: 'view-box' }} initial={{ rotateX: 0 }} animate={{ rotateX: 180 }} transition={{ delay: 1.15, duration: 0.55, ease: 'easeInOut' }}>
          <path d="M6 44 Q6 40 12 40 H298 Q304 40 304 44 L155 130 Z" fill="url(#env-flap)" stroke={th.rule} strokeWidth="1.2" />
        </motion.g>
        {/* печать: трескается и падает */}
        <motion.g
          style={{ transformOrigin: '155px 118px', transformBox: 'view-box' }}
          initial={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
          animate={{ opacity: [1, 1, 0], scale: [1, 1.12, 0.9], rotate: [0, 0, -18], y: [0, 0, 26] }}
          transition={{ delay: 0.85, duration: 0.7, times: [0, 0.4, 1] }}
        >
          <g transform="translate(131 94)"><WaxSeal color={seal} size={48} broken /></g>
        </motion.g>
      </svg>
    </motion.div>
  );
}

/** Само письмо: бумага категории, рукописный текст, печать внизу. */
export function LetterSheet({
  entry, fresh, total, fav, onFav, onAnother, onClose, children,
}: {
  entry: Entry; fresh: boolean; total: number; fav: boolean;
  onFav: () => void; onAnother: () => void; onClose: () => void; children: React.ReactNode;
}) {
  const ci = Math.max(0, LETTER_CATEGORIES.indexOf(entry.category));
  const th = THEMES[ci % THEMES.length];
  const seal = SEAL_COLORS[ci % SEAL_COLORS.length];
  const tilt = useMemo(() => (hash(entry.id) - 0.5) * 1.2, [entry.id]);
  const num = String(numberIn(entry));
  const style = {
    '--l-paper-a': th.paper[0], '--l-paper-b': th.paper[1], '--l-ink': th.ink, '--l-rule': th.rule, '--l-seal': seal,
  } as React.CSSProperties;
  return (
    <motion.article
      key="letter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reader-title"
      className="letter-sheet"
      style={{ ...style, pointerEvents: 'auto' }}
      initial={{ opacity: 0, y: 60, scale: 0.94, rotate: tilt * 3 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotate: tilt }}
      exit={{ opacity: 0, y: 24, scale: 0.97 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="ls-stamp" aria-hidden><Motif kind={th.motif} color={seal} size={34} /></div>
      <div className="ls-head">
        <span className="ls-num">Письмо № {num}</span>
        <span className="ls-cat">{entry.category}</span>
      </div>
      <h2 id="reader-title" className="ls-title">{entry.title}</h2>
      {entry.isPlaceholder && <div className="placeholder-badge">Заготовка: место для личных слов</div>}
      <div className="ls-body">{children}</div>
      <div className="ls-foot">
        <svg viewBox="0 0 160 24" className="ls-flourish" aria-hidden><path d="M2 14c18-12 30 8 48-2s26-8 40 2 30 6 68-2" fill="none" stroke={th.ink} strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" /></svg>
        <motion.div className="ls-seal" initial={{ scale: 1.6, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 0.9, type: 'spring', stiffness: 220, damping: 14 }}>
          <WaxSeal color={seal} size={54} />
        </motion.div>
      </div>
      {fresh && <div className="ls-new">Новое письмо · открыто {total} из 1000</div>}
      <div className="actions">
        <button className={`btn ${fav ? 'on' : ''}`} onClick={onFav} aria-pressed={fav}><IconHeart filled={fav} /> {fav ? 'В избранном' : 'В избранное'}</button>
        <button className="btn" onClick={onAnother}><IconDice /> Ещё одно</button>
        <button className="btn icon" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
      </div>
    </motion.article>
  );
}
