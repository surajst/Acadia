const { test, expect } = require('./fixtures');

/**
 * The web app is installable (PWA): a manifest the browser can read, icons it
 * can fetch, a service worker file, and an Install button that shows the
 * browser's own install prompt.
 *
 * The service worker is not registered under `expo start` (utils/pwa.ts skips
 * it in development), so this checks the file is served rather than that it
 * runs. The install prompt is simulated: Chrome only fires
 * `beforeinstallprompt` after its own engagement checks, which a fresh test
 * browser never passes.
 */
test.describe('Installable web app', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  test('the page links a valid manifest, its icons and the service worker', async ({ page, request }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('/manifest.json');

    const manifest = await (await request.get(href)).json();
    expect(manifest.name).toBe('ACADIA');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toMatch(/^\//);
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);

    for (const icon of manifest.icons) {
      const res = await request.get(icon.src);
      expect(res.ok(), icon.src).toBe(true);
      expect(res.headers()['content-type']).toContain('image/png');
    }

    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect((await request.get(appleIcon)).ok()).toBe(true);

    const sw = await request.get('/sw.js');
    expect(sw.ok()).toBe(true);
    expect(await sw.text()).toContain('acadia-static');

    expect((await request.get('/offline.html')).ok()).toBe(true);
  });

  test('Install shows the browser prompt, then the card goes away', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toBeVisible();

    // No prompt yet (and not iOS): nothing to offer.
    await expect(page.getByTestId('install-app-card')).toHaveCount(0);

    await page.evaluate(() => {
      window.__installPrompts = 0;
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = async () => { window.__installPrompts += 1; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });

    const card = page.getByTestId('install-app-card');
    await expect(card).toBeVisible();
    await card.getByText('Install', { exact: true }).click();
    await page.waitForLoadState('networkidle');

    await expect.poll(() => page.evaluate(() => window.__installPrompts)).toBe(1);
    await expect(card).toHaveCount(0);
  });

  test('the installed app opens on "ACADIA by Concept", then the login screen', async ({ page }) => {
    // Run as if launched from the home screen: the launch screen only holds
    // for a moment in the installed app, not in a browser tab.
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('display-mode: standalone')
        ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
        : real(q));
    });
    await page.goto('/');

    const launch = page.getByTestId('launch-screen');
    await expect(launch).toBeVisible();
    await expect(launch.getByText('ACADIA', { exact: true })).toBeVisible();
    await expect(launch.getByText('by Concept', { exact: true })).toBeVisible();

    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toBeVisible({ timeout: 30000 });
    await expect(launch).toHaveCount(0);
  });
});
