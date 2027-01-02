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

async function createRole(page, name, reach) {
  await page.goto('/web/admin/roles');
  await page.fill('[data-new-role-name]', name);
  await page.check(`input[data-reach="${reach}"]`);
  await page.click('[data-new-role-form] button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-custom-role-name]')).toHaveText(name);
}

async function savePages(page, levels) {
  for (const [feature, level] of Object.entries(levels)) {
    await page.selectOption(`[data-custom-pages-form] select[data-perm="${feature}"]`, level);
  }
  await page.click('[data-custom-pages-form] button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-roles-saved]')).toBeVisible();
}

/**
 * Settings → Roles & permissions → a role the school makes: it starts with
 * nothing, gets the pages it is given, and its people see only those.
 */
test.describe('Custom roles', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
  });

  test('an office role: invite someone in, they see only its pages, then move them out', async ({ page }) => {
    test.setTimeout(180000);
    await login(page, 'admin@greenwood.com');
    await createRole(page, 'Accountant', 'WHOLE_SCHOOL');
    // A new role starts with everything off, and can't hold an admin's account powers.
    await expect(page.locator('select[data-perm="FEE_LEDGER"]')).toHaveValue('NONE');
    await expect(page.locator('select[data-perm="SCHOOL_MANAGEMENT"]')).toHaveCount(0);
    await savePages(page, { FEE_LEDGER: 'FULL', FEE_DEFAULTERS: 'VIEW' });
    await expect(page.locator('select[data-perm="FEE_LEDGER"]')).toHaveValue('FULL');

    const email = `accounts-${Date.now()}@example.com`;
    await page.fill('[data-invite-form] input[name="fullName"]', 'Rekha Iyer');
    await page.fill('[data-invite-form] input[name="email"]', email);
    await page.click('[data-invite-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-member="Rekha Iyer"]')).toBeVisible();
    const password = (await page.locator('[data-temp-password] code').textContent()).trim();
    // The role with someone in it can't be deleted yet.
    await expect(page.locator('[data-delete-role-form] button')).toBeDisabled();

    // Rekha signs in: only the fee pages, nothing an admin account would otherwise reach.
    await login(page, email, password);
    await expect(page.locator('a.navlink[data-nav="FEE_LEDGER"]')).toBeVisible();
    // The sidebar names her role, not the kind of account it is built on.
    await expect(page.locator('[data-user-role]')).toHaveText('Accountant');
    await expect(page.locator('a.navlink[data-nav="TIMETABLE"]')).toHaveCount(0);
    await expect(page.locator('a.navlink[data-nav="ROLES_PERMISSIONS"]')).toHaveCount(0);
    expect((await page.request.get('/web/admin/timetable')).status()).toBe(403);
    expect((await page.request.get('/web/admin/roles')).status()).toBe(403);
    expect((await page.request.get('/web/admin/fees')).status()).toBe(200);

    // The admin moves her out: she becomes a full admin again.
    await login(page, 'admin@greenwood.com');
    await page.goto('/web/admin/roles');
    await page.click('[data-custom-role-tab="Accountant"]');
    await page.waitForLoadState('networkidle');
    await page.locator('[data-member="Rekha Iyer"] [data-remove-member]').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-members-empty]')).toBeVisible();

    await login(page, email, password);
    expect((await page.request.get('/web/admin/timetable')).status()).toBe(200);

    // And the empty role can now be deleted.
    await login(page, 'admin@greenwood.com');
    await page.goto('/web/admin/roles');
    await page.click('[data-custom-role-tab="Accountant"]');
    await page.waitForLoadState('networkidle');
    await page.click('[data-delete-role-form] button');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-custom-role-tab="Accountant"]')).toHaveCount(0);
  });

  test('a teaching role: an existing teacher keeps only the pages it gives', async ({ page }) => {
    test.setTimeout(120000);
    await login(page, 'admin@greenwood.com');
    await createRole(page, 'Sports coach', 'OWN_CLASSES');
    await savePages(page, { MY_TASKS: 'FULL', DAILY_ATTENDANCE: 'FULL' });
    const option = page.locator('[data-candidate] option', { hasText: 'teacher@greenwood.com' });
    await page.selectOption('[data-candidate]', await option.getAttribute('value'));
    await page.click('[data-add-member-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-remove-member]')).toHaveText('Make regular teacher');

    await login(page, 'teacher@greenwood.com');
    // Preferences carries the sidebar and is open to everyone.
    await page.goto('/web/settings/preferences');
    await expect(page.locator('a.navlink[data-nav="MY_TASKS"]')).toBeVisible();
    await expect(page.locator('a.navlink[data-nav="MESSAGES"]')).toHaveCount(0);
    expect((await page.request.get('/web/teacher/messages')).status()).toBe(403);
    expect((await page.request.get('/web/teacher/tasks')).status()).toBe(200);
  });

  test('the admin doing the work is never offered as a member', async ({ page }) => {
    await login(page, 'admin@greenwood.com');
    await createRole(page, 'Front office', 'WHOLE_SCHOOL');
    // The admin doing this is never offered as a member.
    await expect(page.locator('[data-candidate] option', { hasText: 'admin@greenwood.com' })).toHaveCount(0);
  });
});
