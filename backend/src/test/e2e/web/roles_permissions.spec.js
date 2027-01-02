const { test, expect } = require('@playwright/test');

async function login(page, username) {
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('load');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'), { timeout: 90000 });
}

async function setTeacherMessages(page, level) {
  await page.goto('/web/admin/roles?role=TEACHER');
  await page.selectOption('select[data-perm="MESSAGES"]', level);
  await page.click('[data-roles-form] button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('select[data-perm="MESSAGES"]')).toHaveValue(level);
}

/**
 * Settings → Roles & permissions: an admin turns a page off for a role, and the
 * role loses it from the menu and from the server, then gets it back.
 */
test.describe('Roles and permissions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
  });

  test('turning Messages off for teachers removes it from their menu and blocks the page', async ({ page }) => {
    await login(page, 'admin@greenwood.com');
    await setTeacherMessages(page, 'NONE');
    await expect(page.locator('[data-roles-saved]')).toContainText('Saved');

    await login(page, 'teacher@greenwood.com');
    await page.goto('/web/teacher/dashboard');
    await expect(page.locator('a.navlink[data-nav="MESSAGES"]')).toHaveCount(0);
    const res = await page.request.get('/web/teacher/messages');
    expect(res.status()).toBe(403);

    // Put it back so other tests find Messages where it was.
    await login(page, 'admin@greenwood.com');
    await setTeacherMessages(page, 'FULL');

    await login(page, 'teacher@greenwood.com');
    await page.goto('/web/teacher/dashboard');
    await expect(page.locator('a.navlink[data-nav="MESSAGES"]')).toBeVisible();
  });

  test('a teacher cannot open Roles and permissions', async ({ page }) => {
    await login(page, 'teacher@greenwood.com');
    const res = await page.request.get('/web/admin/roles');
    expect(res.status()).toBe(403);
  });
  test('the app is told which pages are off, so it can leave them out', async ({ page, request }) => {
    await login(page, 'admin@greenwood.com');
    await setTeacherMessages(page, 'NONE');

    const signIn = await request.post('/api/mobile/auth/login', {
      data: { email: 'teacher@greenwood.com', password: process.env.DEMO_ADMIN_PASSWORD },
    });
    expect(signIn.ok()).toBeTruthy();
    const auth = { Authorization: `Bearer ${(await signIn.json()).token}` };

    const res = await request.get('/api/mobile/user/access', { headers: auth });
    expect(res.status()).toBe(200);
    const { features } = await res.json();
    expect(features.MESSAGES).toBe('NONE');
    expect(features.GRADEBOOK).toBe('FULL');

    // Signed out, the app is told nothing.
    expect((await request.get('/api/mobile/user/access')).status()).toBe(401);

    await setTeacherMessages(page, 'FULL');
  });
});
