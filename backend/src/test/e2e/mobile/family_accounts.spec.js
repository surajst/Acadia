const { test, expect } = require('./fixtures');

/**
 * Family accounts: a parent using ACADIA with no school.
 *
 * One walk through what a family actually does, in order: sign up, add a child,
 * set a quest and stock the store, hand the phone to the child, the child says
 * a quest is done and makes a wish, the phone comes back with the parent PIN
 * (after one wrong try), the parent approves the quest and prices the wish --
 * and finally the child signs in alone and buys something. Each step needs the
 * one before, so it is one test.
 */
test.describe('Family accounts', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  test.setTimeout(240000);

  const stamp = Date.now().toString(36);
  const parentEmail = `family-${stamp}@example.com`;
  const childUsername = `aarav${stamp}`;

  async function settle(page) {
    await page.waitForLoadState('networkidle');
  }

  /** Celebrations cover the screen for a few seconds; tap them away. */
  async function dismissCelebration(page) {
    const c = page.getByTestId('celebration');
    if (await c.isVisible().catch(() => false)) await c.click();
  }

  test('sign up, add a child, share the phone, use the store, and the child signs in alone', async ({ page }) => {
    // ── Sign up ──────────────────────────────────────────────────────────────
    await page.goto('/');
    await page.getByText('Create a family account').click();
    await page.getByPlaceholder('Full name').fill('Asha Kumar');
    await page.getByPlaceholder('you@example.com').fill(parentEmail);
    await page.getByPlaceholder('At least 8 characters').fill('correct-horse');
    await page.getByPlaceholder('4-digit PIN').fill('4321');

    await page.getByText('Create account', { exact: true }).click();
    await expect(page.getByText('Please confirm you are the parent or guardian.')).toBeVisible();

    await page.getByTestId('family-consent').click();
    await page.getByText('Create account', { exact: true }).click();
    await settle(page);
    await expect(page.getByText('Add your first child')).toBeVisible({ timeout: 30000 });

    // ── Add a child ──────────────────────────────────────────────────────────
    await page.goto('/family');
    await settle(page);
    await page.getByText('+ Add a child').click();
    await page.getByPlaceholder('First name').fill('Aarav');
    await page.getByPlaceholder('Class (optional), e.g. Class 6').fill('Class 6');
    await page.getByPlaceholder('Username, e.g. aarav.k').fill(childUsername);
    await page.getByPlaceholder('PIN (4-6 digits)').fill('2468');
    await page.getByText('Add child', { exact: true }).click();
    await settle(page);
    await expect(page.getByTestId('family-child-Aarav')).toBeVisible();

    // ── A quest, and something in the store ──────────────────────────────────
    // The Quests tab is a set of tiles; each opens its own screen.
    await page.goto('/home-tasks');
    await settle(page);
    await expect(page.getByTestId('tile-approve')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('tile-history')).toBeVisible();
    await page.getByTestId('tile-new').click();
    await page.waitForURL(/\/quest-new/, { timeout: 90000 });
    await settle(page);
    await page.getByPlaceholder('e.g. Read for 20 minutes').fill('Practise spelling words');
    await page.getByText('Set quest', { exact: true }).click();
    await settle(page);
    // Exact: the "Quest set" message repeats the name for a few seconds.
    await expect(page.getByText('Quest set').first()).toBeVisible();

    // A quick quest is one tap.
    await page.getByTestId('quick-Make your bed').click();
    await settle(page);

    // Both are in the quest history.
    await page.goto('/quest-history?child=all');
    await settle(page);
    await expect(page.getByText('Practise spelling words', { exact: true })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Not done yet · 20 XP')).toBeVisible();

    // A set quest can be changed: the parent makes the bed worth 25 XP.
    await page.getByLabel('Edit Make your bed').click();
    await page.getByLabel('XP for Make your bed').fill('25');
    await page.getByLabel('Save changes to Make your bed').click();
    await settle(page);
    await expect(page.getByText('Not done yet · 25 XP')).toBeVisible({ timeout: 15000 });

    // A daily quest: every day for 21 days, 10 XP a day.
    await page.goto('/home-tasks');
    await settle(page);
    await page.getByTestId('tile-daily').click();
    await page.waitForURL(/\/daily-quests/, { timeout: 90000 });
    await settle(page);
    await page.getByLabel('New daily quest').click();
    await page.getByPlaceholder('e.g. Read 20 pages').fill('Read 20 pages');
    await page.getByLabel('10 XP a day').click();
    await page.getByText('Start daily quest').click();
    await settle(page);
    await expect(page.getByTestId('daily-Read 20 pages')).toBeVisible();
    await expect(page.getByTestId('daily-Read 20 pages').getByText('Day 0 of 21')).toBeVisible();

    // And a daily quest's XP: 15 a day instead of 10.
    await page.getByLabel('Edit Read 20 pages').click();
    await page.getByLabel('15 XP a day').click();
    await page.getByLabel('Save changes to Read 20 pages').click();
    await settle(page);
    await expect(page.getByTestId('daily-Read 20 pages').getByText(/\+15 XP a day/)).toBeVisible({ timeout: 15000 });

    await page.goto('/store');
    await settle(page);
    await page.getByPlaceholder('e.g. Ice cream trip').fill('Ice cream trip');
    await page.getByLabel('Price in XP').fill('30');
    await page.getByText('Add to store', { exact: true }).last().click();
    await settle(page);
    await expect(page.getByText('Ice cream trip')).toBeVisible();

    // The parent's home is tiles: one per child, and "Needs you".
    await page.goto('/');
    await settle(page);
    await expect(page.getByTestId('child-card-Aarav')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('tile-needs-you').getByText('All caught up')).toBeVisible();
    await page.getByTestId('parent-tab-quests').click();
    await settle(page);
    await expect(page.getByTestId('tile-new').last()).toBeVisible();

    // ── Hand the phone to the child ──────────────────────────────────────────
    await page.goto('/family');
    await settle(page);
    await page.getByText('Hand the phone to Aarav').click();
    await settle(page);
    await expect(page.getByTestId('kid-streak')).toBeVisible({ timeout: 30000 });
    await dismissCelebration(page);
    // The child's home is tiles too; quests and daily quests each open their own screen.
    await expect(page.getByTestId('tile-quests')).toBeVisible();
    await expect(page.getByTestId('tile-every-day')).toBeVisible();

    // The kid screens have their own tab bar; the quests tab lists the quest.
    await page.getByTestId('kid-tab-quests').click();
    await settle(page);
    await expect(page.getByText('Your Quests', { exact: true }).last()).toBeVisible();
    await expect(page.getByText('Practise spelling words', { exact: true }).last()).toBeVisible();
    await page.getByTestId('kid-tab-home').last().click();
    await settle(page);

    // The child cannot open the parent's screens by address.
    await page.goto('/family');
    await settle(page);
    expect(await page.evaluate(() => window.location.pathname)).toBe('/');

    // The child opens "Every day" and ticks today's daily quest...
    await page.getByTestId('tile-every-day').click();
    await page.waitForURL(/\/kid-daily/, { timeout: 90000 });
    await settle(page);
    await page.getByLabel('I did it today: Read 20 pages').last().click();
    await settle(page);
    await expect(page.getByText('Sent to your parent!')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('daily-Read 20 pages').last().getByText('⏳ Waiting for your parent to check today')).toBeVisible({ timeout: 15000 });

    // ...and says the one-off quest is done.
    await page.goto('/quests');
    await settle(page);
    await page.getByLabel('I did it: Practise spelling words').last().click();
    await settle(page);
    await expect(page.getByText(/Waiting for your parent to check · \d+ XP/)).toBeVisible();

    // The child picks their own colours (the first two themes are free).
    const theme = () => page.evaluate(() => window.localStorage.getItem('acadia-theme-palette-id'));
    await page.goto('/profile');
    await settle(page);
    await page.getByLabel('Current purple').click();
    await settle(page);
    expect(await theme()).toBe('currentPurple');

    // And makes a wish.
    await page.goto('/store');
    await settle(page);
    await page.getByPlaceholder('What would you like? e.g. A new football').fill('Puppy stickers');
    await page.getByText('💭 Send wish').click();
    await settle(page);
    await expect(page.getByText('Puppy stickers -- waiting for a price')).toBeVisible();

    // And tells the parent about something helpful they did on their own.
    await page.goto('/volunteer');
    await settle(page);
    await page.getByText('Watered the plants').click();
    await page.getByPlaceholder('Tell your parent about it (optional)').fill('All of them, even the big ones');
    await page.getByText('Send to my parent').click();
    await settle(page);
    await dismissCelebration(page);
    await expect(page.getByText('⏳ Waiting for your parent', { exact: true })).toBeVisible();

    // ── The phone comes back, with the parent PIN ────────────────────────────
    await page.goto('/switch-parent');
    await settle(page);
    await page.getByTestId('parent-pin').fill('9999');
    await expect(page.getByText("That PIN isn't right.")).toBeVisible();
    await expect(page.getByTestId('parent-pin')).toBeVisible();

    await page.getByTestId('parent-pin').fill('4321');
    await settle(page);
    // Home's "Needs you" tile counts what is waiting, and opens the list.
    await expect(page.getByTestId('tile-needs-you')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('tile-needs-you').click();
    await page.waitForURL(/\/needs-you/, { timeout: 90000 });
    await settle(page);
    // Everything the child did is waiting in one "Needs you" list.
    await expect(page.getByTestId('inbox-QUEST-Practise spelling words')).toBeVisible({ timeout: 30000 });
    // The parent's phone is back in the parent's colours, not the child's.
    expect(await theme()).not.toBe('currentPurple');
    await expect(page.getByTestId('inbox-WISH-Puppy stickers')).toBeVisible();
    await expect(page.getByTestId('inbox-HELPED-Watered the plants')).toBeVisible();

    // Today's daily quest tick is there too; approving it pays the day.
    const dailyTick = page.getByTestId('inbox-DAILY-Read 20 pages');
    await expect(dailyTick.getByText(/Day 1 of 21/)).toBeVisible();
    await dailyTick.getByText('Approve', { exact: true }).click();
    await settle(page);
    await expect(page.getByTestId('inbox-DAILY-Read 20 pages')).toHaveCount(0);

    // ── The parent approves the quest from the inbox and prices the wish ─────
    await page.getByLabel('Approve Practise spelling words for Aarav').click();
    await settle(page);
    await expect(page.getByTestId('inbox-QUEST-Practise spelling words')).toHaveCount(0);
    await page.goto('/home-tasks');
    await settle(page);
    await page.getByTestId('tile-history').click();
    await page.waitForURL(/\/quest-history/, { timeout: 90000 });
    await settle(page);
    await expect(page.getByText('Approved · 50 XP').last()).toBeVisible();

    await page.goto('/store');
    await settle(page);
    const wish = page.getByTestId('wish-Puppy stickers');
    await wish.getByLabel('Price for Puppy stickers').fill('40');
    await wish.getByText('Add to store', { exact: true }).click();
    await settle(page);
    await expect(page.getByTestId('wish-Puppy stickers')).toHaveCount(0);

    // The parent rewards the volunteer task with the XP they choose.
    await page.goto('/volunteer');
    await settle(page);
    const helped = page.getByTestId('volunteer-Watered the plants');
    await expect(helped.getByText('All of them, even the big ones')).toBeVisible();
    await helped.getByText('+25', { exact: true }).click();
    await helped.getByPlaceholder('A word for them (optional)').fill('Thank you!');
    await helped.getByText('Reward', { exact: true }).click();
    await settle(page);
    // The home screen is still mounted under this one; check the reviewed list here.
    await expect(page.getByText('+25 XP').last()).toBeVisible();

    // What Aarav seems to enjoy, from what he did and asked for -- with quest ideas to match.
    // The child's tile on home opens their progress, with the interests button.
    await page.goto('/');
    await settle(page);
    await page.getByTestId('child-card-Aarav').click();
    await page.waitForURL(/\/child-progress/, { timeout: 90000 });
    await settle(page);
    await page.getByLabel("Aarav's interests").last().click();
    await settle(page);
    await expect(page.getByTestId('interests-headline')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('interest-top-nature')).toBeVisible();
    await page.getByLabel(/^Set quest: /).first().click();
    await settle(page);
    await expect(page.getByText('Set ✓')).toBeVisible();

    // ── The child signs in alone and buys something ─────────────────────────
    await page.evaluate(() => window.localStorage.clear());
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(childUsername);
    await page.getByPlaceholder('Password').fill('2468');
    await page.getByText('Log In').click();
    await settle(page);
    await expect(page.getByTestId('kid-streak')).toBeVisible({ timeout: 30000 });
    await dismissCelebration(page);
    // Their theme followed them to "their own device".
    expect(await theme()).toBe('currentPurple');

    await page.goto('/store');
    await settle(page);
    // 50 from the quest + 15 for today's reading (after the edit) + 25 for helping.
    await expect(page.getByLabel('My Coins: 90').last()).toBeVisible();
    // The home screen's store preview is still mounted under the store screen.
    await page.getByLabel(/Ice cream trip, 30 XP/).last().click();
    await page.getByText('Buy for 30 XP').click();
    await settle(page);
    await expect(page.getByTestId('celebration')).toBeVisible();
    await expect(page.getByText('You got Ice cream trip!')).toBeVisible();
  });
});
