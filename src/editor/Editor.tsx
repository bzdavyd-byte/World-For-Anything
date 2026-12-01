import { useEffect, useMemo, useState } from 'react';
import type { Entry, WorldId } from '../types';
import { WORLD_META, WORLD_ORDER } from '../types';

/** Простой редактор контента (только `npm run dev`). Изменения пишутся в src/content/*.json. */
export default function Editor() {
  const [world, setWorld] = useState<WorldId>('stars');
  const [list, setList] = useState<Entry[]>([]);
  const [onlyPh, setOnlyPh] = useState(true);
  const [q, setQ] = useState('');
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    void fetch(`/__content/${world}`).then((r) => r.json()).then((d) => { setList(d); setDirty(false); });
  }, [world]);
  const shown = useMemo(() => list.filter((e) => (!onlyPh || e.isPlaceholder) && (!q || (e.text + e.title + e.category).toLowerCase().includes(q.toLowerCase()))), [list, onlyPh, q]);
  const upd = (id: string, p: Partial<Entry>) => {
    setList((l) => l.map((e) => (e.id === id ? { ...e, ...p } : e)));
    setDirty(true);
  };
  const save = async () => {
    const r = await fetch(`/__content/${world}`, { method: 'POST', body: JSON.stringify(list) });
    setMsg(r.ok ? 'Сохранено ✓' : 'Ошибка сохранения');
    if (r.ok) setDirty(false);
    setTimeout(() => setMsg(''), 2500);
  };
  const left = list.filter((e) => e.isPlaceholder).length;
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'auto', background: '#14112b', padding: 16, fontSize: 14 }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <h1 className="title-l">Редактор мыслей</h1>
        <p className="muted">Редактируй текст и сними галочку «заготовка», когда запись готова. Изменения сохраняются в <code>src/content/{world}.json</code>.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', position: 'sticky', top: 0, background: '#14112b', padding: '8px 0', zIndex: 2 }}>
          {WORLD_ORDER.map((w) => (
            <button key={w} className="chip" aria-pressed={w === world} onClick={() => (!dirty || confirm('Есть несохранённые изменения. Перейти?')) && setWorld(w)}>{WORLD_META[w].name}</button>
          ))}
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={onlyPh} onChange={(e) => setOnlyPh(e.target.checked)} /> только заготовки ({left})</label>
          <input className="search" style={{ maxWidth: 240, minHeight: 36 }} placeholder="Поиск…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn primary" style={{ minHeight: 40, fontSize: 16 }} disabled={!dirty} onClick={save}>Сохранить</button>
          <span style={{ color: 'var(--gold)' }}>{msg}</span>
        </div>
        {shown.map((e) => (
          <div key={e.id} style={{ border: '1px solid var(--line)', borderRadius: 14, padding: 12, margin: '10px 0', background: 'rgba(255,255,255,.03)' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: 'var(--ink-soft)' }}>
              <b style={{ color: 'var(--gold)' }}>{e.id}</b> · {e.category}
              <label style={{ marginLeft: 'auto' }}><input type="checkbox" checked={e.isPlaceholder} onChange={(ev) => upd(e.id, { isPlaceholder: ev.target.checked })} /> заготовка</label>
            </div>
            <input className="search" style={{ borderRadius: 10, marginTop: 8, minHeight: 38 }} value={e.title} onChange={(ev) => upd(e.id, { title: ev.target.value })} aria-label="Заголовок" />
            <textarea value={e.text} onChange={(ev) => upd(e.id, { text: ev.target.value })} rows={3} style={{ width: '100%', marginTop: 8, borderRadius: 10, background: 'rgba(255,255,255,.05)', color: 'var(--ink)', border: '1px solid var(--line)', padding: 10, font: 'inherit', fontFamily: 'var(--serif)', fontSize: 18 }} aria-label="Текст" />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input className="search" style={{ borderRadius: 10, minHeight: 34, fontSize: 13 }} placeholder="Фото: photos/имя.jpg" value={e.optionalImage ?? ''} onChange={(ev) => upd(e.id, { optionalImage: ev.target.value || null })} aria-label="Фото" />
              <input className="search" style={{ borderRadius: 10, minHeight: 34, fontSize: 13, maxWidth: 180 }} placeholder="Дата: 2025-06-01" value={e.optionalDate ?? ''} onChange={(ev) => upd(e.id, { optionalDate: ev.target.value || null })} aria-label="Дата" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
