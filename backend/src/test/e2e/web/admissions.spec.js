const { test, expect } = require('@playwright/test');

async function login(page, username, password) {
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'));
}

/**
 * The admissions desk: the calling agent's two addresses, a finished call
 * reported to the webhook turning into an enquiry, the office working it, and
 * a walk-in added by hand. CI has no Nutaan key, so the call is taken on the
 * private address alone and shows as unchecked.
 */
test.describe('Admissions enquiries', () => {

  test('A reported call becomes an enquiry the office can work', async ({ page }) => {
    const suffix = Date.now();
    const parent = `Ramesh E2E ${suffix}`;
    await login(page, 'admin@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);

    await page.goto('/web/admin/admissions');
    await expect(page.locator('a.navlink', { hasText: 'Admissions' })).toHaveClass(/active/);

    // Setup: what the agent may say, and the two addresses.
    await page.click('[data-tab="setup"]');
    await expect(page.locator('#webhookUrl')).toContainText('/api/public/admissions/calls/');
    await page.fill('[name="eligibility"]', `Grade 1: six years by 1 June (${suffix})`);
    await page.click('#settingsForm button[type="submit"]');
    await expect(page.locator('#settingsMsg')).toContainText('Saved');

    const infoUrl = await page.locator('#infoUrl').textContent();
    const webhookUrl = await page.locator('#webhookUrl').textContent();
    const info = await page.request.get(infoUrl);
    expect(info.status()).toBe(200);
    const text = await info.text();
    expect(text).toContain('Answer only from this page');
    expect(text).toContain(`six years by 1 June (${suffix})`);

    // The agent reports a finished call.
    const report = {
      callId: `e2e-${suffix}`,
      fromNumber: '+919876500001',
      outcome: 'completed',
      recordingUrl: 'https://example.com/call.wav',
      analysis: {
        summary: 'Asked about Grade 3 admission and fees',
        extractedData: { parent_name: parent, child_name: 'Arjun', class_wanted: 'Grade 3' },
      },
    };
    const posted = await page.request.post(webhookUrl, { data: report });
    expect(posted.status()).toBe(200);
    expect((await posted.json()).result).toBe('created');
    const again = await page.request.post(webhookUrl, { data: report });
    expect((await again.json()).result).toBe('already_filed');

    // It is on the desk, and can be worked.
    await page.click('[data-tab="enquiries"]');
    await page.reload();
    const row = page.locator('.adm-row', { hasText: parent });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Grade 3');
    await row.click();
    await expect(page.locator('#detailBody')).toContainText('Asked about Grade 3 admission and fees');
    await expect(page.locator('#detailBody a[href="tel:+919876500001"]')).toBeVisible();

    await page.selectOption('#dStatus', 'CONTACTED');
    await expect(page.locator('#dNotes')).toContainText('Status: New → Contacted');
    await page.fill('#dNote', 'Visiting on Saturday');
    await page.click('#dNoteForm button[type="submit"]');
    await expect(page.locator('#dNotes')).toContainText('Visiting on Saturday');
    await expect(row.locator('.badge')).toContainText('Contacted');

    // A walk-in added by the office.
    const walkIn = `Lata E2E ${suffix}`;
    await page.click('#addToggle');
    await page.fill('#addForm [name="parentName"]', walkIn);
    await page.fill('#addForm [name="phone"]', '98450 12345');
    await page.fill('#addForm [name="childName"]', 'Diya');
    await page.click('#addForm button[type="submit"]');
    await expect(page.locator('.adm-row', { hasText: walkIn })).toContainText('Walk-in');

    // A made-up address files nothing.
    const bogus = await page.request.post('/api/public/admissions/calls/not-a-real-token', { data: report });
    expect(bogus.status()).toBe(404);
  });

  test('Only an admin reaches the admissions desk', async ({ page }) => {
    await login(page, 'teacher@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);
    const res = await page.goto('/web/admin/admissions');
    expect(res.status()).toBe(403);
    const api = await page.request.get('/api/admin/admissions/enquiries');
    expect(api.status()).toBe(403);
  });
});
