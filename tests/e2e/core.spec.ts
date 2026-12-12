import { expect, test } from '@playwright/test';

test('completes first-run setup without container configuration', async ({ page }) => {
  const blocked = await page.request.post('/setup', {
    headers: { origin: 'https://untrusted.example' },
    form: {
      origin: 'http://127.0.0.1:4173',
      authMode: 'none'
    }
  });
  expect(blocked.status()).toBe(403);

  await page.goto('/');
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole('heading', { name: 'Make MapMe yours' })).toBeVisible();
  await expect(page.getByLabel('Public address')).toHaveValue('http://127.0.0.1:4173');
  await page.getByText('No sign-in', { exact: true }).click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4173/');
  await expect(page.locator('.leaflet-container')).toBeVisible();
});

test('rejects cross-origin form mutations', async ({ request }) => {
  const response = await request.post('/?/favoritePlace', {
    headers: { origin: 'https://attacker.example' },
    form: {
      id: '00000000-0000-4000-8000-000000000000',
      isFavorite: 'true'
    }
  });
  expect(response.status()).toBe(403);
});

test('centers the initial map on the user location', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 42.3601, longitude: -71.0589 });
  await page.goto('/');
  await expect(page.locator('.leaflet-container')).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const saved = localStorage.getItem('mapme.viewport');
        return saved ? JSON.parse(saved) : null;
      })
    )
    .toMatchObject({
      center: [42.3601, -71.0589],
      zoom: 13
    });
});

test('shows tile loading progress during the initial map load', async ({ page }) => {
  let releaseTiles: () => void = () => {};
  const tileGate = new Promise<void>((resolve) => {
    releaseTiles = resolve;
  });

  await page.route('**/api/tiles/**', async (route) => {
    await tileGate;
    await route.continue();
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const status = page.getByTestId('tile-status');
  await expect(status).toContainText('Loading map tiles');
  await expect(status).toContainText('cached locally');

  releaseTiles();
  await expect(page.locator('img.leaflet-tile').first()).toBeVisible();
  await expect(status).toBeHidden();
});

test('caches assets on demand without downloading unused routes and fonts', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true
        });
      });
    }
    // Read the bodies so the resource timing entries are recorded before the checks below.
    await (await fetch('/favicon.svg')).text();
    await (await fetch('/api/places')).text();
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const names = (await caches.keys()).filter((name) => name.startsWith('mapme-assets-'));
        const requests = (
          await Promise.all(names.map(async (name) => (await caches.open(name)).keys()))
        ).flat();
        return requests.map((request) => new URL(request.url).pathname);
      })
    )
    .toContain('/favicon.svg');

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const requested = new Set(
          performance.getEntriesByType('resource').map((entry) => entry.name)
        );
        const names = (await caches.keys()).filter((name) => name.startsWith('mapme-assets-'));
        const requests = (
          await Promise.all(names.map(async (name) => (await caches.open(name)).keys()))
        ).flat();
        return {
          unused: requests
            .filter((request) => !requested.has(request.url))
            .map((request) => request.url),
          privateData: requests.filter((request) =>
            new URL(request.url).pathname.startsWith('/api/')
          ).length
        };
      })
    )
    .toEqual({ unused: [], privateData: 0 });
});

test('routes tile requests through the same-origin proxy', async ({ page }) => {
  const tileReferrers: string[] = [];
  let directUpstreamRequests = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/tiles/')) {
      tileReferrers.push(request.headers().referer ?? '');
    }
    if (url.hostname === 'tile.openstreetmap.org') directUpstreamRequests += 1;
  });

  await page.goto('/');
  const tile = page.locator('img.leaflet-tile').first();
  await expect(tile).toBeVisible();
  await expect(tile).toHaveAttribute('src', /\/api\/tiles\/\d+\/\d+\/\d+/);
  await expect(tile).toHaveAttribute('referrerpolicy', 'origin');
  await expect.poll(() => tileReferrers.find(Boolean)).toBe('http://127.0.0.1:4173/');
  expect(directUpstreamRequests).toBe(0);
});

test('starts Add place at the user location', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 42.3601, longitude: -71.0589 });
  await page.goto('/');

  await page.getByRole('button', { name: /add place/i }).click();

  await expect(page.getByLabel('Latitude')).toHaveValue('42.3601');
  await expect(page.getByLabel('Longitude')).toHaveValue('-71.0589');
});

test('uses one collapsible sidebar for places and settings', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const sidebar = page.getByLabel('Places sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Settings' })).toHaveAttribute(
    'href',
    '/manage/general'
  );
  await expect(page.getByRole('button', { name: /add place/i })).toBeVisible();

  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'Open sidebar' }).click();
  await expect(sidebar).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'Open sidebar' }).click();
  await expect(sidebar).toBeVisible();
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toBeHidden();
});

test('creates and manages a custom place list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/manage/lists');
  await expect(page.getByRole('heading', { name: 'Lists', exact: true })).toBeVisible();
  const settingsNavigation = page.getByRole('navigation');
  const backButton = page.getByRole('link', { name: 'Back to map' });
  const backPosition = await backButton.boundingBox();
  await settingsNavigation.hover();
  await page.mouse.wheel(0, 100);
  await expect
    .poll(() => settingsNavigation.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  await expect.poll(async () => (await backButton.boundingBox())?.x).toBe(backPosition?.x);
  await expect(
    page.locator('.list-card > summary').filter({ hasText: 'Saved for later' })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add list' }).click();
  await page.getByPlaceholder('e.g. Honeymoon options').fill('Honeymoon options');
  await page.locator('#new-list').getByRole('button', { name: 'Add list' }).click();
  await expect(
    page.locator('.list-card > summary').filter({ hasText: 'Honeymoon options' })
  ).toBeVisible();
});

test('adds a place with direct coordinates and copies them from its details', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const placeName = `Playwright Lookout ${Date.now()}`;
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await page.goto('/');
  await expect(page.getByText('MapMe').first()).toBeVisible();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await page.getByRole('button', { name: /add place/i }).click();
  await page.getByLabel('Name').fill(placeName);
  await page.getByLabel('Latitude').fill('42.3601');
  await page.getByLabel('Longitude').fill('-71.0589');
  await page.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByRole('heading', { name: placeName, exact: true })).toBeVisible();

  const favorite = page.getByRole('button', { name: 'Add to favorites' });
  await expect(favorite).toHaveAttribute('aria-pressed', 'false');
  await favorite.click();
  const unfavorite = page.getByRole('button', { name: 'Remove from favorites' });
  await expect(unfavorite).toHaveAttribute('aria-pressed', 'true');
  const favoriteBadge = page.locator('.mapme-marker-wrap.is-selected .mapme-favorite svg');
  await expect(favoriteBadge).toBeVisible();
  await unfavorite.click();
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await expect(favoriteBadge).toHaveCount(0);

  await page.getByRole('button', { name: 'Copy coords' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('42.360100, -71.058900');

  const firstEdit = `${placeName} edited`;
  await page.getByRole('button', { name: 'Edit place' }).click();
  await expect(page.locator('input[name="isFavorite"][type="checkbox"]')).toHaveCount(0);
  await expect(page.getByLabel('Archived')).toBeVisible();
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link 1 title').fill('Official page');
  await page.getByLabel('Link 1 URL').fill('https://example.com/lookout');
  await page.getByLabel('Name').fill(firstEdit);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: firstEdit })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Links' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Official page/ })).toHaveAttribute(
    'href',
    'https://example.com/lookout'
  );

  const secondEdit = `${placeName} edited twice`;
  await page.getByRole('button', { name: 'Edit place' }).click();
  await expect(page.getByLabel('Name')).toHaveValue(firstEdit);
  await expect(page.getByLabel('Link 1 title')).toHaveValue('Official page');
  await expect(page.getByLabel('Link 1 URL')).toHaveValue('https://example.com/lookout');
  await page.getByLabel('Name').fill(secondEdit);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: secondEdit })).toBeVisible();

  await page.getByRole('button', { name: 'Close details' }).click();
  await page.getByTitle('Zoom out').click();
  await page.getByTitle('Zoom out').click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const saved = localStorage.getItem('mapme.viewport');
        return saved ? JSON.parse(saved).zoom : null;
      })
    )
    .toBeLessThan(15);

  const mapPane = page.locator('.map-pane');
  const mapWidthWithoutPanel = await mapPane.evaluate(
    (element) => element.getBoundingClientRect().width
  );
  await page.locator('.place-row').filter({ hasText: secondEdit }).click();
  const detailsPanel = page.locator('.panel');
  await expect(detailsPanel).toBeVisible();
  await expect
    .poll(() => mapPane.evaluate((element) => element.getBoundingClientRect().width))
    .toBeLessThan(mapWidthWithoutPanel - 400);
  const reservedPanelWidth = await detailsPanel.evaluate(
    (element) => element.getBoundingClientRect().width
  );
  await expect
    .poll(async () => {
      const mapWidthWithPanel = await mapPane.evaluate(
        (element) => element.getBoundingClientRect().width
      );
      return Math.abs(mapWidthWithoutPanel - mapWidthWithPanel - reservedPanelWidth);
    })
    .toBeLessThan(1);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const saved = localStorage.getItem('mapme.viewport');
        return saved ? JSON.parse(saved).zoom : null;
      })
    )
    .toBe(15);
  const selectedViewport = await page.evaluate(() => {
    const saved = localStorage.getItem('mapme.viewport');
    return saved ? JSON.parse(saved) : null;
  });
  expect(selectedViewport).not.toBeNull();
  expect(selectedViewport.center[0]).toBeCloseTo(42.3601, 4);
  expect(selectedViewport.center[1]).toBeCloseTo(-71.0589, 4);
  expect(browserErrors).toEqual([]);
});

test('follows the browser light and dark color scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('.leaflet-container')).toBeVisible();
  const light = await page.locator('.sidebar-header').evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    text: getComputedStyle(document.body).color,
    tileFilter: getComputedStyle(document.querySelector('.leaflet-tile-pane')!).filter
  }));

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect
    .poll(() =>
      page
        .locator('.sidebar-header')
        .evaluate((element) => getComputedStyle(element).backgroundColor)
    )
    .not.toBe(light.background);
  const dark = await page.locator('.sidebar-header').evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    text: getComputedStyle(document.body).color,
    tileFilter: getComputedStyle(document.querySelector('.leaflet-tile-pane')!).filter
  }));

  expect(dark.background).not.toBe(light.background);
  expect(dark.text).not.toBe(light.text);
  expect(light.tileFilter).toBe('none');
  expect(dark.tileFilter).not.toBe('none');
});

test('combines list, category and search filters without losing sort order', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Sort places').selectOption('name_asc');
  await expect(page).toHaveURL(/sort=name_asc/);
  await page.getByLabel('Filter by list').selectOption({ label: 'Saved for later' });
  await expect(page).toHaveURL(/lists=/);
  await page
    .getByRole('navigation', { name: 'Map categories' })
    .getByRole('link', { name: 'Other' })
    .click();
  await expect(page).toHaveURL(/categories=/);
  const search = page.getByRole('textbox', { name: 'Search places' });
  await search.fill('Lookout');
  await search.press('Enter');
  await expect(page).toHaveURL(/q=Lookout/);
  await expect(page.getByLabel('Sort places')).toHaveValue('name_asc');
  await expect(page.locator('.place-row')).toHaveCount(1);
  await page.getByRole('link', { name: 'Favorites' }).click();
  await expect(page.getByText('No matching places')).toBeVisible();
  await page.getByRole('link', { name: 'Clear search and filters' }).click();
  await expect(page.locator('.place-row')).toHaveCount(1);
});

test('keeps mobile actions separate and the selected pin above the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Open sidebar' });
  const add = page.getByRole('button', { name: 'Add place' });
  const header = await page.locator('.mobile-launcher').boundingBox();
  expect(header!.x + header!.width).toBeLessThan((await add.boundingBox())!.x);
  await open.click();
  await page.locator('.place-row').first().click();
  await expect(page.getByRole('button', { name: 'Close details' })).toBeVisible();
  const marker = page.locator('.mapme-marker-wrap.is-selected');
  await expect(marker).toBeVisible();
  await expect
    .poll(async () => {
      const pin = await marker.boundingBox();
      const sheet = await page.locator('.panel').boundingBox();
      return !!pin && !!sheet && pin.y > 0 && pin.y + pin.height < sheet.y;
    })
    .toBe(true);
});

test('remembers a theme override and can return to the system theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const footer = page.locator('.sidebar-footer');
  const system = footer.getByRole('radio', { name: 'Use system theme' });
  const light = footer.getByRole('radio', { name: 'Light mode' });
  const dark = footer.getByRole('radio', { name: 'Dark mode' });
  const tiles = page.locator('.leaflet-tile-pane');
  await expect(system).toBeChecked();
  await expect(tiles).toHaveCSS('filter', 'none');
  await dark.check();
  await expect(tiles).not.toHaveCSS('filter', 'none');
  await footer.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'General settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.getByRole('link', { name: 'Back to map' }).click();
  await expect(dark).toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open sidebar' }).click();
  await light.check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(tiles).toHaveCSS('filter', 'none');
  await system.check();
  await expect(tiles).not.toHaveCSS('filter', 'none');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(tiles).toHaveCSS('filter', 'none');
});
