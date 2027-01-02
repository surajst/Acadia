const { test, expect } = require('./fixtures');

const API = 'http://localhost:8080';

/**
 * A nursery parent reads their child's day in the app, once the teacher has
 * sent it: a card on Home that it's here, and the report itself.
 */
test.describe('Nursery daily report in the app', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  async function teacherSends(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${API}/login`);
    await page.fill('#username', 'teacher@sprouts.test');
    await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
    await page.goto(`${API}/web/teacher/daily-report`);
    const aarav = page.locator('[data-child="Aarav Mehta"]');
    await aarav.locator('label.pill', { hasText: 'Happy' }).click();
    await aarav.locator('input[aria-label="Nap from"]').fill('13:00');
    await aarav.locator('input[aria-label="Nap to"]').fill('14:00');
    await aarav.locator('label.pill', { hasText: 'Spare clothes' }).click();
    await page.fill('[data-dr-activities]', 'Painting with leaves.');
    await page.click('[data-dr-send]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-dr-saved]')).toContainText('Sent 1 report');
    await context.close();
  }

  test('the parent sees the day on Home and opens it', async ({ page, browser, request }) => {
    test.setTimeout(150000);
    expect((await request.post(`${API}/test/nursery`)).ok()).toBeTruthy();
    await teacherSends(browser);

    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('parent@sprouts.test');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();

    const today = page.getByTestId('parent-daily-today');
    await expect(today).toBeVisible({ timeout: 30000 });
    await expect(today).toContainText('Aarav’s day is here');
    await today.click();

    await expect(page.getByTestId('daily-report-screen')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('daily-mood')).toContainText('Happy');
    await expect(page.getByTestId('daily-nap')).toHaveText('13:00 to 14:00 (1 h)');
    await expect(page.getByTestId('daily-requests')).toContainText('Spare clothes');
    await expect(page.getByTestId('daily-activities')).toContainText('Painting with leaves.');
  });
});
