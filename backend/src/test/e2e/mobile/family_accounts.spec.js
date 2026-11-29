const { test, expect } = require('./fixtures');

/**
 * Family accounts: a parent using ACADIA with no school.
 *
 * One walk through what a family actually does, in order: sign up, add a child,
 * set a quest and a reward, hand the phone to the child, the child claims the
 * quest, the phone comes back with the parent PIN (after one wrong try), the
 * parent approves it -- and finally the child signs in on their own with a
 * username and PIN. Each step needs the one before, so it is one test.
 */
test.describe('Family accounts', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  test.setTimeout(180000);

  const stamp = Date.now().toString(36);
  const parentEmail = `family-${stamp}@example.com`;
  const childUsername = `aarav${stamp}`;

  async function signedIn(page) {
    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toHaveCount(0, { timeout: 30000 });
  }

  test('sign up, add a child, share the phone, and the child signs in alone', async ({ page }) => {
    // ── Sign up ──────────────────────────────────────────────────────────────
    await page.goto('/');
    await page.getByText('Create a family account').click();
    await page.getByPlaceholder('Full name').fill('Asha Kumar');
    await page.getByPlaceholder('you@example.com').fill(parentEmail);
    await page.getByPlaceholder('At least 8 characters').fill('correct-horse');
    await page.getByPlaceholder('4-digit PIN').fill('4321');

    // Consent is required, and says so.
    await page.getByText('Create account', { exact: true }).click();
    await expect(page.getByText('Please confirm you are the parent or guardian.')).toBeVisible();

    await page.getByTestId('family-consent').click();
    await page.getByText('Create account', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Add your first child')).toBeVisible({ timeout: 30000 });

    // ── Add a child ──────────────────────────────────────────────────────────
    await page.goto('/family');
    await page.waitForLoadState('networkidle');
    await page.getByText('+ Add a child').click();
    await page.getByPlaceholder('First name').fill('Aarav');
    await page.getByPlaceholder('Class (optional), e.g. Class 6').fill('Class 6');
    await page.getByPlaceholder('Username, e.g. aarav.k').fill(childUsername);
    await page.getByPlaceholder('PIN (4-6 digits)').fill('2468');
    await page.getByText('Add child', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('family-child-Aarav')).toBeVisible();
    await expect(page.getByText(`@${childUsername}`, { exact: false })).toBeVisible();

    // ── Set a quest and a reward ─────────────────────────────────────────────
    await page.goto('/home-tasks');
    await page.waitForLoadState('networkidle');
    await page.getByPlaceholder('e.g. Read for 20 minutes').fill('Read for 20 minutes');
    await page.getByText('Set quest', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Read for 20 minutes')).toBeVisible();

    await page.getByPlaceholder('e.g. Ice cream on Sunday').fill('Ice cream on Sunday');
    await page.getByText('Add reward', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ice cream on Sunday')).toBeVisible();

    // ── Hand the phone to the child ──────────────────────────────────────────
    await page.goto('/family');
    await page.waitForLoadState('networkidle');
    await page.getByText('Hand the phone to Aarav').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Set by your family', { exact: false })).toBeVisible({ timeout: 30000 });

    // The child cannot open the parent's screens by address.
    await page.goto('/family');
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.location.pathname)).toBe('/');

    // The child marks the quest done.
    await page.getByText('Claim', { exact: true }).click();
    await page.waitForLoadState('networkidle');

    // ── The phone comes back, with the parent PIN ────────────────────────────
    await page.goto('/switch-parent');
    await page.waitForLoadState('networkidle');
    await page.getByTestId('parent-pin').fill('9999');
    await expect(page.getByText("That PIN isn't right.")).toBeVisible();
    // A wrong PIN must not sign the child out.
    await expect(page.getByTestId('parent-pin')).toBeVisible();

    await page.getByTestId('parent-pin').fill('4321');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('1 thing waiting for you')).toBeVisible({ timeout: 30000 });

    // ── The parent approves ──────────────────────────────────────────────────
    await page.goto('/home-tasks');
    await page.waitForLoadState('networkidle');
    await page.getByText('Approve', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Approved · 50 XP')).toBeVisible();

    // ── The child signs in on their own device ──────────────────────────────
    await page.evaluate(() => window.localStorage.clear());
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(childUsername);
    await page.getByPlaceholder('Password').fill('2468');
    await page.getByText('Log In').click();
    await signedIn(page);
    await expect(page.getByText('Aarav', { exact: false }).first()).toBeVisible();
  });
});
