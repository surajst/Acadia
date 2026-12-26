const { test, expect } = require('./fixtures');

/**
 * The parent's Progress tab draws marks by subject: one line per subject on a
 * shared time axis, chips to show or hide each line, the last one staying on,
 * and a tapped point naming its test.
 *
 * The dashboard is answered with fixed marks (page.route) so the lines are known;
 * sign-in and everything else is the real server.
 */
test.describe('Parent marks chart', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';
  const settle = (page) => page.waitForLoadState('networkidle');
  const MARKS = [
    { subjectCode: 'MATHEMATICS', averagePercentage: 91.3, trend: [88, 91, 95],
      points: [{ title: 'Unit test 1', date: '2026-07-14', percentage: 88 }, { title: 'Half-yearly', date: '2026-09-22', percentage: 91 }, { title: 'Unit test 2', date: '2026-11-18', percentage: 95 }] },
    { subjectCode: 'ENGLISH', averagePercentage: 82.3, trend: [82, 80, 85],
      points: [{ title: 'Unit test 1', date: '2026-07-15', percentage: 82 }, { title: 'Half-yearly', date: '2026-09-23', percentage: 80 }, { title: 'Unit test 2', date: '2026-11-19', percentage: 85 }] },
    { subjectCode: 'SCIENCE', averagePercentage: 88, trend: [86, 90],
      points: [{ title: 'Unit test 1', date: '2026-07-16', percentage: 86 }, { title: 'Half-yearly', date: '2026-09-24', percentage: 90 }] },
  ];

  test.beforeAll(async ({ request }) => {
    await request.get(`${API}/test/reset`);
  });

  test('lines per subject, chips hide and show them, one stays on', async ({ page }) => {
    for (const path of ['**/api/mobile/parent/dashboard**', '**/api/mobile/parent/subject-performance**']) {
      await page.route(path, async (route) => {
        const real = await (await route.fetch()).json();
        await route.fulfill({ json: Array.isArray(real) ? MARKS : { ...real, subjectPerformance: MARKS } });
      });
    }
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('ramesh@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await expect(page.getByTestId('parent-home')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('parent-tab-progress').click();
    await settle(page);

    const chart = page.getByTestId('marks-chart');
    await expect(chart).toBeVisible({ timeout: 30000 });
    const picture = chart.getByTestId('marks-picture');
    await expect(picture).toHaveAttribute('aria-label', /88%, 91%, 95%/);
    await expect(chart.locator('path')).toHaveCount(3);

    for (const code of ['ENGLISH', 'SCIENCE']) await chart.getByTestId(`marks-chip-${code}`).click();
    await expect(chart.locator('path')).toHaveCount(1);
    await expect(picture).not.toHaveAttribute('aria-label', /80%/);

    // The last line shown stays on.
    await chart.getByTestId('marks-chip-MATHEMATICS').click();
    await expect(chart.locator('path')).toHaveCount(1);
    await expect(chart.getByTestId('marks-chip-MATHEMATICS')).toHaveAttribute('aria-checked', 'true');

    await chart.getByTestId('marks-chip-SCIENCE').click();
    await expect(chart.locator('path')).toHaveCount(2);

    await chart.getByTestId('marks-point-MATHEMATICS-2').click();
    await expect(chart.getByTestId('marks-picked')).toContainText('Unit test 2: 95%');
  });
});
