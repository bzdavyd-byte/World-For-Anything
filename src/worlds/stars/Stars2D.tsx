import { useEffect, useMemo, useRef } from 'react';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, SPECIAL, STAR_CONSTELLATIONS } from '../../content';
import { PREFIX, useSave } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { rng } from '../../lib/rng';
import { AZ_SPAN, EL_MAX, EL_MIN, STARS, STAR_LINKS } from './layout';

/** Лёгкая версия неба на Canvas 2D: те же 300 звёзд, созвездия, луна, падающие звёзды. */
export default function Stars2D({ reduced }: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useSave();
  const openedIdx = useMemo(() => {
    const s = new Set<number>();
    CONTENT.stars.forEach((e, i) => data.opened.includes(e.id) && s.add(i));
    return s;
  }, [data.opened]);
  const st = useRef({ opened: openedIdx, focus: -1, focusT: 0, hover: -1, moonTaps: 0 });
  st.current.opened = openedIdx;
  const layout = useRef<{ x: number; y: number }[]>([]);
  const pan = useRef({ x: 0, min: 0, max: 0, v: 0 });
  const moon = useRef({ x: 0, y: 0, r: 0 });

  const open = (i: number) => {
    st.current.focus = i;
    const P = pan.current, L = layout.current[i], cw = ref.current?.clientWidth ?? 0;
    if (L && (L.x + P.x < 40 || L.x + P.x > cw - 40)) P.x = Math.max(P.min, Math.min(P.max, cw / 2 - L.x));
    st.current.focusT = performance.now();
    reveal(CONTENT.stars[i].id, reduced ? 0 : 500);
  };
  useFocusRequest(PREFIX.stars, (id) => {
    const i = CONTENT.stars.findIndex((e) => e.id === id);
    if (i >= 0) open(i);
  });

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, dpr = 1, raf = 0;
    const r = rng(9);
    const bg = Array.from({ length: 260 }, () => ({ x: r(), y: r(), s: r() * 1.1 + 0.2, t: r() * 6 }));
    const shoot = { t: -1, wait: 3, x: 0, y: 0, dx: 0, dy: 0 };
    const drag = { on: false, sx: 0, lx: 0, moved: 0 };
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      const top = 96, bottom = h - 130;
      // небо шире экрана на телефоне: сохраняем пропорции и даём листать вбок
      const skyW = Math.max(w - 44, ((bottom - top) * (2 * AZ_SPAN)) / (EL_MAX - EL_MIN) * 0.75);
      pan.current.min = Math.min(0, w - 44 - skyW);
      pan.current.max = 0;
      pan.current.x = (w - 44 - skyW) / 2;
      layout.current = STARS.map((s) => ({
        x: 22 + ((s.az + AZ_SPAN) / (2 * AZ_SPAN)) * skyW,
        y: bottom - ((s.el - EL_MIN) / (EL_MAX - EL_MIN)) * (bottom - top),
      }));
      moon.current = { x: 22 + skyW * 0.86, y: top + 10, r: Math.min(w, h) * 0.05 };
    };
    resize();
    window.addEventListener('resize', resize);
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0920');
      g.addColorStop(0.6, '#1d1642');
      g.addColorStop(1, '#2f2257');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // туманности
      for (const [x, y, rr, c] of [[0.2, 0.3, 0.45, '184,161,227'], [0.8, 0.55, 0.4, '245,184,210'], [0.5, 0.15, 0.5, '106,115,201']] as const) {
        const ng = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, rr * Math.max(w, h));
        ng.addColorStop(0, `rgba(${c},0.16)`);
        ng.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = ng;
        ctx.fillRect(0, 0, w, h);
      }
      for (const b of bg) {
        ctx.globalAlpha = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.2 + b.t));
        ctx.fillStyle = '#D6E5FF';
        ctx.fillRect(b.x * w, b.y * h, b.s, b.s);
      }
      ctx.globalAlpha = 1;
      const P = pan.current;
      if (!drag.on && Math.abs(P.v) > 0.1) {
        P.x = Math.max(P.min, Math.min(P.max, P.x + P.v));
        P.v *= 0.92;
      }
      ctx.setTransform(dpr, 0, 0, dpr, P.x * dpr, 0);
      // луна
      const m = moon.current;
      const mg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4);
      mg.addColorStop(0, 'rgba(214,229,255,0.35)');
      mg.addColorStop(1, 'rgba(214,229,255,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(m.x - m.r * 4, m.y - m.r * 4, m.r * 8, m.r * 8);
      ctx.fillStyle = '#fff8ee';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#1a1438';
      ctx.beginPath();
      ctx.arc(m.x + m.r * 0.45, m.y - m.r * 0.2, m.r * 0.9, 0, 7);
      ctx.fill();
      // падающая звезда
      if (!reduced) {
        if (shoot.t < 0) {
          shoot.wait -= dt;
          if (shoot.wait <= 0) Object.assign(shoot, { t: 0, x: r() * w, y: r() * h * 0.4 + 60, dx: (r() > 0.5 ? 1 : -1) * w * 0.35, dy: h * 0.18 });
        } else {
          shoot.t += dt * 1.1;
          const p = Math.min(1, shoot.t);
          const x = shoot.x + shoot.dx * p, y = shoot.y + shoot.dy * p;
          const lg = ctx.createLinearGradient(x, y, x - shoot.dx * 0.25, y - shoot.dy * 0.25);
          lg.addColorStop(0, `rgba(255,246,224,${Math.sin(p * Math.PI)})`);
          lg.addColorStop(1, 'rgba(255,246,224,0)');
          ctx.strokeStyle = lg;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - shoot.dx * 0.25, y - shoot.dy * 0.25);
          ctx.stroke();
          if (shoot.t >= 1) Object.assign(shoot, { t: -1, wait: 5 + r() * 8 });
        }
      }
      // линии созвездий
      const L = layout.current;
      const op = st.current.opened;
      ctx.strokeStyle = 'rgba(235,203,145,0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [a, b] of STAR_LINKS) {
        if (!op.has(a) || !op.has(b)) continue;
        ctx.moveTo(L[a].x, L[a].y);
        ctx.lineTo(L[b].x, L[b].y);
      }
      ctx.stroke();
      // имена созвездий
      ctx.font = 'italic 500 15px "Cormorant Garamond", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(235,203,145,0.7)';
      for (let gi = 0; gi < 20; gi++) {
        let n = 0, x = 0, y = 0, my = 0;
        for (let k = 0; k < 15; k++) {
          const i = gi * 15 + k;
          if (op.has(i)) n++;
          x += L[i].x / 15;
          y += L[i].y / 15;
          my = Math.max(my, L[i].y);
        }
        if (n >= 5) ctx.fillText(STAR_CONSTELLATIONS[gi], x, my + 18);
      }
      // звёзды
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < L.length; i++) {
        const s = STARS[i];
        const p = L[i];
        const o = op.has(i);
        const hot = st.current.hover === i;
        const tw = 0.7 + 0.3 * Math.sin(t * (1 + (i % 7) * 0.3) + i);
        let rr = (1.6 + s.mag * 1.4) * (o ? 1.35 : 1) * (hot ? 1.6 : 1);
        if (st.current.focus === i) {
          const k = (now - st.current.focusT) / 1000;
          if (k < 2) {
            rr *= 1 + Math.sin(Math.min(1, k) * Math.PI) * 1.5;
            ctx.strokeStyle = `rgba(235,203,145,${Math.max(0, 1 - k / 1.5)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 6 + k * 40, 0, 7);
            ctx.stroke();
          }
        }
        const col = o ? '255,214,150' : '235,242,255';
        if (p.x + P.x < -20 || p.x + P.x > w + 20) continue;
        const sg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr * 3.2);
        sg.addColorStop(0, `rgba(${col},${0.95 * tw})`);
        sg.addColorStop(0.22, `rgba(${col},${0.3 * tw})`);
        sg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr * 3.2, 0, 7);
        ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.9 * tw})`;
        ctx.fillRect(p.x - rr * 1.6, p.y - 0.4, rr * 3.2, 0.8);
        ctx.fillRect(p.x - 0.4, p.y - rr * 1.6, 0.8, rr * 3.2);
      }
      ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const pick = (cx: number, cy: number) => {
      const rct = cv.getBoundingClientRect();
      const x = cx - rct.left - pan.current.x, y = cy - rct.top;
      let best = -1, bd = (matchMedia('(pointer: coarse)').matches ? 26 : 16) ** 2;
      layout.current.forEach((p, i) => {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      const m = moon.current;
      const onMoon = (m.x - x) ** 2 + (m.y - y) ** 2 < (m.r * 1.3) ** 2;
      return { best, onMoon };
    };
    const down = (e: PointerEvent) => {
      Object.assign(drag, { on: true, sx: e.clientX, lx: e.clientX, moved: 0 });
      pan.current.v = 0;
    };
    const dragMove = (e: PointerEvent) => {
      if (!drag.on) return;
      const dx = e.clientX - drag.lx;
      drag.lx = e.clientX;
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.sx));
      const P = pan.current;
      P.x = Math.max(P.min, Math.min(P.max, P.x + dx));
      P.v = dx;
    };
    const click = (e: PointerEvent) => {
      drag.on = false;
      if (drag.moved > 8) return;
      const { best, onMoon } = pick(e.clientX, e.clientY);
      if (best >= 0) open(best);
      else if (onMoon && ++st.current.moonTaps === 7) egg('moon', SPECIAL.eggs.moon);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      st.current.hover = pick(e.clientX, e.clientY).best;
      cv.style.cursor = st.current.hover >= 0 ? 'pointer' : '';
    };
    cv.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', dragMove);
    cv.addEventListener('pointerup', click);
    cv.addEventListener('pointermove', move);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(draw); }
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      cv.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', dragMove);
      cv.removeEventListener('pointerup', click);
      cv.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return (
    <div className="flat" data-testid="stars-2d">
      <canvas ref={ref} role="img" aria-label="Звёздное небо: 300 звёзд с мыслями" />
      <div className="hint">Нажми на звезду · листай небо пальцем</div>
    </div>
  );
}
