import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { SPECIAL } from '../content';
import { store, useSave } from '../lib/store';
import { audio } from '../lib/audio';
import { go } from '../lib/ui';

interface P { x: number; y: number; tx: number; ty: number; r: number; d: number; tw: number; hue: number }

/**
 * Вступление (Canvas 2D — одинаково лёгкое для всех устройств):
 * звёздное небо → частицы света → собираются в звезду → «камера» приближается → имя → текст → кнопка.
 */
export default function Intro() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { settings } = useSave();
  const [phase, setPhase] = useState(0); // 0 — небо, 1 — имя, 2 — текст, 3 — кнопка
  const reduced = settings.reducedMotion;

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const light = settings.quality === 'low';
    const sky = Array.from({ length: light ? 220 : 420 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, r: Math.random() * 1.2 + 0.2, tw: Math.random() * 6.28, z: Math.random() }));
    const parts: P[] = Array.from({ length: light ? 90 : 170 }, (_, i) => {
      const a = (i / 170) * Math.PI * 2 * 7 + Math.random();
      const rr = Math.pow(Math.random(), 0.6) * 0.06;
      return { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, tx: Math.cos(a) * rr, ty: Math.sin(a) * rr, r: Math.random() * 1.6 + 0.6, d: Math.random() * 0.8, tw: Math.random() * 6.28, hue: Math.random() };
    });
    const st = { sky: 0, parts: 0, gather: 0, star: 0, zoom: 1, drift: 0 };
    const tl = gsap.timeline();
    if (reduced) {
      Object.assign(st, { sky: 1, parts: 1, gather: 1, star: 1, zoom: 1.6 });
      setPhase(3);
    } else {
      tl.to(st, { sky: 1, duration: 2.2, ease: 'sine.out' })
        .to(st, { parts: 1, duration: 2.2, ease: 'sine.inOut' }, '-=0.8')
        .to(st, { gather: 1, duration: 3.2, ease: 'power2.inOut' }, '+=0.2')
        .to(st, { star: 1, duration: 1.2, ease: 'power2.out' }, '-=0.6')
        .to(st, { zoom: 1.6, duration: 3, ease: 'power2.inOut' }, '-=0.5')
        .call(() => setPhase(1), [], '-=1.6')
        .call(() => setPhase(2), [], '+=0.6')
        .call(() => setPhase(3), [], '+=4.2');
    }

    let raf = 0;
    let t0 = performance.now();
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.8);
      g.addColorStop(0, '#221a4a');
      g.addColorStop(0.5, '#151032');
      g.addColorStop(1, '#0b0920');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.36;
      const S = Math.min(w, h) * 0.5;

      // небо: при «приближении камеры» звёзды разъезжаются от центра
      for (const s of sky) {
        const k = 1 + (st.zoom - 1) * (0.4 + s.z);
        const x = cx + s.x * w * 0.6 * k;
        const y = cy + s.y * h * 0.7 * k;
        const a = st.sky * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.tw)));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.z > 0.85 ? '#EBCB91' : '#D6E5FF';
        ctx.beginPath();
        ctx.arc(x, y, s.r * (0.8 + s.z * 0.6), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      // частицы света
      if (st.parts > 0) {
        for (const p of parts) {
          const vis = Math.min(1, Math.max(0, st.parts * 1.6 - p.d));
          if (vis <= 0) continue;
          const gg = Math.min(1, Math.max(0, (st.gather * 1.3 - p.d * 0.3)));
          const e = gg * gg * (3 - 2 * gg);
          const wx = p.x + Math.sin(t * 0.4 + p.tw) * 0.03;
          const wy = p.y + Math.cos(t * 0.33 + p.tw) * 0.03;
          const sw = 1 - e;
          const ang = e * 2.5 + p.tw;
          const x = cx + ((wx * w * 0.5) * sw + (p.tx * Math.cos(ang) - p.ty * Math.sin(ang)) * S * e) * st.zoom ** 0.3;
          const y = cy + ((wy * h * 0.5) * sw + (p.tx * Math.sin(ang) + p.ty * Math.cos(ang)) * S * e) * st.zoom ** 0.3;
          const r = p.r * (1 + 0.4 * Math.sin(t * 3 + p.tw));
          ctx.globalAlpha = vis * (1 - st.star * 0.7) * 0.9;
          const pg = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
          pg.addColorStop(0, p.hue > 0.6 ? 'rgba(245,184,210,1)' : 'rgba(255,241,245,1)');
          pg.addColorStop(1, 'rgba(184,161,227,0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(x, y, r * 5, 0, 6.283);
          ctx.fill();
        }
      }
      // звезда
      if (st.star > 0) {
        const R = S * 0.16 * st.zoom * (1 + 0.04 * Math.sin(t * 2));
        ctx.globalAlpha = st.star;
        const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 3.4);
        halo.addColorStop(0, 'rgba(255,241,245,0.95)');
        halo.addColorStop(0.15, 'rgba(235,203,145,0.55)');
        halo.addColorStop(0.45, 'rgba(184,161,227,0.18)');
        halo.addColorStop(1, 'rgba(16,13,36,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 3.4, 0, 6.283);
        ctx.fill();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(t * 0.3) * 0.08);
        for (const [len, rot, wd, al] of [[R * 2.4, 0, R * 0.11, 1], [R * 1.4, Math.PI / 4, R * 0.07, 0.6]] as const) {
          ctx.rotate(rot);
          ctx.globalAlpha = st.star * al;
          ctx.fillStyle = '#FFF1F5';
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a - 0.5) * wd, Math.sin(a - 0.5) * wd);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.lineTo(Math.cos(a + 0.5) * wd, Math.sin(a + 0.5) * wd);
          }
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const vis = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else { t0 = performance.now() - 0; raf = requestAnimationFrame(draw); }
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      tl.kill();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [reduced, settings.quality]);

  const enter = () => {
    store.setIntroSeen();
    void audio.unlock(store.get().settings).then(() => audio.chime('magic'));
    go('map');
  };

  return (
    <div className="flat intro" data-testid="intro">
      <canvas ref={ref} aria-hidden />
      <button className="btn ghost" style={{ position: 'absolute', top: 'calc(12px + var(--sat))', right: 'calc(12px + var(--sar))', zIndex: 3, fontSize: 13 }} onClick={enter} data-testid="skip-intro">
        Пропустить
      </button>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', padding: '0 22px calc(36px + var(--sab))', textAlign: 'center', pointerEvents: 'none' }}>
        <AnimatePresence>
          {phase >= 1 && (
            <motion.h1 key="name" className="title-xl" style={{ marginBottom: 'clamp(12px, 3vh, 28px)', textShadow: '0 0 40px rgba(235,203,145,.35)' }}>
              {Array.from(SPECIAL.introName).map((ch, i) => (
                <motion.span key={i} style={{ display: 'inline-block' }} initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: i * 0.12, duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
                  {ch}
                </motion.span>
              ))}
            </motion.h1>
          )}
        </AnimatePresence>
        {phase >= 2 && (
          <motion.p className="prose" style={{ maxWidth: 560, margin: '0 0 clamp(18px, 4vh, 34px)', color: 'var(--ink-soft)', fontStyle: 'italic', fontSize: 'clamp(18px, 4.4vw, 23px)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
            {SPECIAL.introText.split(' ').map((wd, i, arr) => (
              <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduced ? 0 : i * (3.6 / arr.length), duration: 0.9 }}>
                {wd}{' '}
              </motion.span>
            ))}
          </motion.p>
        )}
        <div style={{ minHeight: 56, pointerEvents: 'auto' }}>
          {phase >= 3 && (
            <motion.button className="btn primary" onClick={enter} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9 }} data-testid="enter">
              {SPECIAL.introButton}
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
}
