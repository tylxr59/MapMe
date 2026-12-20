// Runs after core.spec.ts, which completes first-run setup and adds a place.
import { expect, test } from '@playwright/test';
import { expectAccessible } from './axe.js';

test.use({ reducedMotion: 'reduce' });

const places = `name,latitude,longitude,category,list,rating,favorite,archived,description
Keyboard Pier,10,10,Scenic,Visited,4,true,false,Bring a coat
Quiet Archive,10.5,10.5,Photography,Visited,2,false,true,
Cluster One,30,30,Other,Visited,,false,false,
Cluster Two,30.0001,30.0001,Other,Visited,,false,false,
Cluster Three,30.0002,30.0002,Other,Visited,,false,false,
`;

test.beforeAll(async ({ playwright }) => {
  const baseURL = 'http://127.0.0.1:4173';
  const request = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: baseURL }
  });
  const file = { name: 'places.csv', mimeType: 'text/csv', buffer: Buffer.from(places) };
  const staged = await request.post('/api/imports/preview', { multipart: { file } });
  const { preview } = await staged.json();
  // Retries run this again. The server skips places that are already there.
  const include = preview.records.map((record: { index: number }) => record.index);
  const saved = await request.post(`/api/imports/${preview.token}/commit`, { data: { include } });
  expect(saved.ok()).toBe(true);
  await request.dispose();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility violations in ${colorScheme} mode`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.locator('img.leaflet-tile').first()).toBeVisible();
    await expectAccessible(page, 'home');
    // Axe cannot always measure text over map tiles, so check the credit links directly.
    const creditLink = page.locator('.leaflet-control-attribution a').first();
    await expect(creditLink).toHaveCSS('text-decoration-line', 'underline');

    await page.goto('/?archived=true');
    await expect(page.locator('.place-row')).toHaveCount(1);
    await expectAccessible(page, 'archived places');
    await page.goto('/');

    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.locator('.chip.category').first().click();
    await expect(page).toHaveURL(/categories=/);
    await expect(page.getByText('No matching places')).toBeVisible();
    await expectAccessible(page, 'filters with no matches');

    await page.goto('/');
    await page.locator('.place-row').first().click();
    await expect(page.locator('.details')).toBeVisible();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Favorite', exact: true }).focus();
    await expectAccessible(page, 'place details');

    await page.getByRole('button', { name: 'Edit place' }).click();
    await page.getByRole('button', { name: 'Add link' }).click();
    await expectAccessible(page, 'place editor');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open sidebar' }).click();
    await expectAccessible(page, 'mobile sidebar');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/manage/categories');
    await page.getByRole('button', { name: 'Add category' }).click();
    await page.locator('.category-card > summary').first().click();
    await page.locator('.danger-disclosure > summary').first().click();
    await expectAccessible(page, 'categories');

    await page.goto('/manage/lists');
    await page.getByRole('button', { name: 'Add list' }).click();
    const customList = page
      .locator('.list-card')
      .filter({ has: page.locator('.list-name', { hasText: 'Visited' }) });
    await customList.locator('> summary').click();
    await customList.locator('.danger-disclosure > summary').click();
    await expectAccessible(page, 'lists');

    await page.goto('/manage/data');
    await page.getByLabel('Import file').setInputFiles({
      name: 'places.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('name,latitude,longitude\nPier,42.1,-71.1\nBroken,99,0\n')
    });
    await page.getByRole('button', { name: 'Preview import' }).click();
    await expect(page.getByText('Latitude: must be at most 90')).toBeVisible();
    await page.getByRole('button', { name: 'Create backup' }).click();
    await expect(page.getByRole('link', { name: /^Download mapme-/ }).first()).toBeVisible();
    await expectAccessible(page, 'data');

    await page.goto('/missing');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expectAccessible(page, 'error page');
  });
}

test('moves focus into the details panel and back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const row = page.locator('.place-row').first();
  await row.focus();
  await page.keyboard.press('Enter');
  const heading = page.locator('.details h2');
  await expect(heading).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.details')).toHaveCount(0);
  await expect(row).toBeFocused();

  // The same works from a pin on the map.
  const pin = page.getByRole('button', { name: 'Keyboard Pier · Favorite' });
  for (const key of ['Enter', 'Space']) {
    await pin.press(key);
    await expect(heading).toBeFocused();
    await expect(heading).toHaveText('Keyboard Pier');
    if (key === 'Enter') await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Edit place' }).press('Enter');
  await expect(page.locator('.editor h2')).toBeFocused();
  // Escape must not discard an edit in progress.
  await page.keyboard.press('Escape');
  await expect(page.locator('.editor')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).press('Enter');
  await expect(heading).toBeFocused();
});

test('keeps focus on the Add place and sidebar controls that were used', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const add = page.getByRole('button', { name: 'Add place' });
  await add.press('Enter');
  await expect(page.locator('.editor h2')).toBeFocused();
  await page.getByRole('button', { name: 'Cancel' }).press('Enter');
  await expect(add).toBeFocused();

  const collapse = page.getByRole('button', { name: 'Collapse sidebar' });
  const open = page.getByRole('button', { name: 'Open sidebar' });
  await collapse.press('Enter');
  await expect(open).toBeFocused();
  await open.press('Enter');
  await expect(collapse).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await open.press('Enter');
  await expect(collapse).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

test('names clusters and opens them from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const key of ['Enter', 'Space']) {
    await page.goto('/?categories=00000000-0000-4000-8000-000000000008');
    await page.evaluate(() =>
      localStorage.setItem('mapme.viewport', JSON.stringify({ center: [30, 30], zoom: 6 }))
    );
    await page.reload();
    const group = page.locator('.leaflet-container').getByRole('button', { name: '3 places' });
    await group.press(key);
    await expect(page.getByRole('button', { name: 'Cluster One' }).last()).toBeVisible();
    await expect(group).toHaveCount(0);
  }
});

test('moves focus into the mobile sidebar when opening filters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'More filters' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeFocused();
  await expect(page.locator('#advanced-filters')).toBeVisible();
});

test('lets keyboard users skip to the main content', async ({ page }) => {
  for (const [path, name] of [
    ['/', 'Skip to map'],
    ['/manage/general', 'Skip to main content']
  ]) {
    await page.goto(path);
    const skip = page.getByRole('link', { name });
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS('clip-path', 'none');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.locator('main :focus')).toHaveCount(1);
  }
});

test('announces results and confirmations', async ({ page }) => {
  await page.goto('/?q=nothing-matches-this');
  await expect(page.getByRole('status').filter({ hasText: '0 places' })).toHaveCount(1);

  await page.goto('/');
  await page.locator('.place-row').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const hint = page.getByRole('status').filter({ hasText: 'permanently delete' });
  await expect(hint).toHaveCount(1);
  await page.locator('.details').getByRole('button', { name: 'Cancel' }).click();
  await expect(hint).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeFocused();
});

// Last, because it switches the shared test instance to password access and back.
test('reports sign-in errors accessibly', async ({ page }) => {
  await page.goto('/manage/general');
  await page.getByRole('radio', { name: /^Password/ }).check();
  await page.getByLabel('New password', { exact: true }).fill('correct horse');
  await page.getByLabel('Confirm new password').fill('correct horse');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('General settings saved.')).toBeVisible();

  await page.context().clearCookies();
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expectAccessible(page, 'sign in');
  const password = page.getByLabel('Password');
  await password.fill('wrong password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Incorrect password.');
  await expect(password).toHaveAttribute('aria-describedby', 'login-error');
  await expectAccessible(page, 'sign-in error');

  await page.getByLabel('Language').selectOption('es');
  await expect(page.getByRole('heading', { name: 'Inicia sesión en tu mapa' })).toBeVisible();
  await page.getByLabel('Contraseña').fill('correct horse');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.locator('.leaflet-container')).toBeVisible();

  await page.goto('/manage/general');
  await page.getByRole('radio', { name: /^Sin inicio de sesión/ }).check();
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await expect(page.getByText('Ajustes generales guardados.')).toBeVisible();
});
