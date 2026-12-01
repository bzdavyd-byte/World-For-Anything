import { motion } from 'framer-motion';
import { CONTENT } from '../../content';
import { useSave } from '../../lib/store';
import { reveal } from '../../lib/actions';
import { IconClose } from '../../ui/icons';

export const SEAL_COLORS = ['#a55a6f', '#7d6bb0', '#b0705a', '#5f7fb0', '#8a5aa5', '#c08a3e', '#c0607a', '#5a9a86', '#9a6a8a'];

/** Ящик стола с конвертами одной категории. */
export function LetterDrawer({ cat, index, onClose }: { cat: string; index: number; onClose: () => void }) {
  const data = useSave();
  const list = CONTENT.letters.filter((e) => e.category === cat);
  const opened = list.filter((e) => data.opened.includes(e.id)).length;
  return (
    <>
      <motion.div className="veil" style={{ zIndex: 30 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <div className="sheet-holder" style={{ zIndex: 31 }}>
        <motion.section className="sheet drawer" role="dialog" aria-modal="true" aria-label={cat} initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 60 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          <div className="grabber" />
          <div className="sheet-head">
            <div style={{ flex: 1 }}>
              <div className="eyebrow">Письма · {opened} из {list.length} прочитано</div>
              <h2 className="title-m">{cat}</h2>
            </div>
            <button className="btn icon ghost" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
          </div>
          <div className="sheet-body">
            <div className="envelopes">
              {list.map((e, i) => {
                const o = data.opened.includes(e.id);
                return (
                  <button key={e.id} className={`env ${o ? 'open' : ''}`} onClick={() => { onClose(); setTimeout(() => reveal(e.id), 220); }} aria-label={`${e.title}${o ? ', прочитано' : ''}`} data-testid="envelope">
                    <svg viewBox="0 0 80 54" aria-hidden>
                      <rect x="1" y="1" width="78" height="52" rx="4" fill={o ? '#efe2d2' : '#fbefe4'} stroke="#cdb59c" />
                      <path d={o ? 'M1 4 L40 -14 L79 4' : 'M1 4 L40 30 L79 4'} fill="none" stroke="#cdb59c" />
                      {!o && <circle cx="40" cy="30" r="7" fill={SEAL_COLORS[index % SEAL_COLORS.length]} />}
                      {o && <path d="M14 22h52M14 30h40M14 38h46" stroke="#cdb59c" strokeWidth="1.4" />}
                    </svg>
                    <span>{i + 1}{e.isPlaceholder ? ' ✎' : ''}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.section>
      </div>
    </>
  );
}
