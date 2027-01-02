const { test, expect } = require('./fixtures');

const API = 'http://localhost:8080';

/** A nursery parent sees on Home that their child is in school, then who took them home. */
test.describe('Nursery pick-up in the app', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  async function teacher(browser, action) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${API}/login`);
    await page.fill('#username', 'teacher@sprouts.test');
    await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
    await page.goto(`${API}/web/teacher/pickup`);
    const aarav = page.locator('[data-child="Aarav Mehta"]');
    if (action === 'arrive') {
      await aarav.locator('[data-pu-arrive] button').click();
    } else {
      await aarav.locator('[data-pu-collector]').selectOption({ label: 'Priya Mehta · Parent' });
      await aarav.locator('[data-pu-collect] button[type="submit"]').click();
    }
    await page.waitForLoadState('networkidle');
    await context.close();
  }

  async function signIn(page) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('parent@sprouts.test');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
  }

  test('in school, then gone home with mum', async ({ page, browser, request }) => {
    test.setTimeout(150000);
    expect((await request.post(`${API}/test/nursery`)).ok()).toBeTruthy();
    await teacher(browser, 'arrive');
    await signIn(page);
    await expect(page.getByTestId('parent-pickup-in')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('parent-pickup-in')).toContainText('Aarav is in school');

    await teacher(browser, 'collect');
    await page.reload();
    await expect(page.getByTestId('parent-pickup-home')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('parent-pickup-home')).toContainText('With Priya Mehta (Parent)');
  });
});
