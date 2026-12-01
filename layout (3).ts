import { rng } from '../../lib/rng';

export interface StarLayout { az: number; el: number; mag: number; group: number }

export const STAR_COUNT = 300;
export const GROUP_SIZE = 15;
export const AZ_SPAN = 1.85; // ±рад по горизонтали
export const EL_MIN = 0.08;
export const EL_MAX = 1.2;

/** 20 созвездий по 15 звёзд; раскладка детерминирована и одинакова для 2D и 3D. */
export const STARS: StarLayout[] = (() => {
  const r = rng(2024);
  const groups = 20;
  const centers: { az: number; el: number }[] = [];
  // распределяем центры созвездий по сетке с джиттером
  const cols = 5, rows = 4;
  for (let gy = 0; gy < rows; gy++)
    for (let gx = 0; gx < cols; gx++) {
      const az = -AZ_SPAN + ((gx + 0.5 + (r() - 0.5) * 0.5) / cols) * AZ_SPAN * 2;
      const el = EL_MIN + 0.06 + ((gy + 0.5 + (r() - 0.5) * 0.4) / rows) * (EL_MAX - EL_MIN - 0.12);
      centers.push({ az, el });
    }
  // перемешиваем порядок, чтобы соседние категории не стояли рядом
  for (let i = centers.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [centers[i], centers[j]] = [centers[j], centers[i]];
  }
  const out: StarLayout[] = [];
  for (let g = 0; g < groups; g++) {
    const c = centers[g];
    // созвездие — изогнутая «нить» с ответвлениями
    let az = c.az - 0.16, el = c.el - 0.08;
    let dir = r() * Math.PI * 2;
    for (let k = 0; k < GROUP_SIZE; k++) {
      dir += (r() - 0.5) * 1.3;
      az += Math.cos(dir) * 0.085;
      el += Math.sin(dir) * 0.065;
      // мягко возвращаем к центру
      az += (c.az - az) * 0.1;
      el += (c.el - el) * 0.1;
      out.push({ az: Math.max(-AZ_SPAN, Math.min(AZ_SPAN, az)), el: Math.max(EL_MIN, Math.min(EL_MAX, el)), mag: 0.6 + r() * 0.8, group: g });
    }
  }
  return out;
})();

/** Пары соседних звёзд одного созвездия — линии рисуются, когда обе открыты. */
export const STAR_LINKS: [number, number][] = (() => {
  const links: [number, number][] = [];
  for (let g = 0; g < STAR_COUNT / GROUP_SIZE; g++)
    for (let k = 1; k < GROUP_SIZE; k++) links.push([g * GROUP_SIZE + k - 1, g * GROUP_SIZE + k]);
  return links;
})();
