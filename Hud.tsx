import { motion } from 'framer-motion';
import { randomUnread, useSave, worldProgress } from '../lib/store';
import { go, ui, useUI } from '../lib/ui';
import { WORLD_META, TOTAL_ENTRIES, type WorldId } from '../types';
import { IconBack, IconBook, IconDice, IconGear, IconSound, ProgressRing } from './icons';
import { store } from '../lib/store';
import { audio } from '../lib/audio';
import { toFinal } from './Panels';

const isWorld = (s: string): s is WorldId => s in WORLD_META;

export default function Hud() {
  const u = useUI();
  const data = useSave();
  if (u.scene === 'intro') return null;
  const scene = u.scene;
  const world = isWorld(scene) ? scene : null;
  const muted = !data.settings.music && !data.settings.ambience;
  const toggleSound = () => {
    store.setSettings(muted ? { music: true, ambience: true } : { music: false, ambience: false });
    audio.apply(store.get().settings);
  };
  const random = () => {
    const e = randomUnread(world ?? undefined);
    if (!e) {
      ui.toast(world ? 'В этом мире все мысли уже открыты' : 'Все мысли уже открыты');
      return;
    }
    if (!world) go(e.world);
    ui.focus(e.id);
  };
  const p = world ? worldProgress(data, world) : { opened: data.opened.length, total: TOTAL_ENTRIES };

  return (
    <motion.div className="hud" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.3 }}>
      <div className="hud-top">
        {scene !== 'map' ? (
          <button className="btn icon" onClick={() => go('map')} aria-label="Вернуться на карту" title="На карту (Esc)">
            <IconBack />
          </button>
        ) : (
          <div className="counter" aria-label={`Открыто ${data.opened.length} из ${TOTAL_ENTRIES}`}>
            <ProgressRing value={data.opened.length / TOTAL_ENTRIES} />
            <span><b>{data.opened.length}</b> <span className="muted">/ {TOTAL_ENTRIES}</span></span>
          </div>
        )}
        <div className="hud-title">
          {world && (
            <>
              <div className="title-m">{WORLD_META[world].name}</div>
              <div className="sub">{p.opened} из {p.total} · {WORLD_META[world].verb}</div>
            </>
          )}
          {scene === 'infinity' && <div className="title-m">Бесконечность</div>}
        </div>
        <button className="btn icon" onClick={toggleSound} aria-label={muted ? 'Включить звук' : 'Выключить звук'} title="Звук">
          <IconSound off={muted} />
        </button>
        <button className="btn icon" onClick={() => ui.patch({ panel: 'settings' })} aria-label="Настройки"><IconGear /></button>
      </div>
      {scene !== 'infinity' && (
        <div className="hud-bottom">
          <button className="btn" onClick={random} data-testid="random"><IconDice /> {world ? 'Случайная' : 'Случайная мысль'}</button>
          <button className="btn" onClick={() => ui.patch({ panel: 'collection' })}><IconBook /> Коллекция</button>
          {scene === 'map' && <button className="btn primary" onClick={toFinal} data-testid="to-final">✦ К финалу</button>}
        </div>
      )}
    </motion.div>
  );
}
