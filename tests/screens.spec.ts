import { test } from '@playwright/test';
import { idsFor, seed } from './helpers';

// Скриншоты основных сцен для визуальной проверки: npm run screens → папка screenshots/
const sizes = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];
const scenes: { hash: string; quality: 'high' | 'medium' | 'low'; open?: number; wait?: number }[] = [
  { hash: 'map', quality: 'high' },
  { hash: 'stars', quality: 'high', open: 60 },
  { hash: 'garden', quality: 'high', open: 0 },
  { hash: 'museum', quality: 'high', open: 30 },
  { hash: 'tree', quality: 'high', open: 70 },
  { hash: 'letters', quality: 'high', open: 20 },
  { hash: 'map', quality: 'low' },
  { hash: 'stars', quality: 'low', open: 60 },
  { hash: 'garden', quality: 'low' },
  { hash: 'museum', quality: 'low', open: 30 },
  { hash: 'tree', quality: 'low', open: 70 },
  { hash: 'letters', quality: 'low' },
  { hash: 'infinity', quality: 'high', open: 1000, wait: 16000 },
];

test.describe('скриншоты', () => {
  for (const s of sizes) {
    test(`вступление ${s.name}`, async ({ page }) => {
      await page.setViewportSize(s);
      await page.goto('./');
      await page.waitForTimeout(12000);
      await page.screenshot({ path: `screenshots/${s.name}-intro.png` });
    });
    for (const sc of scenes) {
      test(`${sc.hash} ${sc.quality} ${s.name}`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize(s);
        await seed(page, { quality: sc.quality, opened: idsFor(sc.open ?? 0), reducedMotion: false });
        await page.goto(`./#/${sc.hash}`);
        await page.waitForTimeout(sc.wait ?? 5000);
        await page.screenshot({ path: `screenshots/${s.name}-${sc.hash}-${sc.quality}.png` });
      });
    }
  }
});
