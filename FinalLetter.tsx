import { motion } from 'framer-motion';
import { SPECIAL } from '../../content';
import { go } from '../../lib/ui';
import { Ornament } from '../../ui/icons';

/** Финальное письмо. Текст редактируется в src/content/special.json. */
export function FinalLetter({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="final-wrap" data-testid="final-letter">
      <motion.article className="reader final" initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}>
        <Ornament />
        <div className="eyebrow">Тысяча первая мысль</div>
        <h2 className="title-l" style={{ margin: '6px 0 14px' }}>{SPECIAL.finalTitle}</h2>
        <motion.p className="prose" style={{ fontStyle: 'italic' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 1.4 }}>
          {SPECIAL.finalOpening}
        </motion.p>
        {SPECIAL.finalLetter.map((p, i) => (
          <motion.p key={i} className="prose" style={{ fontSize: 'clamp(18px, 4.2vw, 21px)', textAlign: 'left' }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.4 + i * 1.6, duration: 1.2 }}>
            {p}
          </motion.p>
        ))}
        <motion.p className="prose" style={{ textAlign: 'right', color: 'var(--gold)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.6 + SPECIAL.finalLetter.length * 1.6, duration: 1.2 }}>
          {SPECIAL.finalSignature}
        </motion.p>
        <motion.div className="actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 + SPECIAL.finalLetter.length * 1.6 }}>
          <button className="btn primary" style={{ fontSize: 18, minHeight: 48 }} onClick={() => go('map')}>Вернуться во вселенную</button>
        </motion.div>
      </motion.article>
    </div>
  );
}
