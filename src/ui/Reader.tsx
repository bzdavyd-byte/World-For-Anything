import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ENTRY_BY_ID } from '../content';
import { store, useSave, randomUnread } from '../lib/store';
import { ui, useUI } from '../lib/ui';
import { WORLD_META } from '../types';
import { IconClose, IconHeart, IconDice, Ornament } from './icons';
import { Envelope, LetterSheet } from './LetterSheet';

const BASE = import.meta.env.BASE_URL;

function fmtDate(d: string | null) {
  if (!d) return null;
  const t = new Date(d);
  if (isNaN(t.getTime())) return d;
  return t.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Текст проявляется по словам. */
function RevealText({ text, slow, cls = 'prose' }: { text: string; slow?: boolean; cls?: string }) {
  const reduced = useSave().settings.reducedMotion;
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  if (reduced) return <p className={cls}>{text}</p>;
  const step = Math.min(slow ? 0.06 : 0.035, (slow ? 4.5 : 2.2) / Math.max(1, words.length));
  return (
    <p className={cls} aria-label={text}>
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
              <Envelope onDone={() => setStage('letter')} entry={entry} />
            </div>
          ) : entry.world === 'letters' ? (
            <LetterSheet key="letter" entry={entry} fresh={u.readingFresh} total={data.opened.length} fav={fav} onFav={() => store.toggleFavorite(entry.id)} onAnother={another} onClose={() => ui.closeReader()}>
              <RevealText text={entry.text} slow cls="ls-text" />
            </LetterSheet>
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
              <RevealText text={entry.text} slow={false} />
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
