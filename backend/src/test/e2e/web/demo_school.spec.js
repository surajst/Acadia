const { test, expect } = require('@playwright/test');

const PASSWORD = process.env.DEMO_SCHOOL_PASSWORD || 'ci-only-demo-school-pass';

async function login(page, username) {
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
  await page.waitForLoadState('networkidle');
}

/**
 * The demo school (Sunrise Public School): built on startup with fictional
 * data, it says so on every page, and its admin can put it back to the start.
 */
test.describe('Demo school', () => {

  test('Each role signs in and sees the demo school\'s sample data', async ({ page, request }) => {
    await login(page, 'admin@sunrise.example');
    await expect(page.locator('[data-demo-banner]')).toContainText('Demo school');
    await expect(page.locator('body')).toContainText('Sunrise Public School');

    await page.goto('/web/admin/admissions');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.adm-row').first()).toBeVisible();

    await login(page, 'teacher@sunrise.example');
    await expect(page.locator('[data-demo-banner]')).toBeVisible();
    await expect(page.locator('[data-demo-reset]')).toHaveCount(0);

    // A fresh client, as the app is: no browser session riding along.
    const api = await request.post('/api/mobile/auth/login',
      { data: { email: 'arjun@sunrise.example', password: PASSWORD } });
    expect(api.status()).toBe(200);
    const { token } = await api.json();
    const subjects = await request.get('/api/student/subjects', { headers: { Authorization: `Bearer ${token}` } });
    expect(subjects.status()).toBe(200);
    const list = await subjects.json();
    expect(list.find(s => s.name === 'Mathematics').teachers[0].name).toBe('Priya Nair');
  });

  test('The admin resets the demo and signs in again', async ({ page }) => {
    await login(page, 'admin@sunrise.example');
    const reset = page.locator('[data-demo-reset] button');
    await reset.click();
    await expect(reset).toContainText('Click again');
    await reset.click();
    await page.waitForURL(/demoReset/, { timeout: 90000 });
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-demo-reset-done]')).toBeVisible();

    await login(page, 'admin@sunrise.example');
    await expect(page.locator('[data-demo-banner]')).toBeVisible();
  });

  test('A real school\'s admin cannot reset anything', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#username', 'admin@greenwood.com');
    await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-demo-banner]')).toHaveCount(0);
    const res = await page.request.post('/web/admin/demo/reset');
    expect(res.status()).toBe(403);
  });
});
