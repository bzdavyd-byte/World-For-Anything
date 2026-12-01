/* Оригинальные тонколинейные иконки. */
import type { SVGProps } from 'react';

const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true } as const;
type P = SVGProps<SVGSVGElement>;

export const IconBack = (p: P) => (<svg {...base} {...p}><path d="M14.5 5.5 8 12l6.5 6.5" /></svg>);
export const IconMap = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="2.2" /><circle cx="5" cy="7" r="1.6" /><circle cx="19" cy="7" r="1.6" /><circle cx="6.5" cy="18" r="1.6" /><circle cx="17.5" cy="18" r="1.6" /><path d="M6.4 7.8 10 10.8M17.6 7.8 14 10.8M7.6 16.9l2.7-3.3M16.4 16.9l-2.7-3.3" opacity=".6" /></svg>);
export const IconSpark = (p: P) => (<svg {...base} {...p}><path d="M12 3.5 13.8 10 20.5 12 13.8 14 12 20.5 10.2 14 3.5 12 10.2 10Z" /></svg>);
export const IconHeart = ({ filled, ...p }: P & { filled?: boolean }) => (<svg {...base} {...p}><path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10Z" fill={filled ? 'currentColor' : 'none'} /></svg>);
export const IconBook = (p: P) => (<svg {...base} {...p}><path d="M4.5 5.5c2.8-1 5.3-.7 7.5 1 2.2-1.7 4.7-2 7.5-1v13c-2.8-1-5.3-.7-7.5 1-2.2-1.7-4.7-2-7.5-1Z" /><path d="M12 6.5v13" /></svg>);
export const IconGear = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></svg>);
export const IconClose = (p: P) => (<svg {...base} {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>);
export const IconSound = ({ off, ...p }: P & { off?: boolean }) => (<svg {...base} {...p}><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />{off ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />}</svg>);
export const IconDice = (p: P) => (<svg {...base} {...p}><path d="M12 3.2 19.5 7.5v9L12 20.8 4.5 16.5v-9Z" /><path d="M4.5 7.5 12 11.8l7.5-4.3M12 11.8v9" /><circle cx="12" cy="7.3" r=".6" fill="currentColor" /><circle cx="8" cy="13.5" r=".6" fill="currentColor" /><circle cx="16" cy="13.5" r=".6" fill="currentColor" /></svg>);
export const IconLeaf = (p: P) => (<svg {...base} {...p}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19 13 11" /></svg>);
export const IconFlower = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="9" r="2" /><path d="M12 7c-1.5-3 1.5-4.5 0-4.5S10.5 4 12 7ZM14 9c3-1.5 4.5 1.5 4.5 0S17 7.5 14 9ZM10 9c-3-1.5-4.5 1.5-4.5 0S7 7.5 10 9ZM12 11c-1.5 3 1.5 4.5 0 4.5S10.5 14 12 11Z" /><path d="M12 15.5v6M12 19c-2-.3-3.3-1.3-4-3M12 19c2-.3 3.3-1.3 4-3" /></svg>);
export const IconEye = (p: P) => (<svg {...base} {...p}><path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.6" /></svg>);
export const IconSeason = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17M12 12c3-4 6-4 8.5-3M12 12c-3 4-6 4-8.5 3" /></svg>);
export const IconLetter = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="6" width="17" height="12" rx="1.5" /><path d="m4 7 8 6 8-6" /></svg>);

export function Ornament(p: P) {
  return (
    <svg viewBox="0 0 120 18" className="ornament" aria-hidden {...p}>
      <path d="M2 9h44M74 9h44" stroke="currentColor" strokeWidth="1" opacity=".6" />
      <path d="M60 1.5 62.6 7 68.5 9 62.6 11 60 16.5 57.4 11 51.5 9 57.4 7Z" fill="currentColor" />
      <circle cx="49" cy="9" r="1.4" fill="currentColor" />
      <circle cx="71" cy="9" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function ProgressRing({ value, color = '#EBCB91' }: { value: number; color?: string }) {
  const r = 10.5;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 26 26" className="ring" aria-hidden>
      <circle cx="13" cy="13" r={r} fill="none" stroke="rgba(255,241,245,.15)" strokeWidth="2" />
      <circle cx="13" cy="13" r={r} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray={`${c * Math.min(1, value)} ${c}`} transform="rotate(-90 13 13)" />
    </svg>
  );
}
