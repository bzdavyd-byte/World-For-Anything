import { useEffect, useRef, useState } from 'react';
import type { SceneProps } from '../../scenes/WorldView';
import { SPECIAL } from '../../content';
import { PREFIX, store, useSave, worldProgress } from '../../lib/store';
import { ui, useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { rng } from '../../lib/rng';
import { IconEye } from '../../ui/icons';
import { POND, canPlant, flowerColor, makeFlower, nextGardenEntry, randomFreeSpot } from './layout';
import type { GardenFlower } from '../../types';

const GROW = 1.5;

/** Лёгкая версия сада: Canvas 2D, та же поляна и те же координаты цветов, что в 3D. */
export default function Garden2D({ reduced }: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useSave();
  const flowersRef = useRef<GardenFlower[]>(data.garden);
  flowersRef.current = data.garden;
  const born = useRef(new Map<string, number>());
  const proj = useRef<{ toScreen: (x: number, z: number) => [number, number, number]; toWorld: (sx: number, sy: number) => [number, number] | null }>();
  const [tour, setTour] = useState(false);
  const tourRef = useRef(false);
  tourRef.current = tour;
  const p = worldProgress(data, 'garden');
  const lifeRef = useRef(0);
  lifeRef.current = Math.min(1, 0.25 + (p.opened / p.total) * 0.75);
  const gold = useRef({ x: 0, y: 0 });

  const plant = (x: number, z: number, preferId?: string) => {
    const fl = store.get().garden;
    if (fl.length >= 200) return ui.toast('В саду уже растут все 200 цветов');
    if (!canPlant(x, z, fl)) return;
    const id = nextGardenEntry(preferId);
    if (!id) return;
    born.current.set(id, performance.now() / 1000);
    reveal(id, reduced ? 200 : GROW * 1000 + 150);
    store.plantFlower(makeFlower(id, x, z));
  };
  useFocusRequest(PREFIX.garden, (id) => {
    if (store.get().garden.some((f) => f.id === id)) return reveal(id);
    const s = randomFreeSpot(store.get().garden);
    if (s) plant(s.x, s.z, id);
  });

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, dpr = 1, raf = 0;
    let horizon = 0, cx = 0, cy = 0, rx = 0, ry = 0;
    const r = rng(3);
    const tufts = Array.from({ length: 520 }, () => {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.25;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: r() };
    });
    const trees = Array.from({ length: 9 }, (_, i) => ({ x: i / 8, s: 0.7 + r() * 0.6, c: ['#f2a7c3', '#d996c8', '#f6c3d7'][i % 3] }));
    const flies = Array.from({ length: 40 }, () => ({ x: r(), y: r(), p: r() * 6 }));
    const petals = Array.from({ length: reduced ? 0 : 50 }, () => ({ x: r(), y: r(), s: r() }));
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      horizon = h * 0.34;
      cx = w / 2;
      cy = horizon + (h - horizon) * 0.5;
      rx = Math.min(w * 0.48, (h - horizon) * 1.1);
      ry = (h - horizon) * 0.42;
      // перспектива: z ∈ [-1,1], -1 — дальний край
      proj.current = {
        toScreen: (x, z) => {
          const k = 0.72 + 0.28 * ((z + 1) / 2);
          return [cx + x * rx * k, cy + z * ry, k];
        },
        toWorld: (sx, sy) => {
          const z = (sy - cy) / ry;
          const k = 0.72 + 0.28 * ((z + 1) / 2);
          const x = (sx - cx) / (rx * k);
          return Math.abs(z) <= 1.05 ? [x, z] : null;
        },
      };
    };
    resize();
    window.addEventListener('resize', resize);
    let t0 = performance.now(), tourX = 0;

    const drawFlower = (sx: number, sy: number, k: number, f: GardenFlower, g: number, t: number) => {
      const grow = g < 0.55 ? g / 0.55 : 1;
      const bloom = g < 0.45 ? 0 : Math.min(1, (g - 0.45) / 0.55);
      const stem = (26 + f.hue * 16) * k * grow;
      const sway = Math.sin(t * 1.4 + f.x * 9) * 3 * k;
      ctx.strokeStyle = '#4f8a6e';
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + sway * 0.3, sy - stem * 0.5, sx + sway, sy - stem);
      ctx.stroke();
      ctx.fillStyle = '#6fae8a';
      ctx.beginPath();
      ctx.ellipse(sx + 4 * k, sy - stem * 0.35, 5 * k * grow, 2 * k * grow, -0.5, 0, 7);
      ctx.fill();
      if (bloom <= 0) return;
      const hx = sx + sway, hy = sy - stem;
      const s = 9 * k * (bloom < 1 ? 1 - Math.pow(1 - bloom, 3) : 1);
      const c = flowerColor(f.kind, f.hue);
      ctx.fillStyle = c;
      switch (f.kind) {
        case 0: // роза — спираль лепестков
          for (let i = 3; i > 0; i--) {
            ctx.globalAlpha = 0.65 + i * 0.1;
            ctx.beginPath();
            ctx.arc(hx, hy, s * (0.45 + i * 0.22), 0, 7);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(120,20,50,.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(hx, hy, s * 0.5, 0.5, 4.5);
          ctx.stroke();
          break;
        case 1: // тюльпан
          ctx.beginPath();
          ctx.moveTo(hx - s * 0.8, hy - s);
          ctx.lineTo(hx - s * 0.3, hy - s * 0.4);
          ctx.lineTo(hx, hy - s * 1.1);
          ctx.lineTo(hx + s * 0.3, hy - s * 0.4);
          ctx.lineTo(hx + s * 0.8, hy - s);
          ctx.quadraticCurveTo(hx + s * 0.9, hy + s * 0.5, hx, hy + s * 0.45);
          ctx.quadraticCurveTo(hx - s * 0.9, hy + s * 0.5, hx - s * 0.8, hy - s);
          ctx.fill();
          break;
        case 2: // ромашка
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(hx + Math.cos(a) * s * 0.75, hy + Math.sin(a) * s * 0.45, s * 0.5, s * 0.16, a, 0, 7);
            ctx.fill();
          }
          ctx.fillStyle = '#f3c74f';
          ctx.beginPath();
          ctx.ellipse(hx, hy, s * 0.32, s * 0.22, 0, 0, 7);
          ctx.fill();
          break;
        case 3: // лилия
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.quadraticCurveTo(hx + Math.cos(a - 0.4) * s, hy + Math.sin(a - 0.4) * s * 0.8, hx + Math.cos(a) * s * 1.3, hy + Math.sin(a) * s);
            ctx.quadraticCurveTo(hx + Math.cos(a + 0.4) * s, hy + Math.sin(a + 0.4) * s * 0.8, hx, hy);
            ctx.fill();
          }
          ctx.fillStyle = '#EBCB91';
          ctx.beginPath();
          ctx.arc(hx, hy, s * 0.15, 0, 7);
          ctx.fill();
          break;
        default: // сакура
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            ctx.beginPath();
            ctx.arc(hx + Math.cos(a) * s * 0.5, hy + Math.sin(a) * s * 0.42, s * 0.42, 0, 7);
            ctx.fill();
          }
          ctx.fillStyle = '#fff1f5';
          ctx.beginPath();
          ctx.arc(hx, hy, s * 0.18, 0, 7);
          ctx.fill();
      }
    };

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const life = lifeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // небо
      const g = ctx.createLinearGradient(0, 0, 0, horizon + 40);
      g.addColorStop(0, '#1b1640');
      g.addColorStop(0.6, '#7a5f9e');
      g.addColorStop(1, '#f0b7c9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, horizon + 40);
      // луна
      ctx.fillStyle = 'rgba(255,244,230,.9)';
      ctx.beginPath();
      ctx.arc(w * 0.2, horizon * 0.45, 14, 0, 7);
      ctx.fill();
      if (tourRef.current) tourX += 0.3;
      // холмы и деревья
      ctx.fillStyle = '#3b3560';
      ctx.beginPath();
      ctx.moveTo(0, horizon + 30);
      for (let x = 0; x <= w; x += 20) ctx.lineTo(x, horizon + 10 + Math.sin((x + tourX) * 0.012) * 14);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.fill();
      for (const tr of trees) {
        const x = ((tr.x * (w + 120) + tourX * 0.6) % (w + 120)) - 60;
        const y = horizon + 18 + Math.sin((x + tourX) * 0.012) * 10;
        ctx.fillStyle = '#2e2540';
        ctx.fillRect(x - 3 * tr.s, y - 38 * tr.s, 6 * tr.s, 38 * tr.s);
        ctx.fillStyle = tr.c;
        for (const [ox, oy, rr] of [[0, -48, 22], [-14, -38, 15], [14, -40, 16]]) {
          ctx.beginPath();
          ctx.arc(x + ox * tr.s, y + oy * tr.s, rr * tr.s, 0, 7);
          ctx.fill();
        }
      }
      // поляна
      const gg = ctx.createLinearGradient(0, horizon, 0, h);
      gg.addColorStop(0, '#3c5b57');
      gg.addColorStop(1, life > 0.5 ? '#4d7a68' : '#35544f');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 34);
      for (let x = 0; x <= w; x += 20) ctx.lineTo(x, horizon + 30 + Math.sin((x + tourX * 1.4) * 0.008) * 8);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.fill();
      // мягкое пятно света на поляне
      const sp = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      sp.addColorStop(0, `rgba(184,224,210,${0.08 + life * 0.1})`);
      sp.addColorStop(1, 'rgba(184,224,210,0)');
      ctx.fillStyle = sp;
      ctx.fillRect(0, horizon, w, h - horizon);
      const P = proj.current!;
      // пруд
      const [px, py, pk] = P.toScreen(POND.x, POND.z);
      const pg = ctx.createRadialGradient(px, py, 0, px, py, POND.r * rx * pk);
      pg.addColorStop(0, '#8fb0e8');
      pg.addColorStop(1, '#3f5f8f');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, POND.r * rx * pk, POND.r * ry, 0, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.25)';
      ctx.beginPath();
      ctx.ellipse(px, py, POND.r * rx * pk * (0.5 + 0.2 * Math.sin(t)), POND.r * ry * 0.4, 0, 0, 7);
      ctx.stroke();
      // трава + цветы, отсортированные по глубине
      type Item = { z: number; f?: GardenFlower; tuft?: (typeof tufts)[number] };
      const items: Item[] = tufts.map((tf) => ({ z: tf.z, tuft: tf }));
      for (const f of flowersRef.current) items.push({ z: f.z, f });
      items.sort((a, b) => a.z - b.z);
      const nowS = now / 1000;
      for (const it of items) {
        if (it.tuft) {
          const tf = it.tuft;
          if ((tf.x - POND.x) ** 2 + (tf.z - POND.z) ** 2 < POND.r ** 2) continue;
          const [sx, sy, k] = P.toScreen(tf.x, tf.z);
          const sw = Math.sin(t * 1.6 + tf.x * 5) * 2 * k;
          ctx.strokeStyle = `rgba(${Math.round(110 + life * 60)},${Math.round(160 + life * 60)},${Math.round(150 + tf.s * 30)},.8)`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let i = -1; i <= 1; i++) {
            ctx.moveTo(sx + i * 3 * k, sy);
            ctx.quadraticCurveTo(sx + i * 3 * k, sy - 6 * k, sx + i * 5 * k + sw, sy - (9 + tf.s * 6) * k);
          }
          ctx.stroke();
        } else if (it.f) {
          const f = it.f;
          const b = born.current.get(f.id);
          const gr = b === undefined ? 1 : Math.min(1, (nowS - b) / GROW);
          const [sx, sy, k] = P.toScreen(f.x, f.z);
          drawFlower(sx, sy, k * 1.15, f, gr, t);
        }
      }
      // светлячки
      ctx.globalCompositeOperation = 'lighter';
      for (const fl of flies) {
        const x = ((fl.x * w + Math.sin(t * 0.3 + fl.p) * 40) % w + w) % w;
        const y = horizon + 20 + fl.y * (h - horizon - 40) + Math.cos(t * 0.4 + fl.p) * 20;
        const a = (0.3 + 0.7 * life) * (0.5 + 0.5 * Math.sin(t * 2 + fl.p));
        const fg = ctx.createRadialGradient(x, y, 0, x, y, 8);
        fg.addColorStop(0, `rgba(255,240,170,${a})`);
        fg.addColorStop(1, 'rgba(255,240,170,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(x - 8, y - 8, 16, 16);
      }
      // золотой светлячок (пасхалка)
      gold.current = { x: w / 2 + Math.sin(t * 0.33) * w * 0.35, y: horizon + (h - horizon) * 0.35 + Math.sin(t * 0.7) * 40 };
      const gg2 = ctx.createRadialGradient(gold.current.x, gold.current.y, 0, gold.current.x, gold.current.y, 14);
      gg2.addColorStop(0, 'rgba(255,211,107,1)');
      gg2.addColorStop(1, 'rgba(255,211,107,0)');
      ctx.fillStyle = gg2;
      ctx.fillRect(gold.current.x - 14, gold.current.y - 14, 28, 28);
      ctx.globalCompositeOperation = 'source-over';
      // лепестки
      ctx.fillStyle = 'rgba(255,214,228,.85)';
      for (const pe of petals) {
        const y = ((pe.y * h + t * (20 + pe.s * 20)) % h);
        const x = ((pe.x * w + Math.sin(t + pe.s * 9) * 30 + t * 10) % w + w) % w;
        ctx.beginPath();
        ctx.ellipse(x, y, 3, 1.8, t + pe.s * 6, 0, 7);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    let down: { x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const pu = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return (down = null);
      down = null;
      const rct = cv.getBoundingClientRect();
      const sx = e.clientX - rct.left, sy = e.clientY - rct.top;
      if (Math.hypot(sx - gold.current.x, sy - gold.current.y) < 26) return egg('firefly', SPECIAL.eggs.firefly);
      // нажатие на существующий цветок
      const P = proj.current!;
      let best: GardenFlower | null = null, bd = 22 * 22;
      for (const f of flowersRef.current) {
        const [fx, fy, k] = P.toScreen(f.x, f.z);
        const d = (fx - sx) ** 2 + (fy - 30 * k - sy) ** 2;
        if (d < bd) { bd = d; best = f; }
      }
      if (best) return reveal(best.id);
      const wpos = P.toWorld(sx, sy);
      if (!wpos) return;
      const [x, z] = wpos;
      if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 0.05) ** 2) return ui.toast('Цветам больше нравится сухая земля');
      plant(x, z);
    };
    cv.addEventListener('pointerdown', pd);
    cv.addEventListener('pointerup', pu);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      cv.removeEventListener('pointerdown', pd);
      cv.removeEventListener('pointerup', pu);
      document.removeEventListener('visibilitychange', vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return (
    <div className="flat" data-testid="garden-2d">
      <canvas ref={ref} role="img" aria-label="Сад нежности: коснись поляны, чтобы вырастить цветок" />
      <div className="world-controls">
        <button className={`btn ${tour ? 'on' : ''}`} onClick={() => setTour((v) => !v)} aria-pressed={tour}>
          <IconEye /> {tour ? 'Остановить прогулку' : 'Осмотреть сад'}
        </button>
      </div>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>
        {data.garden.length === 0 ? 'Коснись травы, чтобы посадить первый цветок' : `Коснись свободного места · ${data.garden.length} из 200`}
      </div>
    </div>
  );
}
