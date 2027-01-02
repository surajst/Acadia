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

const card = (page, name) => page.locator(`[data-child="${name}"]`);

async function parentToday(request) {
  const signIn = await request.post('/api/mobile/auth/login', {
    data: { email: 'parent@sprouts.test', password: process.env.DEMO_ADMIN_PASSWORD },
  });
  const auth = { Authorization: `Bearer ${(await signIn.json()).token}` };
  return (await request.get('/api/mobile/parent/pickup-today', { headers: auth })).json();
}

/**
 * Drop-off and pick-up: a child is marked in, then handed only to someone on
 * their list -- or, by the office, to someone else with a reason.
 */
test.describe('Nursery drop-off and pick-up', () => {
  test.beforeEach(async ({ request }) => {
    expect((await request.post('/test/nursery')).ok()).toBeTruthy();
  });

  test('a child is marked in and collected by someone on their list', async ({ page, request }) => {
    await login(page, 'teacher@sprouts.test');
    await page.goto('/web/teacher/pickup');
    await expect(page.locator('a.navlink[data-nav="PICKUP"]')).toBeVisible();
    await expect(page.locator('[data-pu-counts]')).toContainText('4 not arrived');
    // A teacher can't pick someone off the list.
    await expect(card(page, 'Aarav Mehta').locator('option[value="OTHER"]')).toHaveCount(0);

    await card(page, 'Aarav Mehta').locator('[data-pu-arrive] button').click();
    await page.waitForLoadState('networkidle');
    await expect(card(page, 'Aarav Mehta')).toHaveAttribute('data-status', 'IN_SCHOOL');
    expect((await parentToday(request)).status).toBe('IN_SCHOOL');

    await card(page, 'Aarav Mehta').locator('[data-pu-collector]').selectOption({ label: 'Ramesh Mehta · Grandfather' });
    await card(page, 'Aarav Mehta').locator('[data-pu-collect] button[type="submit"]').click();
    await page.waitForLoadState('networkidle');
    await expect(card(page, 'Aarav Mehta')).toHaveAttribute('data-status', 'COLLECTED');
    await expect(card(page, 'Aarav Mehta').locator('[data-pu-status]')).toContainText('Ramesh Mehta (Grandfather)');
    const today = await parentToday(request);
    expect(today.status).toBe('COLLECTED');
    expect(today.collectedBy).toBe('Ramesh Mehta (Grandfather)');

    // A wrong tap can be taken back straight away.
    await card(page, 'Aarav Mehta').locator('[data-pu-undo] button').click();
    await page.waitForLoadState('networkidle');
    await expect(card(page, 'Aarav Mehta')).toHaveAttribute('data-status', 'IN_SCHOOL');
  });

  test('the office releases a child to someone off the list, with a reason', async ({ page, request }) => {
    await login(page, 'admin@sprouts.test');
    await page.goto('/web/teacher/pickup');
    const aarav = card(page, 'Aarav Mehta');
    await aarav.locator('[data-pu-collector]').selectOption('OTHER');
    await expect(aarav.locator('[data-pu-other]')).toBeVisible();
    await aarav.locator('input[name="otherName"]').fill('Suresh Mehta');
    await aarav.locator('input[name="otherRelation"]').fill('Uncle');
    await aarav.locator('input[name="reason"]').fill('Mother phoned at 2 pm');
    await aarav.locator('[data-pu-collect] button[type="submit"]').click();
    await page.waitForLoadState('networkidle');
    await expect(aarav).toHaveAttribute('data-status', 'COLLECTED');
    await expect(aarav.locator('.pu-offlist')).toBeVisible();
    const today = await parentToday(request);
    expect(today.offList).toBe(true);
    expect(today.collectedBy).toBe('Suresh Mehta (Uncle)');
  });
});
