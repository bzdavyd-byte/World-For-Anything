import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../../scenes/WorldView';
import { store } from '../../lib/store';
import { audio } from '../../lib/audio';
import { FinalLetter } from './FinalLetter';

/** Лёгкая версия финала: частицы на Canvas 2D собираются в ∞, открывается портал, затем письмо. */
export default function Infinity2D({ reduced }: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [letter, setLetter] = useState(false);
  useEffect(() => {
    store.setInfinitySeen();
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, dpr = 1, raf = 0;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
    };
    resize();
    window.addEventListener('resize', resize);
    const N = 700;
    const ps = Array.from({ length: N }, (_, i) => {
      const t = (i / N) * Math.PI * 2 * 2;
      const d = 1 + Math.sin(t) ** 2;
      return { sx: Math.random() * 2 - 1, sy: Math.random() * 2 - 1, tx: Math.cos(t) / d, ty: (Math.sin(t) * Math.cos(t)) / d, s: Math.random(), r: Math.random() * 1.6 + 0.6 };
    });
    const st = { stars: 0, gather: 0, portal: 0, zoom: 0 };
    const tl = gsap.timeline();
    if (reduced) { Object.assign(st, { stars: 1, gather: 1, portal: 1, zoom: 1 }); setLetter(true); }
    else tl.to(st, { stars: 1, duration: 2 }).to(st, { gather: 1, duration: 4, ease: 'power2.inOut' }, 0.8).call(() => audio.chime('magic')).to(st, { portal: 1, duration: 1.8, ease: 'back.out(1.5)' }).to(st, { zoom: 1, duration: 2.5, ease: 'power2.in' }).call(() => setLetter(true), [], '-=0.6');
    const draw = (now: number) => {
      const t = now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#07061a';
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.45, S = Math.min(w, h) * 0.42 * (1 + st.zoom * 1.5);
      const neb = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.7);
      neb.addColorStop(0, `rgba(235,203,145,${0.1 + st.zoom * 0.2})`);
      neb.addColorStop(0.4, 'rgba(184,161,227,0.12)');
      neb.addColorStop(1, 'rgba(7,6,26,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        const g = Math.min(1, Math.max(0, st.gather * 1.25 - p.s * 0.25));
        const e = g * g * (3 - 2 * g);
        const rot = t * 0.05 * (1 + st.stars * 4) * (1 - e);
        const sx = p.sx * Math.cos(rot) - p.sy * Math.sin(rot), sy = p.sx * Math.sin(rot) + p.sy * Math.cos(rot);
        const x = cx + (sx * w * 0.6) * (1 - e) + p.tx * S * e;
        const y = cy + (sy * h * 0.6) * (1 - e) + p.ty * S * e;
        const a = 0.5 + 0.5 * Math.sin(t * 3 + p.s * 40);
        ctx.fillStyle = e > 0.5 ? `rgba(255,214,150,${a})` : `rgba(214,229,255,${a * 0.8})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, 7);
        ctx.fill();
      }
      if (st.portal > 0.01) {
        const R = Math.min(w, h) * 0.22 * st.portal * (1 + st.zoom * 3);
        const pg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.6);
        pg.addColorStop(0, 'rgba(184,161,227,0.25)');
        pg.addColorStop(0.5, 'rgba(255,227,176,0.5)');
        pg.addColorStop(1, 'rgba(255,227,176,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.6, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,227,176,.9)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { tl.kill(); cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [reduced]);
  return (
    <div className="flat" data-testid="infinity-2d">
      <canvas ref={ref} aria-hidden />
      <FinalLetter show={letter} />
      {!letter && (
        <button className="btn ghost" style={{ position: 'absolute', right: 'calc(12px + var(--sar))', bottom: 'calc(16px + var(--sab))', zIndex: 22 }} onClick={() => setLetter(true)}>
          Сразу к письму
        </button>
      )}
    </div>
  );
}
