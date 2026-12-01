import { lazy, useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { finalAvailable, store, useSave } from './lib/store';
import { go, syncFromHash, ui, useUI } from './lib/ui';
import { audio } from './lib/audio';
import { ENTRY_BY_ID } from './content';
import { WorldView } from './scenes/WorldView';
import Intro from './scenes/Intro';
import Hud from './ui/Hud';
import Reader from './ui/Reader';
import { CollectionPanel, FinalPanel, SettingsPanel } from './ui/Panels';
import type { SceneId } from './types';

import Map2D from './worlds/map/Map2D';
import Stars2D from './worlds/stars/Stars2D';
import Garden2D from './worlds/garden/Garden2D';
import Museum2D from './worlds/museum/Museum2D';
import Tree2D from './worlds/tree/Tree2D';
import Letters2D from './worlds/letters/Letters2D';
import Infinity2D from './worlds/infinity/Infinity2D';

const Map3D = lazy(() => import('./worlds/map/Map3D'));
const Stars3D = lazy(() => import('./worlds/stars/Stars3D'));
const Garden3D = lazy(() => import('./worlds/garden/Garden3D'));
const Museum3D = lazy(() => import('./worlds/museum/Museum3D'));
const Tree3D = lazy(() => import('./worlds/tree/Tree3D'));
const Letters3D = lazy(() => import('./worlds/letters/Letters3D'));
const Infinity3D = lazy(() => import('./worlds/infinity/Infinity3D'));

function SceneSwitch({ scene }: { scene: SceneId }) {
  switch (scene) {
    case 'intro': return <Intro />;
    case 'map': return <WorldView three={Map3D} flat={Map2D} />;
    case 'stars': return <WorldView three={Stars3D} flat={Stars2D} />;
    case 'garden': return <WorldView three={Garden3D} flat={Garden2D} />;
    case 'museum': return <WorldView three={Museum3D} flat={Museum2D} />;
    case 'tree': return <WorldView three={Tree3D} flat={Tree2D} />;
    case 'letters': return <WorldView three={Letters3D} flat={Letters2D} />;
    case 'infinity': return <WorldView three={Infinity3D} flat={Infinity2D} />;
  }
}

export default function App() {
  const data = useSave();
  const u = useUI();
  const reduced = data.settings.reducedMotion;

  // стартовая сцена + кнопка «назад» браузера
  useEffect(() => {
    syncFromHash(store.get().introSeen ? 'map' : 'intro');
    const onPop = () => syncFromHash('map');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // секретный мир доступен после 1000 мыслей или после кнопки «К финалу»
  useEffect(() => {
    if (u.scene === 'infinity' && !finalAvailable(data)) go('map');
  }, [u.scene, data]);

  // звук включается только после первого взаимодействия
  useEffect(() => {
    const unlock = () => {
      void audio.unlock(store.get().settings);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  useEffect(() => {
    audio.setScene(u.scene);
  }, [u.scene]);

  // запрос открыть запись из другого мира → сначала переходим туда
  useEffect(() => {
    const req = u.focusRequest;
    if (!req) return;
    const e = ENTRY_BY_ID.get(req.id);
    if (e && u.scene !== e.world) go(e.world);
  }, [u.focusRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // клавиатура: Esc закрывает панели / возвращает на карту
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const s = ui.get();
      if (s.reading) return; // обрабатывает Reader
      if (s.panel) ui.patch({ panel: null });
      else if (s.scene !== 'map' && s.scene !== 'intro') go('map');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced', reduced);
  }, [reduced]);

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <AnimatePresence mode="wait">
        <motion.div
          key={u.scene + (u.webglBroken ? '-2d' : '') + data.settings.quality}
          className="stage"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.15 : 0.7 }}
          data-scene={u.scene}
        >
          <SceneSwitch scene={u.scene} />
        </motion.div>
      </AnimatePresence>
      <Hud />
      <AnimatePresence>{u.reading && <Reader key="reader" />}</AnimatePresence>
      <AnimatePresence>
        {u.panel === 'collection' && <CollectionPanel key="c" />}
        {u.panel === 'settings' && <SettingsPanel key="s" />}
        {u.panel === 'final' && <FinalPanel key="f" />}
      </AnimatePresence>
      <AnimatePresence>
        {u.toast && (
          <motion.div key={u.toast} className="toast" role="status" initial={{ opacity: 0, y: -10, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: -10, x: '-50%' }}>
            {u.toast}
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
