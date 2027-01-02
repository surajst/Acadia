const { test, expect } = require('./fixtures');

/**
 * The app follows the school's Roles & permissions.
 *
 * An admin turns a teacher page off on the web. The server then refuses it to
 * the app too, so the app has to leave it out -- and, the bug this pins, a
 * refused part of the home screen must not take the rest of the screen down
 * with it: the home screen loads attendance, tasks and the review queue
 * together, and one 403 used to fail all of them.
 */
test.describe('App follows Roles & permissions', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  // The admin works on the web portal, which is built for a desktop screen, so
  // that part runs in a desktop-sized window of its own.
  async function setTeacherLevels(browser, levels) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto('http://localhost:8080/login');
    await page.fill('#username', 'admin@greenwood.com');
    await page.fill('#password', process.env.DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes('/web/'), { timeout: 90000 });
    await page.goto('http://localhost:8080/web/admin/roles?role=TEACHER');
    for (const [feature, level] of Object.entries(levels)) {
      await page.selectOption(`select[data-perm="${feature}"]`, level);
    }
    await page.click('[data-roles-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-roles-saved]')).toBeVisible();
    await context.close();
  }

  async function loginTeacher(page) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('teacher@greenwood.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
  }

  test('pages turned off leave the wheel, and the home screen still loads', async ({ page, browser }) => {
    test.setTimeout(120000);
    // The reset also clears any permissions an earlier test left behind.
    await page.goto('http://localhost:8080/test/reset');
    await setTeacherLevels(browser, { MESSAGES: 'NONE', DAILY_ATTENDANCE: 'NONE', WORK_REVIEW: 'NONE' });

    await loginTeacher(page);

    // Timetable is never turned off, so the wheel is drawn...
    await expect(page.locator('text=Timetable >> visible=true').first()).toBeVisible({ timeout: 30000 });
    // ...without the three pages the admin took away.
    await expect(page.locator('text=Messages >> visible=true')).toHaveCount(0);
    await expect(page.locator('text=My Classes >> visible=true')).toHaveCount(0);
    await expect(page.locator('text=Verify >> visible=true')).toHaveCount(0);
    // And the refused sections did not fail the whole screen.
    await expect(page.locator('text=Could not load the latest information')).toHaveCount(0);

    await page.goto('http://localhost:8080/test/reset');
  });
});
