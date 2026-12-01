import type { Page } from '@playwright/test';

export const KEY = 'alesya-universe:v1';

export function idsFor(n: number) {
  const pad = (i: number) => String(i).padStart(3, '0');
  const out: string[] = [];
  for (let i = 1; i <= Math.min(n, 300); i++) out.push(`star-${pad(i)}`);
  for (let i = 1; i <= Math.min(n, 200); i++) out.push(`garden-${pad(i)}`);
  for (let i = 1; i <= Math.min(n, 150); i++) out.push(`museum-${pad(i)}`, `letter-${pad(i)}`);
  for (let i = 1; i <= Math.min(n, 200); i++) out.push(`tree-${pad(i)}`);
  return out;
}

/** Заполняет localStorage до загрузки приложения. */
export async function seed(page: Page, opts: { quality?: 'high' | 'medium' | 'low'; opened?: string[]; introSeen?: boolean; reducedMotion?: boolean } = {}) {
  await page.addInitScript(
    ([key, o]) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem(
        key as string,
        JSON.stringify({
          version: 1,
          introSeen: (o as { introSeen?: boolean }).introSeen ?? true,
          opened: (o as { opened?: string[] }).opened ?? [],
          favorites: [],
          garden: [],
          settings: { quality: (o as { quality?: string }).quality ?? 'low', qualityAuto: false, volume: 0.5, music: true, ambience: true, reducedMotion: (o as { reducedMotion?: boolean }).reducedMotion ?? true },
        }),
      );
    },
    [KEY, opts] as const,
  );
}

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function saved(page: Page) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
}
