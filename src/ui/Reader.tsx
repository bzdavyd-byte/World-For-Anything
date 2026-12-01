import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ENTRY_BY_ID } from '../content';
import { store, useSave, randomUnread } from '../lib/store';
import { ui, useUI } from '../lib/ui';
import { WORLD_META } from '../types';
import { IconClose, IconHeart, IconDice, Ornament } from './icons';

const BASE = import.meta.env.BASE_URL;

function fmtDate(d: string | null) {
  if (!d) return null;
  const t = new Date(d);
  if (isNaN(t.getTime())) return d;
  return t.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Текст проявляется по словам. */
function RevealText({ text, slow }: { text: string; slow?: boolean }) {
  const reduced = useSave().settings.reducedMotion;
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  if (reduced) return <p className="prose">{text}</p>;
  const step = Math.min(slow ? 0.06 : 0.035, (slow ? 4.5 : 2.2) / Math.max(1, words.length));
  return (
    <p className="prose" aria-label={text}>
      {words.map((w, i) =>
        /\s+/.test(w) ? (
          w
        ) : (
          <motion.span
            key={i}
            aria-hidden
            initial={{ opacity: 0, filter: 'blur(6px)', y: 4 }}
            animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
            transition={{ delay: (slow ? 0.2 : 0.15) + i * step, duration: 0.6 }}
            style={{ display: 'inline-block' }}
          >
            {w}
          </motion.span>
        ),
      )}
    </p>
  );
}

/** Анимация конверта: приближение → печать → письмо выходит наружу. */
function Envelope({ onDone, color }: { onDone: () => void; color: string }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2300);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <motion.div
      className="envelope-anim"
      initial={{ scale: 0.4, y: 120, rotate: -8, opacity: 0 }}
      animate={{ scale: 1, y: 0, rotate: 0, opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      style={{ width: 'min(340px, 86vw)', aspectRatio: '1.55', position: 'relative' }}
      onClick={onDone}
    >
      <svg viewBox="0 0 310 200" width="100%" height="100%" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="envg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbefe4" />
            <stop offset="1" stopColor="#ead7c6" />
          </linearGradient>
        </defs>
        {/* письмо выезжает */}
        <motion.rect
          x="22" y="18" width="266" height="170" rx="6" fill="#fffaf4" stroke="#d8c3ad"
          initial={{ y: 18 }} animate={{ y: -90 }} transition={{ delay: 1.35, duration: 0.8, ease: 'easeOut' }}
        />
        <rect x="6" y="40" width="298" height="156" rx="8" fill="url(#envg)" stroke="#cdb59c" />
        <path d="M6 196 155 110 304 196" fill="none" stroke="#cdb59c" />
        {/* клапан */}
        <motion.path
          d="M6 44 155 128 304 44 Z" fill="#f3e3d3" stroke="#cdb59c"
          style={{ transformOrigin: '155px 44px', transformBox: 'view-box' }}
          initial={{ rotateX: 0 }} animate={{ rotateX: 180 }} transition={{ delay: 1.0, duration: 0.5 }}
        />
        {/* печать: две половинки расходятся */}
        <motion.g initial={{ x: 0, rotate: 0, opacity: 1 }} animate={{ x: -22, rotate: -25, opacity: 0 }} transition={{ delay: 0.75, duration: 0.5 }} style={{ transformOrigin: '155px 120px' }}>
          <path d="M155 100a20 20 0 0 0 0 40 l-4-10 5-6-5-6 5-7z" fill={color} />
        </motion.g>
        <motion.g initial={{ x: 0, rotate: 0, opacity: 1 }} animate={{ x: 22, rotate: 25, opacity: 0 }} transition={{ delay: 0.75, duration: 0.5 }} style={{ transformOrigin: '155px 120px' }}>
          <path d="M155 100a20 20 0 0 1 0 40 l-4-10 5-6-5-6 5-7z" fill={color} />
          <path d="M160 112l3 5 5 1-4 3 1 5-5-3-4 3 1-5-3-3 5-1z" fill="rgba(255,255,255,.55)" />
        </motion.g>
      </svg>
    </motion.div>
  );
}

export default function Reader() {
  const u = useUI();
  const data = useSave();
  const entry = u.reading ? ENTRY_BY_ID.get(u.reading) : undefined;
  const [stage, setStage] = useState<'envelope' | 'letter'>('letter');

  useEffect(() => {
    if (!entry) return;
    setStage(entry.world === 'letters' && !data.settings.reducedMotion ? 'envelope' : 'letter');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ui.get().reading) ui.closeReader();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!entry) return null;
  const paper = entry.world === 'letters' || entry.world === 'tree';
  const fav = data.favorites.includes(entry.id);
  const meta = WORLD_META[entry.world];
  const date = fmtDate(entry.optionalDate);
  const another = () => {
    const next = randomUnread(entry.world);
    ui.closeReader();
    if (next) setTimeout(() => ui.focus(next.id), 250);
    else ui.toast('В этом мире все мысли уже открыты');
  };

  return (
    <>
      <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => ui.closeReader()} />
      <div className="reader-wrap" style={{ zIndex: 45, pointerEvents: 'none' }}>
        <AnimatePresence mode="wait">
          {stage === 'envelope' ? (
            <div key="env" style={{ pointerEvents: 'auto' }}>
              <Envelope onDone={() => setStage('letter')} color="#a55a6f" />
            </div>
          ) : (
            <motion.article
              key="card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reader-title"
              className={`reader ${paper ? 'paper' : ''}`}
              style={{ pointerEvents: 'auto' }}
              initial={{ opacity: 0, y: 30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <Ornament />
              {entry.isPlaceholder && <div className="placeholder-badge">Заготовка — место для личных слов</div>}
              <div className="eyebrow">{meta.name} · {entry.category}</div>
              <h2 id="reader-title" className="title-m" style={{ marginTop: 6 }}>{entry.title}</h2>
              {date && <div className="meta">{date}</div>}
              {entry.optionalImage && <img className="photo" src={`${BASE}${entry.optionalImage.replace(/^\//, '')}`} alt="" loading="lazy" />}
              <RevealText text={entry.text} slow={entry.world === 'letters'} />
              {u.readingFresh && <div className="meta" style={{ marginTop: -10, marginBottom: 14 }}>Новая мысль · {data.opened.length} из 1000</div>}
              <div className="actions">
                <button className={`btn ${fav ? 'on' : ''}`} onClick={() => store.toggleFavorite(entry.id)} aria-pressed={fav}>
                  <IconHeart filled={fav} /> {fav ? 'В избранном' : 'В избранное'}
                </button>
                <button className="btn" onClick={another}><IconDice /> Ещё одну</button>
                <button className="btn icon" onClick={() => ui.closeReader()} aria-label="Закрыть"><IconClose /></button>
              </div>
            </motion.article>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
