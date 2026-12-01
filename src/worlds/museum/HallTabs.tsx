import { MUSEUM_HALLS } from '../../content';

export function HallTabs({ hall, setHall, count }: { hall: number; setHall: (h: number) => void; count: number }) {
  return (
    <div className="world-controls" style={{ flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div className="tabs" role="tablist" aria-label="Залы музея" style={{ margin: 0, maxWidth: '100%', padding: '0 4px', pointerEvents: 'auto' }}>
        {MUSEUM_HALLS.map((h, i) => (
          <button key={h} role="tab" aria-selected={hall === i} className="chip" aria-pressed={hall === i} onClick={() => setHall(i)} style={{ background: hall === i ? 'rgba(235,203,145,.14)' : 'rgba(16,13,36,.55)', backdropFilter: 'blur(8px)' }}>
            {h}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12, color: 'var(--ink-soft)', textShadow: '0 1px 8px #000' }}>Открыто в зале: {count} из 25</div>
    </div>
  );
}
