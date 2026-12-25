const { test, expect } = require('./fixtures');

/**
 * A school parent's Home: about one child at a time, with chips to switch
 * child, four tabs, and "Cheer effort at home", which sets a quest worth
 * Parent points that land when the parent approves it.
 *
 * The seed's parent has one child, so the switching case answers the dashboard
 * itself (page.route) with a second one; everything else is the real server.
 */
test.describe('Parent home', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';
  const settle = (page) => page.waitForLoadState('networkidle');

  async function login(page) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('ramesh@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await settle(page);
    await expect(page.getByPlaceholder('Password')).toHaveCount(0, { timeout: 30000 });
    await expect(page.getByTestId('parent-home')).toBeVisible({ timeout: 30000 });
  }

  test.beforeAll(async ({ request }) => {
    await request.get(`${API}/test/reset`);
  });

  test('shows the child\'s day, and the four tabs open', async ({ page }) => {
    // The average is worked out from the marks the server sent, whatever other specs have entered.
    const answered = page.waitForResponse((r) => r.url().includes('/api/mobile/parent/dashboard') && r.ok());
    await login(page);
    const marks = (await (await answered).json()).subjectPerformance.map((s) => s.averagePercentage);
    const average = Math.round(marks.reduce((a, b) => a + b, 0) / marks.length);
    await expect(page.getByTestId('child-chip-Arjun')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('parent-progress')).toContainText(`${average}%`, { timeout: 30000 });
    await expect(page.getByTestId('tile-child-homework')).toContainText('4 due', { timeout: 30000 });
    await expect(page.getByTestId('parent-fees-due')).toContainText('1 instalment overdue');

    for (const [tab, path] of [['progress', '/performance'], ['messages', '/messages'], ['rewards', '/rewards'], ['home', '/']]) {
      await page.getByTestId(`parent-tab-${tab}`).click();
      await settle(page);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.getByTestId(`parent-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('a chip switches the whole page to that child', async ({ page }) => {
    let real;
    await page.route('**/api/mobile/parent/dashboard**', async (route) => {
      real = real ?? await (await route.fetch()).json();
      const second = { ...real.children[0], id: '00000000-0000-0000-0000-000000000002', firstName: 'Diya' };
      const chosen = route.request().url().includes(second.id) ? second : real.children[0];
      await route.fulfill({ json: {
        ...real, children: [real.children[0], second], selectedStudentId: chosen.id,
        student: { ...real.student, id: chosen.id, firstName: chosen.firstName },
        attendanceStatus: chosen === second ? 'ABSENT' : 'PRESENT',
      } });
    });
    await login(page);
    await expect(page.getByTestId('parent-attendance-today')).toContainText('Arjun is present');
    await page.getByTestId('child-chip-Diya').click();
    await settle(page);
    await expect(page.getByTestId('child-chip-Diya')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('child-chip-Arjun')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('parent-attendance-today')).toContainText('Diya is absent', { timeout: 30000 });
    await expect(page.getByTestId('parent-progress')).toContainText('Diya’s progress');
  });

  test('a cheer sets a quest for the child, worth its Parent points', async ({ page, request }) => {
    await login(page);
    await expect(page.getByTestId('cheer-points')).toHaveText('100 pts');
    const sent = page.waitForRequest((r) => r.method() === 'POST' && (r.postData() ?? '').includes('Read for 20 minutes'));
    await page.getByTestId('cheer-reading').click();
    expect(JSON.parse((await sent).postData())).toMatchObject({ title: 'Read for 20 minutes', xpReward: 10 });
    await expect(page.getByText('Sent to Arjun')).toBeVisible({ timeout: 15000 });

    const res = await request.post(`${API}/api/mobile/auth/login`, {
      data: { email: 'arjun@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD },
    });
    const kid = { Authorization: `Bearer ${(await res.json()).token}` };
    const home = await (await request.get(`${API}/api/family/kid/home`, { headers: kid })).json();
    expect(JSON.stringify(home)).toContain('Read for 20 minutes');

    await page.getByTestId('cheer-custom').click();
    await page.waitForURL(/\/quest-new\?child=/, { timeout: 90000 });
  });
});
