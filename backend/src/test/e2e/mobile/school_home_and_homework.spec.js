const { test, expect } = require('./fixtures');

/**
 * A school account's school and home sides. A school student has four tabs:
 * Home, Learn, School (homework by subject, the day) and Rewards (which holds
 * the quests, store and daily quests their parents set). Their parent sees the
 * same homework, read-only, and runs the Home side for their child. School
 * points stay with the school: the home store spends only what home earned.
 *
 * Uses the local demo school (Arjun and his parent Ramesh) and the seeded
 * homework, never real accounts.
 */
test.describe('School accounts: Home and School sides, and homework', () => {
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

  test('homework on both sides, and a home quest from set to paid', async ({ browser }) => {
    test.setTimeout(240000);
    const reset = await browser.newPage();
    await reset.goto(`${API}/test/reset`, { waitUntil: 'load' });
    await reset.close();

    // ── The student: School side first, homework by subject ────────────────
    const kidCtx = await browser.newContext({ baseURL: 'http://localhost:8081', viewport: { width: 412, height: 915 } });
    const kid = await kidCtx.newPage();
    await login(kid, 'arjun@gmail.com');
    await kid.getByTestId('tab-school').click();
    await settle(kid);
    await expect(kid.getByTestId('school-homework')).toBeVisible({ timeout: 40000 });
    await expect(kid.getByTestId('school-homework').getByText('4 to do')).toBeVisible({ timeout: 20000 });
    await kid.getByTestId('school-homework').click();
    await kid.waitForURL(/\/homework/, { timeout: 90000 });
    await settle(kid);
    // Homework opens by subject (subject_homework.spec.js); by due date is a tap away.
    await expect(kid.getByTestId('subject-Mathematics').last()).toBeVisible({ timeout: 20000 });
    await kid.getByTestId('homework-view-due').last().click();
    await expect(kid.getByText('Fractions worksheet, questions 1-12').last()).toBeVisible({ timeout: 20000 });
    // Filtering to one subject leaves only that subject's work.
    await kid.getByLabel('Only Mathematics').last().click();
    await expect(kid.getByText('Fractions worksheet, questions 1-12').last()).toBeVisible();
    await expect(kid.getByTestId('homework-Read chapter 4 of the class novel')).toHaveCount(0);
    // A piece to do opens where it's answered.
    await kid.getByLabel(/^Open Fractions worksheet/).last().click();
    await kid.waitForURL(/\/challenges/, { timeout: 90000 });

    // ── The parent: the same homework, read-only ───────────────────────────
    const parentCtx = await browser.newContext({ baseURL: 'http://localhost:8081', viewport: { width: 412, height: 915 } });
    const parent = await parentCtx.newPage();
    await login(parent, 'ramesh@gmail.com');
    await expect(parent.getByTestId('tile-child-homework')).toBeVisible({ timeout: 40000 });
    await parent.getByTestId('tile-child-homework').click();
    await parent.waitForURL(/\/homework\?id=/, { timeout: 90000 });
    await settle(parent);
    await expect(parent.getByText("ARJUN'S", { exact: true }).last()).toBeVisible({ timeout: 20000 });
    await parent.getByTestId('homework-view-due').last().click();
    await expect(parent.getByText('Fractions worksheet, questions 1-12').last()).toBeVisible();
    await expect(parent.getByLabel(/^Open Fractions worksheet/)).toHaveCount(0);

    // ── The parent's Home side: set a quick quest for Arjun ─────────────────
    await parent.goto('/');
    await settle(parent);
    await parent.getByTestId('space-home').click();
    await expect(parent.getByTestId('child-card-Arjun')).toBeVisible({ timeout: 30000 });
    // A school's children have their own logins: no handing the phone over.
    await expect(parent.getByLabel('Hand the phone to Arjun')).toHaveCount(0);
    await parent.getByTestId('tile-new-quest').click();
    await parent.waitForURL(/\/quest-new/, { timeout: 90000 });
    await settle(parent);
    await parent.getByTestId('quick-Make your bed').click();
    await settle(parent);
    await expect(parent.getByText('Quest set').first()).toBeVisible({ timeout: 15000 });

    // ── The student's Rewards tab: the quest is there; they say it's done ───
    await kid.goto('/rewards');
    await settle(kid);
    await expect(kid.getByTestId('rewards-quests')).toBeVisible({ timeout: 30000 });
    await expect(kid.getByTestId('rewards-quests').getByText(/\d+ to do/)).toBeVisible({ timeout: 20000 });
    // Home points are home XP only (the seed's 100), shown apart from the 300 school points.
    await expect(kid.getByTestId('rewards-family-store').getByText('100 home points')).toBeVisible();
    await expect(kid.getByTestId('rewards-school-store').getByText('300 school points')).toBeVisible();
    // One tab bar: the kid screens' own floating bar is not drawn over the app's.
    await kid.getByTestId('rewards-quests').click();
    await kid.waitForURL(/\/quests/, { timeout: 90000 });
    await settle(kid);
    await expect(kid.getByTestId('kid-tab-quests')).toHaveCount(0);
    await expect(kid.getByTestId('tab-rewards')).toHaveAttribute('aria-selected', 'true');
    await kid.getByLabel('I did it: Make your bed').last().click();
    await settle(kid);
    await expect(kid.getByText('Sent to your parent!')).toBeVisible({ timeout: 15000 });
    // Badges open the game profile, not the school account.
    await kid.getByTestId('tab-rewards').click();
    await settle(kid);
    await kid.getByTestId('rewards-badges').click();
    await kid.waitForURL(/\/kid-badges/, { timeout: 90000 });

    // ── The parent approves it from Needs you; home XP goes up ─────────────
    await parent.goto('/needs-you');
    await settle(parent);
    await parent.getByLabel('Approve Make your bed for Arjun').click();
    await settle(parent);
    await expect(parent.getByText(/\+20 XP for Arjun/).first()).toBeVisible({ timeout: 15000 });

    await kid.goto('/rewards');
    await settle(kid);
    await expect(kid.getByTestId('rewards-family-store').getByText('120 home points')).toBeVisible({ timeout: 30000 });

    // Home is the student's day, not the School/Home switch it used to be.
    await kid.getByTestId('tab-home').click();
    await settle(kid);
    await expect(kid.getByTestId('student-home')).toBeVisible({ timeout: 30000 });
    await expect(kid.getByTestId('space-home')).toHaveCount(0);
    await kidCtx.close();
    await parentCtx.close();
  });
});
