const { test, expect } = require('@playwright/test');

async function login(page, username, password = process.env.DEMO_ADMIN_PASSWORD) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('load');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'), { timeout: 90000 });
}

const card = (page, name) => page.locator(`[data-child="${name}"]`);
const pill = (page, name, label) => card(page, name).locator('label.pill', { hasText: label });

/**
 * A nursery teacher records each child's day and sends it; the parent's app
 * is told only once it has been sent.
 */
test.describe('Nursery daily report', () => {
  test.beforeEach(async ({ request }) => {
    const built = await request.post('/test/nursery');
    expect(built.ok()).toBeTruthy();
  });

  test('the teacher fills the class in, saves a draft, then sends it to parents', async ({ page, request }) => {
    test.setTimeout(120000);
    await login(page, 'teacher@sprouts.test');
    await page.goto('/web/teacher/daily-report');
    await expect(page.locator('a.navlink[data-nav="DAILY_REPORT"]')).toBeVisible();
    await expect(page.locator('[data-child]')).toHaveCount(4);

    await page.fill('[data-dr-activities]', 'Sand play and a story about the rain.');
    await page.click('button[data-quick="meal.LUNCH"]');
    await pill(page, 'Aarav Mehta', 'Happy').click();
    await card(page, 'Aarav Mehta').locator('input[aria-label="Nap from"]').fill('13:00');
    await card(page, 'Aarav Mehta').locator('input[aria-label="Nap to"]').fill('14:15');
    await pill(page, 'Aarav Mehta', 'Wipes').click();
    await card(page, 'Aarav Mehta').locator('textarea').fill('Loved the sand pit.');

    await page.click('[data-dr-save]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-dr-saved]')).toContainText('Nothing goes to parents');
    await expect(card(page, 'Aarav Mehta').locator('input[type=radio][value="HAPPY"]')).toBeChecked();

    // The parent's app sees nothing yet.
    const signIn = await request.post('/api/mobile/auth/login', {
      data: { email: 'parent@sprouts.test', password: process.env.DEMO_ADMIN_PASSWORD },
    });
    expect(signIn.ok()).toBeTruthy();
    const auth = { Authorization: `Bearer ${(await signIn.json()).token}` };
    let view = await (await request.get('/api/mobile/parent/daily-report', { headers: auth })).json();
    expect(view.available).toBe(true);
    expect(view.report).toBeNull();

    await page.click('[data-dr-send]');
    await page.waitForLoadState('networkidle');
    // Lunch was filled for everyone, so all four go.
    await expect(page.locator('[data-dr-saved]')).toContainText('Sent 4 reports');
    await expect(card(page, 'Aarav Mehta').locator('[data-sent]')).toBeVisible();

    view = await (await request.get('/api/mobile/parent/daily-report', { headers: auth })).json();
    expect(view.report.mood).toBe('Happy');
    expect(view.report.nap).toBe('13:00 to 14:15 (1 h 15 min)');
    expect(view.report.requests).toEqual(['Wipes']);
    expect(view.report.activities).toBe('Sand play and a story about the rain.');
  });

  test('a mistake on one card is named, and nothing is sent', async ({ page }) => {
    await login(page, 'teacher@sprouts.test');
    await page.goto('/web/teacher/daily-report');
    await pill(page, 'Aarav Mehta', 'Happy').click();
    await card(page, 'Diya Rao').locator('input[aria-label="Nap from"]').fill('14:00');
    await card(page, 'Diya Rao').locator('input[aria-label="Nap to"]').fill('13:00');
    await page.click('[data-dr-send]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-dr-error]')).toContainText('Diya Rao');
    await expect(card(page, 'Aarav Mehta').locator('[data-sent]')).toHaveCount(0);
    // Aarav's card was still saved.
    await expect(card(page, 'Aarav Mehta').locator('input[type=radio][value="HAPPY"]')).toBeChecked();
  });

  test('a secondary school has no daily report in its menu', async ({ page }) => {
    await page.goto('/test/reset');
    await login(page, 'teacher@greenwood.com');
    await page.goto('/web/settings/preferences');
    await expect(page.locator('a.navlink[data-nav="DAILY_REPORT"]')).toHaveCount(0);
  });
});
