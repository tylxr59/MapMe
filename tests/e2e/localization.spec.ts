// Runs after core.spec.ts, which completes first-run setup.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './axe.js';

const languages = [
  { code: 'zh', lang: 'zh-Hans', dir: 'ltr', add: '添加地点', general: '常规设置' },
  { code: 'hi', lang: 'hi', dir: 'ltr', add: 'जगह जोड़ें', general: 'सामान्य सेटिंग' },
  { code: 'es', lang: 'es', dir: 'ltr', add: 'Añadir lugar', general: 'Ajustes generales' },
  { code: 'ar', lang: 'ar', dir: 'rtl', add: 'إضافة مكان', general: 'الإعدادات العامة' }
];

async function useLanguage(page: Page, value: string) {
  await page
    .context()
    .addCookies([{ name: 'mapme.locale', value, url: 'http://127.0.0.1:4173', sameSite: 'Lax' }]);
}

test.use({ reducedMotion: 'reduce' });

for (const { code, lang, dir, add, general } of languages) {
  test(`renders accessibly in ${code}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) errors.push(message.text());
    });
    await useLanguage(page, code);

    // The server has to send the right language before any script runs.
    const html = await (await page.request.get('/')).text();
    expect(html).toContain(`<html lang="${lang}" dir="${dir}"`);
    expect(html).toContain(add);

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await expect(page.locator('.leaflet-container')).toBeVisible();
      await expect(page.getByRole('button', { name: add })).toBeVisible();
      await expectAccessible(page, `${code} home at ${width}px`);
      for (const path of ['general', 'categories', 'lists', 'data']) {
        await page.goto(`/manage/${path}`);
        await expectAccessible(page, `${code} ${path} at ${width}px`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow, `${code} ${path} at ${width}px scrolls sideways`).toBeLessThanOrEqual(0);
      }
    }
    await page.goto('/manage/general');
    await expect(page.getByRole('heading', { level: 1, name: general })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('follows the browser language until one is chosen', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'es-MX' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/manage/general');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'es');

  const picker = page.getByRole('combobox');
  await expect(picker).toHaveValue('');
  await picker.selectOption('ar');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الإعدادات العامة');
  await page.reload();
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(picker).toHaveValue('ar');

  await picker.selectOption('');
  await expect(html).toHaveAttribute('lang', 'es');
  await expect(html).toHaveAttribute('dir', 'ltr');
  await context.close();
});

test('mirrors the layout for right-to-left languages', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await useLanguage(page, 'ar');
  await page.goto('/');
  const sidebar = (await page.locator('.sidebar').boundingBox())!;
  expect(sidebar.x + sidebar.width).toBe(1280);
  await page.locator('.place-row').first().click();
  await expect(page.locator('.panel .details')).toBeVisible();
  await expect.poll(async () => (await page.locator('.panel').boundingBox())?.x).toBe(0);
  await expect(page.locator('.mapme-marker-wrap.is-selected')).toBeInViewport();
  await expectAccessible(page, 'ar details');
});

test('translates default names without renaming them for everyone', async ({ page }) => {
  await useLanguage(page, 'es');
  await page.goto('/manage/categories');
  const card = page.locator('.category-card').filter({ hasText: 'Restaurante' });
  await card.locator('summary').first().click();
  await expect(card.getByLabel('Nombre')).toHaveValue('Restaurante');
  await card.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios de la categoría guardados.')).toBeVisible();

  await useLanguage(page, 'en');
  await page.reload();
  await expect(page.locator('.category-name', { hasText: /^\s*Restaurant\s*$/ })).toBeVisible();

  // Renaming to an existing name explains the problem instead of showing a database error.
  await page.goto('/manage/lists');
  await page.getByRole('button', { name: 'Add list' }).click();
  await page.locator('#new-list').getByLabel('Name').fill('Visited');
  await page.locator('#new-list').getByRole('button', { name: 'Add list' }).click();
  await expect(page.getByText('That name is already in use.')).toBeVisible();
});

test('translates connection failures', async ({ page }) => {
  await useLanguage(page, 'es');
  await page.goto('/manage/data');
  await page.route('**/api/backups', (route) => route.abort());
  await page.getByRole('button', { name: 'Crear copia de seguridad' }).click();
  await expect(page.getByRole('status')).toContainText(['Error al crear la copia de seguridad']);
});
