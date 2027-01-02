const { test, expect } = require('./fixtures');

const API = 'http://localhost:8080';

/** A nursery parent reads shared moments and a published term report in the app. */
test.describe('Nursery learning journey in the app', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  async function teacherWrites(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${API}/login`);
    await page.fill('#username', 'teacher@sprouts.test');
    await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
    await page.goto(`${API}/web/teacher/observations`);
    await page.locator('[data-coverage="Aarav Mehta"] a').click();
    await page.waitForLoadState('networkidle');
    await page.selectOption('[data-ob-area]', 'LANGUAGE');
    await page.fill('[data-ob-note]', 'Told the class about his trip to the zoo.');
    await page.click('[data-ob-add] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await page.fill('[data-ob-report-title]', 'Term 1');
    await page.fill('[data-ob-report-from]', new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
    await page.click('[data-ob-new-report] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    for (const area of ['PHYSICAL', 'SOCIO_EMOTIONAL', 'COGNITIVE', 'LANGUAGE', 'AESTHETIC', 'LEARNING_HABITS']) {
      await page.locator(`[data-area="${area}"] label.pill`, { hasText: area === 'LANGUAGE' ? 'Confident' : 'Developing well' }).click();
    }
    await page.fill('[data-tr-overall]', 'A chatty, curious term.');
    await page.click('[data-tr-publish]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-tr-saved]')).toContainText('Published');
    await context.close();
  }

  test('the parent opens the journey and the term report', async ({ page, browser, request }) => {
    test.setTimeout(150000);
    expect((await request.post(`${API}/test/nursery`)).ok()).toBeTruthy();
    await teacherWrites(browser);

    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('parent@sprouts.test');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await expect(page.getByTestId('parent-home')).toBeVisible({ timeout: 30000 });

    await page.goto('/journey');
    await expect(page.getByTestId('journey-moment')).toContainText('Told the class about his trip to the zoo.', { timeout: 20000 });
    await page.getByTestId('journey-report-Term 1').click();
    await expect(page.getByTestId('progress-overall')).toContainText('A chatty, curious term.', { timeout: 20000 });
    await expect(page.getByTestId('progress-area-LANGUAGE')).toContainText('Confident');
  });
});
