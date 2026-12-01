import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ENTRY_BY_ID } from '../content';
import { allOpened, detectQuality, finalAvailable, store, useSave, worldProgress } from '../lib/store';
import { audio } from '../lib/audio';
import { go, ui } from '../lib/ui';
import { TOTAL_ENTRIES, WORLD_META, WORLD_ORDER, type Quality, type WorldId } from '../types';
import { IconClose, IconHeart, ProgressRing } from './icons';

function Sheet({ title, children, label }: { title: string; children: React.ReactNode; label: string }) {
  return (
    <>
      <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => ui.patch({ panel: null })} />
      <div className="sheet-holder">
      <motion.section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 60 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="grabber" />
        <div className="sheet-head">
          <h2 className="title-m">{title}</h2>
          <button className="btn icon ghost" onClick={() => ui.patch({ panel: null })} aria-label="Закрыть"><IconClose /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </motion.section>
      </div>
    </>
  );
}

/** Переход к финальному острову досрочно: объясняет, что ничего не потеряется, и просит подтверждение. */
export function FinalPanel() {
  const data = useSave();
  const left = TOTAL_ENTRIES - data.opened.length;
  const goFinal = () => {
    store.unlockFinal();
    audio.chime('magic');
    ui.patch({ panel: null });
    go('infinity');
  };
  return (
    <Sheet title="Дорога к финалу" label="Переход к финальному острову">
      <p className="prose" style={{ fontSize: 17, textAlign: 'left', marginTop: 0 }}>
        Секретный остров «Бесконечность» откроется сам, когда будут прочитаны все {TOTAL_ENTRIES} мыслей. Но читать всё подряд необязательно: если хочется, можно заглянуть туда прямо сейчас.
      </p>
      <p className="muted" style={{ fontSize: 14, margin: '0 0 16px' }}>
        Открыто {data.opened.length} из {TOTAL_ENTRIES}. Оставшиеся {left} {left % 10 === 1 && left % 100 !== 11 ? 'мысль' : [2, 3, 4].includes(left % 10) && ![12, 13, 14].includes(left % 100) ? 'мысли' : 'мыслей'} никуда не денутся: к ним можно вернуться в любой момент, а остров останется на карте.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={goFinal} data-testid="final-confirm">✦ Перейти к финалу</button>
        <button className="btn" onClick={() => ui.patch({ panel: null })}>Продолжить путешествие</button>
      </div>
    </Sheet>
  );
}

/** Нажатие «К финалу»: если остров уже доступен — летим туда, иначе спрашиваем подтверждение. */
export function toFinal() {
  if (finalAvailable(store.get())) {
    audio.chime('soft');
    go('infinity');
  } else {
    ui.patch({ panel: 'final' });
  }
}

export function CollectionPanel() {
  const data = useSave();
  const [tab, setTab] = useState<'fav' | 'all'>(data.favorites.length ? 'fav' : 'all');
  const [world, setWorld] = useState<WorldId | 'any'>('any');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const ids = tab === 'fav' ? [...data.favorites].reverse() : [...data.opened].reverse();
    const needle = q.trim().toLowerCase();
    return ids
      .map((id) => ENTRY_BY_ID.get(id)!)
      .filter(Boolean)
      .filter((e) => world === 'any' || e.world === world)
      .filter((e) => !needle || e.text.toLowerCase().includes(needle) || e.title.toLowerCase().includes(needle) || e.category.toLowerCase().includes(needle));
  }, [tab, world, q, data.favorites, data.opened]);

  return (
    <Sheet title="Коллекция мыслей" label="Коллекция">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginBottom: 14 }}>
        {WORLD_ORDER.map((w) => {
          const p = worldProgress(data, w);
          return (
            <div key={w} style={{ textAlign: 'center', fontSize: 11, color: 'var(--ink-soft)' }}>
              <ProgressRing value={p.opened / p.total} color={WORLD_META[w].accent} />
              <div>{WORLD_META[w].short}</div>
              <div style={{ color: 'var(--ink)' }}>{p.opened}/{p.total}</div>
            </div>
          );
        })}
      </div>
      <input className="search" type="search" placeholder="Поиск по открытым мыслям…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск" />
      <div className="tabs" role="toolbar">
        <button className="chip" aria-pressed={tab === 'fav'} onClick={() => setTab('fav')}>♡ Избранное · {data.favorites.length}</button>
        <button className="chip" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>Все открытые · {data.opened.length}</button>
      </div>
      <div className="tabs" role="toolbar" style={{ marginTop: -4 }}>
        <button className="chip" aria-pressed={world === 'any'} onClick={() => setWorld('any')}>Все миры</button>
        {WORLD_ORDER.map((w) => (
          <button key={w} className="chip" aria-pressed={world === w} onClick={() => setWorld(w)}>{WORLD_META[w].short}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="empty">
          {tab === 'fav' ? 'Здесь появятся мысли, которые ты отметишь сердечком.' : q ? 'Ничего не нашлось.' : 'Пока ни одной открытой мысли. Вселенная ждёт.'}
        </div>
      ) : (
        <div>
          {list.slice(0, 300).map((e) => (
            <button key={e.id} className="item" onClick={() => { ui.patch({ panel: null }); ui.read(e.id); }}>
              <div className="w">{WORLD_META[e.world].short} · {e.category} {data.favorites.includes(e.id) && <IconHeart filled style={{ width: 11, height: 11, color: 'var(--pink)', verticalAlign: -1 }} />}</div>
              <div className="t">{e.title}</div>
              <div className="p">{e.text}</div>
            </button>
          ))}
          {list.length > 300 && <div className="empty" style={{ fontSize: 15 }}>Показаны 300 последних — уточни поиск.</div>}
        </div>
      )}
    </Sheet>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function SettingsPanel() {
  const data = useSave();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState(false);
  const setQ = (q: Quality | 'auto') => {
    if (q === 'auto') store.setSettings({ qualityAuto: true, quality: detectQuality() });
    else store.setSettings({ qualityAuto: false, quality: q });
    ui.patch({ webglBroken: false });
    audio.apply(store.get().settings);
  };
  const upd = (p: Partial<typeof s>) => {
    store.setSettings(p);
    audio.apply(store.get().settings);
  };
  const doExport = () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vselennaya-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    ui.toast('Файл прогресса сохранён');
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    const r = store.importJSON(await f.text());
    ui.toast(r.ok ? `Прогресс перенесён: ${r.count} мыслей` : r.error);
  };

  return (
    <Sheet title="Настройки" label="Настройки">
      <div className="row">
        <div className="label">Графика<small>{s.qualityAuto ? `Авто — сейчас ${s.quality === 'high' ? 'высокая' : s.quality === 'medium' ? 'средняя' : 'лёгкая 2D'}` : 'Выбрано вручную'}</small></div>
      </div>
      <div className="seg" role="group" aria-label="Качество графики" style={{ marginBottom: 6, flexWrap: 'wrap' }}>
        <button aria-pressed={s.qualityAuto} onClick={() => setQ('auto')}>Авто</button>
        <button aria-pressed={!s.qualityAuto && s.quality === 'high'} onClick={() => setQ('high')}>High</button>
        <button aria-pressed={!s.qualityAuto && s.quality === 'medium'} onClick={() => setQ('medium')}>Medium</button>
        <button aria-pressed={!s.qualityAuto && s.quality === 'low'} onClick={() => setQ('low')}>Low · 2D</button>
      </div>
      <div className="row"><div className="label">Кинематографические эффекты<small>Свечение, отражения и цветокоррекция. Работают только в режиме High</small></div><Switch on={s.postfx} onChange={(v) => upd({ postfx: v })} label="Кинематографические эффекты" /></div>
      <div className="row"><div className="label">Меньше анимаций<small>Спокойные переходы без полётов камеры</small></div><Switch on={s.reducedMotion} onChange={(v) => upd({ reducedMotion: v })} label="Меньше анимаций" /></div>
      <div className="row"><div className="label">Громкость</div><input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => upd({ volume: +e.target.value })} aria-label="Громкость" /></div>
      <div className="row"><div className="label">Музыка</div><Switch on={s.music} onChange={(v) => upd({ music: v })} label="Музыка" /></div>
      <div className="row"><div className="label">Звуки окружения</div><Switch on={s.ambience} onChange={(v) => upd({ ambience: v })} label="Звуки окружения" /></div>

      <div className="row" style={{ flexWrap: 'wrap' }}>
        <div className="label">Перенос прогресса<small>Сохрани файл и открой его на другом устройстве</small></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={doExport}>Экспорт</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Импорт</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      <div className="row">
        <div className="label">Финальный остров<small>{allOpened(data) ? 'Открыт: все мысли прочитаны' : data.finalUnlocked ? 'Открыт досрочно' : 'Можно открыть, не читая все мысли'}</small></div>
        <button className="btn" onClick={() => { ui.patch({ panel: null }); toFinal(); }}>✦ К финалу</button>
      </div>
      <div className="row"><div className="label">Вступление</div><button className="btn" onClick={() => { ui.patch({ panel: null }); go('intro'); }}>Посмотреть снова</button></div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <div className="label">Сбросить прогресс<small>Открытые мысли, избранное и сад начнутся заново</small></div>
        {!confirm ? (
          <button className="btn" onClick={() => setConfirm(true)}>Сбросить…</button>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => setConfirm(false)}>Отмена</button>
            <button className="btn" style={{ borderColor: 'rgba(245,184,210,.6)', color: 'var(--pink)' }} onClick={() => { store.reset(); setConfirm(false); ui.toast('Прогресс сброшен'); }}>Да, сбросить</button>
          </div>
        )}
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 14 }}>
        Прогресс хранится только в этом браузере. Сайт не собирает данные и не использует аналитику.
      </p>
    </Sheet>
  );
}
