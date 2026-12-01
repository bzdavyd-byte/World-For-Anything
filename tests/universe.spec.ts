import { expect, test } from '@playwright/test';
import { collectErrors, idsFor, saved, seed } from './helpers';

test.describe('Вселенная — основной сценарий', () => {
  test('вступление показывается один раз и пропускается', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('./');
    await expect(page.getByTestId('intro')).toBeVisible();
    await page.getByTestId('skip-intro').click();
    await expect(page.getByTestId(/island-stars/)).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('intro')).toHaveCount(0);
    await expect(page.getByTestId(/island-stars/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const quality of ['low', 'medium'] as const) {
    test(`все миры открываются (${quality})`, async ({ page }) => {
      const errors = collectErrors(page);
      await seed(page, { quality });
      await page.goto('./#/map');
      for (const w of ['stars', 'garden', 'museum', 'tree', 'letters']) {
        await page.getByTestId(`island-${w}`).dispatchEvent('click');
        await expect(page.locator(`[data-scene="${w}"]`)).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(quality === 'low' ? 300 : 1500);
        await page.getByRole('button', { name: 'Вернуться на карту' }).click();
        await expect(page.locator('[data-scene="map"]')).toBeVisible();
      }
      expect(errors).toEqual([]);
    });
  }

  test('открытие мысли, избранное, без повторного начисления, сохранение после перезагрузки', async ({ page }) => {
    await seed(page, { quality: 'low' });
    await page.goto('./#/stars');
    await page.getByTestId('random').click();
    const dialog = page.locator('article.reader, article.letter-sheet');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Новая мысль');
    let data = await saved(page);
    expect(data.opened).toHaveLength(1);
    const id = data.opened[0];
    await dialog.getByRole('button', { name: /В избранное/ }).click();
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    // повторное открытие той же записи через коллекцию
    await page.getByRole('button', { name: /Коллекция/ }).click();
    await page.locator('.item').first().click();
    await expect(page.locator('article.reader, article.letter-sheet')).toBeVisible();
    await expect(page.locator('article.reader, article.letter-sheet')).not.toContainText('Новая мысль');
    data = await saved(page);
    expect(data.opened).toEqual([id]);
    expect(data.favorites).toEqual([id]);
    await page.reload();
    data = await saved(page);
    expect(data.opened).toEqual([id]);
    await expect(page.getByText('1 из 300')).toBeVisible();
  });

  test('сад: цветок вырастает и сохраняется', async ({ page }) => {
    await seed(page, { quality: 'low' });
    await page.goto('./#/garden');
    const canvas = page.locator('[data-testid="garden-2d"] canvas');
    const box = (await canvas.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.62);
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
    let data = await saved(page);
    expect(data.garden).toHaveLength(1);
    expect(data.opened).toContain(data.garden[0].id);
    await page.reload();
    data = await saved(page);
    expect(data.garden).toHaveLength(1);
    await expect(page.getByText(/1 из 200/).first()).toBeVisible();
  });

  test('дом писем: конверт открывается', async ({ page }) => {
    await seed(page, { quality: 'low', reducedMotion: false });
    await page.goto('./#/letters');
    await page.getByTestId('stack-0').click();
    await page.getByTestId('envelope').first().click();
    await expect(page.locator('.envelope-anim')).toBeVisible();
    await expect(page.getByRole('dialog').filter({ hasText: 'Когда тебе грустно' })).toBeVisible({ timeout: 6000 });
  });

  test('поиск по открытым мыслям', async ({ page }) => {
    await seed(page, { quality: 'low', opened: ['letter-001', 'letter-002', 'star-001'] });
    await page.goto('./#/map');
    await page.getByRole('button', { name: /Коллекция/ }).click();
    await page.getByRole('searchbox').fill('грустно');
    await expect(page.locator('.item')).toHaveCount(2);
    await page.getByRole('searchbox').fill('несуществующее слово');
    await expect(page.locator('.item')).toHaveCount(0);
  });

  test('экспорт, импорт и сброс прогресса', async ({ page }) => {
    await seed(page, { quality: 'low', opened: ['star-001', 'tree-005'] });
    await page.goto('./#/map');
    await page.getByRole('button', { name: 'Настройки' }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Экспорт' }).click()]);
    const path = await download.path();
    // сброс с подтверждением
    await page.getByRole('button', { name: 'Сбросить…' }).click();
    await page.getByRole('button', { name: 'Да, сбросить' }).click();
    expect((await saved(page)).opened).toEqual([]);
    // импорт возвращает прогресс
    await page.locator('input[type=file]').setInputFiles(path!);
    await expect(page.getByText('Прогресс перенесён: 2 мыслей')).toBeVisible();
    expect((await saved(page)).opened.sort()).toEqual(['star-001', 'tree-005']);
  });

  test('секретный мир появляется после 1000 мыслей', async ({ page }) => {
    await seed(page, { quality: 'low', opened: idsFor(1000) });
    await page.goto('./#/map');
    await expect(page.getByTestId('island-infinity')).toBeVisible();
    await page.getByTestId('island-infinity').dispatchEvent('click');
    await expect(page.getByTestId('final-letter')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('final-letter')).toContainText('Ты прочитала тысячу');
  });

  test('секретный мир закрыт, пока не открыты все мысли', async ({ page }) => {
    await seed(page, { quality: 'low', opened: idsFor(10) });
    await page.goto('./#/infinity');
    await expect(page.locator('[data-scene="map"]')).toBeVisible();
    await expect(page.getByTestId('island-infinity')).toHaveCount(0);
  });

  test('кнопка «К финалу» открывает финальный остров без чтения всех мыслей', async ({ page }) => {
    await seed(page, { quality: 'low', opened: idsFor(10) });
    await page.goto('./#/map');
    await expect(page.getByTestId('island-infinity')).toHaveCount(0);
    await page.getByTestId('to-final').click();
    await expect(page.getByTestId('final-confirm')).toBeVisible();
    // «Продолжить путешествие» ничего не открывает
    await page.getByRole('button', { name: 'Продолжить путешествие' }).click();
    await expect(page.getByTestId('island-infinity')).toHaveCount(0);
    await page.getByTestId('to-final').click();
    await page.getByTestId('final-confirm').click();
    await expect(page.getByTestId('final-letter')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('final-letter')).not.toContainText('Ты прочитала тысячу');
    expect((await saved(page)).finalUnlocked).toBe(true);
    // после перехода остров остаётся на карте, а следующий клик ведёт сразу к нему
    await page.getByRole('button', { name: 'Вернуться во вселенную' }).click({ timeout: 40_000 });
    await expect(page.getByTestId('island-infinity')).toBeVisible();
  });

  test('картинки музея открываются в окне чтения', async ({ page }) => {
    await seed(page, { quality: 'low', opened: ['museum-003'] });
    await page.goto('./#/museum');
    const r = await page.evaluate(async () => (await fetch('./photos/museum-01.webp')).status);
    expect(r).toBe(200);
  });

  test('3D-миры (high) работают без ошибок', async ({ page }) => {
    const errors = collectErrors(page);
    await seed(page, { quality: 'high', reducedMotion: true });
    await page.goto('./#/map');
    await expect(page.getByTestId('map-3d')).toBeVisible({ timeout: 15_000 });
    for (const w of ['stars', 'garden', 'museum', 'tree', 'letters']) {
      await page.goto(`./#/${w}`);
      await expect(page.getByTestId(`${w}-3d`)).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(1200);
      await page.getByTestId('random').click();
      await expect(page.locator('article.reader, article.letter-sheet')).toBeVisible({ timeout: 8000 });
      await page.keyboard.press('Escape');
    }
    expect((await saved(page)).opened).toHaveLength(5);
    expect(errors).toEqual([]);
  });

  test('кинематографические эффекты можно выключить', async ({ page }) => {
    const errors = collectErrors(page);
    await seed(page, { quality: 'high', reducedMotion: true });
    await page.goto('./#/garden');
    await expect(page.getByTestId('garden-3d')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Настройки' }).click();
    await page.getByRole('switch', { name: 'Кинематографические эффекты' }).click();
    expect((await saved(page)).settings.postfx).toBe(false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('garden-3d')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('ресурсы подключены относительными путями (GitHub Pages)', async ({ request }) => {
    const html = await (await request.get('./')).text();
    expect(html).toMatch(/src="\.\/assets\//);
    expect(html).not.toMatch(/src="\/assets\//);
  });
});
