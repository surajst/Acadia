const { test, expect } = require('@playwright/test');

// A 1x1 PNG: enough for the server's image pipeline to accept and resize.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');

async function login(page, username) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('load');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'), { timeout: 90000 });
}

async function parentAuth(request) {
  const signIn = await request.post('/api/mobile/auth/login', {
    data: { email: 'parent@sprouts.test', password: process.env.DEMO_ADMIN_PASSWORD },
  });
  return { Authorization: `Bearer ${(await signIn.json()).token}` };
}

const AREAS = ['PHYSICAL', 'SOCIO_EMOTIONAL', 'COGNITIVE', 'LANGUAGE', 'AESTHETIC', 'LEARNING_HABITS'];

/**
 * Observations in the NCF Foundational Stage areas, shared with parents as
 * they happen, and a term report built from them and published.
 */
test.describe('Nursery observations and term reports', () => {
  test.beforeEach(async ({ request }) => {
    expect((await request.post('/test/nursery')).ok()).toBeTruthy();
  });

  test('a teacher records moments and publishes a term report', async ({ page, request }) => {
    test.setTimeout(150000);
    await login(page, 'teacher@sprouts.test');
    await page.goto('/web/teacher/observations');
    await expect(page.locator('a.navlink[data-nav="OBSERVATIONS"]')).toBeVisible();
    await expect(page.locator('[data-coverage]')).toHaveCount(4);
    await page.locator('[data-coverage="Aarav Mehta"] a').click();
    await page.waitForLoadState('networkidle');

    // Shared, with a photo.
    await page.selectOption('[data-ob-area]', 'COGNITIVE');
    await page.fill('[data-ob-note]', 'Counted eight blocks aloud.');
    await page.setInputFiles('[data-ob-photo]', { name: 'blocks.png', mimeType: 'image/png', buffer: PNG });
    await page.click('[data-ob-add] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-ob-saved]')).toContainText('shared with the parents');
    await expect(page.locator('[data-ob-list] img')).toHaveCount(1);

    // Kept back for the report.
    await page.selectOption('[data-ob-area]', 'SOCIO_EMOTIONAL');
    await page.fill('[data-ob-note]', 'Found sharing hard at snack time.');
    await page.uncheck('[data-ob-shared]');
    await page.click('[data-ob-add] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-coverage="Aarav Mehta"] td').last()).toHaveText('2');

    const auth = await parentAuth(request);
    let journey = await (await request.get('/api/mobile/parent/journey', { headers: auth })).json();
    expect(journey.observations).toHaveLength(1);
    expect(journey.observations[0].note).toBe('Counted eight blocks aloud.');
    expect(journey.observations[0].photoUrl).toBeTruthy();

    // The term report.
    await page.fill('[data-ob-report-title]', 'Term 1');
    const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    await page.fill('[data-ob-report-from]', from);
    await page.click('[data-ob-new-report] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-tr-title]')).toHaveText('Aarav Mehta · Term 1');
    await expect(page.locator('[data-area="SOCIO_EMOTIONAL"]')).toContainText('Found sharing hard at snack time.');

    await page.locator('[data-area="COGNITIVE"] label.pill', { hasText: 'Confident' }).click();
    await page.click('[data-tr-publish]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-tr-error]')).toContainText('every area');

    for (const area of AREAS) {
      if (area !== 'COGNITIVE') await page.locator(`[data-area="${area}"] label.pill`, { hasText: 'Developing well' }).click();
    }
    await page.fill('[data-tr-overall]', 'A happy, curious term.');
    await page.click('[data-tr-publish]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-tr-saved]')).toContainText('Published');

    journey = await (await request.get('/api/mobile/parent/journey', { headers: auth })).json();
    expect(journey.reports).toHaveLength(1);
    const report = await (await request.get(`/api/mobile/parent/progress-report/${journey.reports[0].id}`, { headers: auth })).json();
    expect(report.overallComment).toBe('A happy, curious term.');
    const social = report.areas.find((a) => a.key === 'SOCIO_EMOTIONAL');
    expect(social.progressLabel).toBe('Developing well');
    // The working note stays with the school.
    expect(social.evidence).toHaveLength(0);
  });

  test('no photo without consent', async ({ page }) => {
    await login(page, 'teacher@sprouts.test');
    await page.goto('/web/teacher/observations');
    await page.locator('[data-coverage="Diya Rao"] a').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-ob-no-consent]')).toBeVisible();
    await expect(page.locator('[data-ob-photo]')).toHaveCount(0);
  });
});
