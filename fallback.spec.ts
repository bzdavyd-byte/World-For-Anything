import { expect, test } from '@playwright/test';
import { collectErrors, saved } from './helpers';

test('без WebGL автоматически включается 2D-версия', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('./');
  const hasGL = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
  expect(hasGL).toBe(false);
  await page.getByTestId('skip-intro').click();
  await expect(page.getByTestId('map-2d')).toBeVisible();
  expect((await saved(page)).settings.quality).toBe('low');
  // даже если вручную выбрать High — сайт не ломается и показывает 2D
  await page.getByRole('button', { name: 'Настройки' }).click();
  await page.getByRole('button', { name: 'High' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('map-2d')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('island-stars').dispatchEvent('click');
  await expect(page.getByTestId('stars-2d')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('random').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors.filter((e) => !/WebGL|3D недоступно/.test(e))).toEqual([]);
});
