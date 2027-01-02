const { test, expect } = require('@playwright/test');

async function login(page, username) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('load');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'), { timeout: 90000 });
}

/**
 * Settings → Roles & permissions → People: one teacher keeps Messages when
 * teachers as a whole have it off, then goes back to their role.
 */
test.describe('Exceptions for one person', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
  });

  test('one teacher keeps Messages when teachers have it off', async ({ page }) => {
    test.setTimeout(120000);
    await login(page, 'admin@greenwood.com');
    await page.goto('/web/admin/roles?role=TEACHER');
    await page.selectOption('select[data-perm="MESSAGES"]', 'NONE');
    await page.click('[data-roles-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');

    await page.click('[data-people-tab]');
    await page.waitForLoadState('networkidle');
    // Full admins are not listed: they already have everything.
    await expect(page.locator('[data-person="admin@greenwood.com"]')).toHaveCount(0);
    await page.locator('[data-person="teacher@greenwood.com"] a').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('select[data-perm="MESSAGES"] option[value="ROLE"]')).toHaveText('As their role (Off)');

    await page.selectOption('select[data-perm="MESSAGES"]', 'FULL');
    await page.click('[data-person-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-roles-saved]')).toContainText('Saved 1 change');

    await page.click('[data-people-tab]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-person="teacher@greenwood.com"] [data-exception-count]')).toHaveText('1 exception');

    await login(page, 'teacher@greenwood.com');
    await page.goto('/web/settings/preferences');
    await expect(page.locator('a.navlink[data-nav="MESSAGES"]')).toBeVisible();
    expect((await page.request.get('/web/teacher/messages')).status()).toBe(200);

    // Clear: back to the role, which has Messages off.
    await login(page, 'admin@greenwood.com');
    await page.goto('/web/admin/roles/people');
    await page.locator('[data-person="teacher@greenwood.com"] a').click();
    await page.waitForLoadState('networkidle');
    await page.click('[data-clear-form] button');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('select[data-perm="MESSAGES"]')).toHaveValue('ROLE');

    await login(page, 'teacher@greenwood.com');
    expect((await page.request.get('/web/teacher/messages')).status()).toBe(403);
  });
});
