import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, SPECIAL } from '../../content';
import { PREFIX, useSave, worldProgress } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { IconSeason } from '../../ui/icons';
import { StarField, useSize } from '../flat2d';
import { SEASONS, TREE, currentSeason } from './layout';

const LEAF = 'M0 0 Q 7 -6 0 -16 Q -7 -6 0 0Z';

/** Лёгкая версия дерева: SVG по той же раскладке ветвей и листьев (вид спереди). */
export default function Tree2D({ reduced }: SceneProps) {
  const { w, h } = useSize();
  const data = useSave();
  const [season, setSeason] = useState(currentSeason());
  const [fall, setFall] = useState<{ i: number; x: number; y: number; n: number } | null>(null);
  const openedIdx = useMemo(() => {
    const s = new Set<number>();
    CONTENT.tree.forEach((e, i) => data.opened.includes(e.id) && s.add(i));
    return s;
  }, [data.opened]);
  const glow = worldProgress(data, 'tree').opened / 200;

  // проекция: x → экран, y → вверх
  const span = Math.max(TREE.bounds.maxX - TREE.bounds.minX, 1);
  const avail = { w: w - 24, h: h - 260 };
  const k = Math.min(avail.w / (span + 1), avail.h / (TREE.bounds.maxY + 1.6));
  const baseY = 90 + avail.h * 0.96;
  const X = (x: number, z = 0) => w / 2 + (x + z * 0.18) * k;
  const Y = (y: number, z = 0) => baseY - y * k + z * k * 0.08;

  const pick = (i: number) => {
    const l = TREE.leaves[i];
    setFall({ i, x: X(l.p[0], l.p[2]), y: Y(l.p[1], l.p[2]), n: Date.now() });
    reveal(CONTENT.tree[i].id, reduced ? 0 : 1500);
  };
  useFocusRequest(PREFIX.tree, (id) => {
    const i = CONTENT.tree.findIndex((e) => e.id === id);
    if (i >= 0) pick(i);
  });
  const S = SEASONS[season];
  const order = useMemo(() => TREE.leaves.map((l, i) => ({ i, z: l.p[2] })).sort((a, b) => a.z - b.z), []);

  return (
    <div className="flat" data-testid="tree-2d">
      <svg className="scene" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Дерево благодарности">
        <defs>
          <linearGradient id="t-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#120e2e" />
            <stop offset=".6" stopColor="#4a3a7e" />
            <stop offset="1" stopColor="#8a6fae" />
          </linearGradient>
          <radialGradient id="t-glow">
            <stop offset="0" stopColor={S.canopy} stopOpacity={0.35 + glow * 0.4} />
            <stop offset="1" stopColor={S.canopy} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="t-rock" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6d5a8e" />
            <stop offset="1" stopColor="#1e1736" />
          </linearGradient>
          <linearGradient id="t-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#cfe2ff" stopOpacity=".9" />
            <stop offset="1" stopColor="#8fb0e8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width={w} height={h} fill="url(#t-sky)" />
        <StarField w={w} h={h * 0.6} count={120} seed={8} />
        <circle cx={w / 2} cy={Y(TREE.bounds.maxY * 0.7)} r={Math.max(w, h) * 0.35} fill="url(#t-glow)" />
        {/* остров */}
        <path d={`M${X(-4.2)} ${baseY} L${X(4.2)} ${baseY} L${X(2.4)} ${baseY + k * 1.8} L${X(0.6)} ${baseY + k * 3} L${X(-1.6)} ${baseY + k * 2.2} Z`} fill="url(#t-rock)" />
        <ellipse cx={w / 2} cy={baseY} rx={k * 4.25} ry={k * 0.45} fill="#6f9f8c" />
        <rect x={X(2.6)} y={baseY + 4} width={k * 0.5} height={k * 2.5} fill="url(#t-water)" className="tw" />
        {/* ветви */}
        <g stroke="#5c4466" strokeLinecap="round">
          {TREE.branches.map((b, i) => (
            <line key={i} x1={X(b.a[0], b.a[2])} y1={Y(b.a[1], b.a[2])} x2={X(b.b[0], b.b[2])} y2={Y(b.b[1], b.b[2])} strokeWidth={Math.max(1.2, b.r0 * k * 1.6)} />
          ))}
        </g>
        {/* крона */}
        <g opacity=".55">
          {TREE.canopy.map((c, i) => (
            <circle key={i} cx={X(c.p[0], c.p[2])} cy={Y(c.p[1], c.p[2])} r={c.s * k * 0.9} fill={S.canopy} />
          ))}
        </g>
        {/* сердце дерева — пасхалка */}
        <circle cx={X(0)} cy={Y(1.1)} r={Math.max(10, k * 0.3)} fill="#ffcf8a" opacity={0.25 + glow * 0.5} className="hit" onClick={() => egg('leaf', SPECIAL.eggs.leaf)} />
        {/* листья */}
        {order.map(({ i }) => {
          const l = TREE.leaves[i];
          const o = openedIdx.has(i);
          const hidden = fall?.i === i && Date.now() - fall.n < 2200;
          return (
            <g key={i} transform={`translate(${X(l.p[0], l.p[2])} ${Y(l.p[1], l.p[2])}) rotate(${(l.rot * 57) % 360}) scale(${(k / 34) * l.s})`} className="hit leaf2d" onClick={() => pick(i)} opacity={hidden ? 0 : 1}>
              <circle r="12" fill="transparent" />
              <path d={LEAF} fill={o ? '#fff0b0' : S.leaf[i % 4]} stroke={o ? '#fff1c9' : 'rgba(0,0,0,.15)'} strokeWidth=".8" />
            </g>
          );
        })}
      </svg>
      <AnimatePresence>
        {fall && (
          <motion.div
            key={fall.n}
            style={{ position: 'absolute', left: fall.x - 14, top: fall.y - 14, width: 28, height: 28, pointerEvents: 'none', zIndex: 5 }}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            animate={{ x: [0, 30, -20, 10], y: [0, h * 0.15, h * 0.3, h * 0.42 - (fall.y - h * 0.5)], rotate: [0, 120, 260, 360], opacity: [1, 1, 1, 0] }}
            transition={{ duration: reduced ? 0.2 : 1.6, ease: 'easeInOut' }}
          >
            <svg viewBox="-10 -18 20 20" width="28" height="28"><path d={LEAF} fill={S.leaf[fall.i % 4]} /></svg>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="world-controls">
        <button className="btn" onClick={() => setSeason((s) => (s + 1) % 4)} aria-label="Сменить время года">
          <IconSeason /> {S.name}
        </button>
      </div>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>Коснись листа — он станет письмом</div>
    </div>
  );
}
