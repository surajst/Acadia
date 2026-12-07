const { test, expect } = require('./fixtures');

/**
 * Skipping a daily quest for a day: the child asks, confirms in a pop-up, and
 * the day is marked skipped -- no XP, the run of days kept, one of the week's
 * skips used, and a running count of skips on the card. With no skips left
 * the button goes, so a skip can never start a quest again.
 *
 * Uses the local demo school (Arjun and his parent Ramesh).
 */
test.describe('Daily quests: skip today', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';

  async function login(page, username) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(username);
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toHaveCount(0, { timeout: 30000 });
  }
  const settle = (page) => page.waitForLoadState('networkidle');

  test('the child skips today after confirming, and the skip is counted', async ({ browser }) => {
    test.setTimeout(180000);
    // Daily quests outlive /test/reset, so each run uses a name of its own.
    const name = `Practise tabla ${Date.now().toString(36)}`;
    const reset = await browser.newPage();
    await reset.goto(`${API}/test/reset`, { waitUntil: 'load' });
    await reset.close();

    // The parent starts a daily quest that allows one missed day a week.
    const parentCtx = await browser.newContext({ baseURL: 'http://localhost:8081', viewport: { width: 412, height: 915 } });
    const parent = await parentCtx.newPage();
    await login(parent, 'ramesh@gmail.com');
    await parent.goto('/daily-quests');
    await settle(parent);
    await parent.getByLabel('New daily quest').last().click();
    await parent.getByPlaceholder('e.g. Read 20 pages').last().fill(name);
    await parent.getByLabel('Restart if days are missed').last().click();
    await expect(parent.getByLabel('1 misses allowed a week').last()).toBeVisible();
    await parent.getByText('Start daily quest').last().click();
    await settle(parent);
    await expect(parent.getByTestId(`daily-${name}`).last()).toBeVisible({ timeout: 15000 });

    // The child opens Every day and asks to skip; Cancel leaves it alone.
    const kidCtx = await browser.newContext({ baseURL: 'http://localhost:8081', viewport: { width: 412, height: 915 } });
    const kid = await kidCtx.newPage();
    await login(kid, 'arjun@gmail.com');
    await kid.goto('/kid-daily');
    await settle(kid);
    const card = kid.getByTestId(`daily-${name}`).last();
    await expect(card.getByText(/1 skip left this week/)).toBeVisible({ timeout: 30000 });
    await kid.getByLabel(`Skip today: ${name}`).last().click();
    await expect(kid.getByText(`Skip “${name}” today?`)).toBeVisible({ timeout: 15000 });
    await expect(kid.getByText(/This uses your last skip this week/)).toBeVisible();
    const dialog = kid.getByLabel(`Skip “${name}” today?`);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(kid.getByText(`Skip “${name}” today?`)).toHaveCount(0);
    await expect(card.getByText(/1 skip left this week/)).toBeVisible();

    // Confirming skips it.
    await kid.getByLabel(`Skip today: ${name}`).last().click();
    const sent = kid.waitForRequest((r) => r.method() === 'POST' && /\/kid\/daily-quests\/[^/]+\/skip$/.test(r.url()));
    await dialog.getByRole('button', { name: 'Skip today', exact: true }).click();
    await sent;
    await settle(kid);
    await expect(card.getByText(/Skipped today/)).toBeVisible({ timeout: 15000 });
    await expect(card.getByText(/Skipped 1 day/)).toBeVisible();
    await expect(card.getByLabel(`I did it today: ${name}`)).toHaveCount(0);
    await expect(card.getByLabel(`Skip today: ${name}`)).toHaveCount(0);

    // A skip is not something for the parent to approve; they see it counted on the card.
    await parent.reload();
    await settle(parent);
    await expect(parent.getByTestId(`daily-${name}`).last().getByText(/Skipped 1 day/)).toBeVisible({ timeout: 15000 });
    await expect(parent.getByLabel(new RegExp(`^Approve ${name}`))).toHaveCount(0);

    await kidCtx.close();
    await parentCtx.close();
  });
});
