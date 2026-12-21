const { test, expect } = require('./fixtures');

/**
 * A school student's four tabs: Home, Learn, School and Rewards.
 *
 * They replaced a home screen of six tiles over a ten-spoke wheel. Every
 * screen kept its own route, so the claims here are: the tabs open, the right
 * tab is lit wherever the student is (also after a deep link), nothing is lost,
 * other roles neither see the bar nor reach the tab screens, Home puts the
 * right thing first for different amounts of homework, empty and failed loads
 * say so plainly, nothing overflows a narrow phone, and spending points does
 * not lower the Scholar Level.
 *
 * The student-data cases stub the app's own API responses (page.route) to set
 * up each situation; the screens and rules under test are the real ones.
 */
test.describe('Student tabs', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';
  const TABS = ['home', 'learn', 'school', 'rewards'];

  async function login(page, username) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(username);
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toHaveCount(0, { timeout: 30000 });
  }
  const settle = (page) => page.waitForLoadState('networkidle');
  async function selected(page) {
    const on = [];
    for (const t of TABS) {
      if ((await page.getByTestId(`tab-${t}`).getAttribute('aria-selected')) === 'true') on.push(t);
    }
    return on;
  }
  async function tokenFor(request, email) {
    const res = await request.post(`${API}/api/mobile/auth/login`, {
      data: { email, password: process.env.DEMO_ADMIN_PASSWORD },
    });
    expect(res.ok()).toBeTruthy();
    return { Authorization: `Bearer ${(await res.json()).token}` };
  }

  test.beforeAll(async ({ request }) => {
    await request.get(`${API}/test/reset`);
  });

  test('the four tabs open, one is lit at a time, and Home has no wheel', async ({ page }) => {
    await login(page, 'arjun@gmail.com');
    await expect(page.getByTestId('student-tab-bar')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('student-home')).toBeVisible();
    expect(await selected(page)).toEqual(['home']);

    // The wheel and its section are gone from a school student's Home.
    await expect(page.getByText('EVERYTHING AT SCHOOL')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /, \d+ of \d+$/ })).toHaveCount(0);
    await expect(page.getByTestId('space-home')).toHaveCount(0);

    for (const [tab, screen, path] of [
      ['learn', 'learn-screen', '/learn'], ['school', 'school-screen', '/school'],
      ['rewards', 'rewards-screen', '/rewards'], ['home', 'student-home', '/'],
    ]) {
      await page.getByTestId(`tab-${tab}`).click();
      await settle(page);
      await expect(page.getByTestId(screen)).toBeVisible({ timeout: 30000 });
      expect(new URL(page.url()).pathname).toBe(path);
      expect(await selected(page), `${tab} is the lit tab`).toEqual([tab]);
      // Switching tabs replaces the screen rather than piling them up.
      await expect(page.getByTestId(screen)).toHaveCount(1);
    }

    // Pressing the tab you are on does nothing.
    await page.getByTestId('tab-home').click();
    await settle(page);
    await expect(page.getByTestId('student-home')).toHaveCount(1);
  });

  test('a screen lights the tab it belongs to, also when opened by link', async ({ page }) => {
    test.setTimeout(180000);
    await login(page, 'arjun@gmail.com');
    for (const [path, tab] of [
      ['/homework', 'school'], ['/student-timetable', 'school'], ['/student-attendance', 'school'],
      ['/student-results', 'school'], ['/student-news', 'school'], ['/gallery', 'school'], ['/videos', 'school'],
      ['/syllabus', 'learn'], ['/subject?code=MATH', 'learn'],
      ['/marketplace', 'rewards'], ['/challenges', 'rewards'], ['/quests', 'rewards'], ['/store', 'rewards'], ['/kid-badges', 'rewards'],
    ]) {
      await page.goto(path);
      await settle(page);
      await expect(page.getByTestId('student-tab-bar'), `${path} keeps the tab bar`).toBeVisible({ timeout: 30000 });
      expect(new URL(page.url()).pathname, `${path} opens for a student`).toBe(path.split('?')[0]);
      expect(await selected(page), `${path} belongs to ${tab}`).toEqual([tab]);
    }
    // Profile and Settings belong to no tab.
    await page.goto('/settings');
    await settle(page);
    expect(await selected(page)).toEqual([]);

    // From a deep link, a tab still goes where it says.
    await page.goto('/marketplace');
    await settle(page);
    await page.getByTestId('tab-school').click();
    await settle(page);
    await expect(page.getByTestId('school-screen')).toBeVisible({ timeout: 30000 });
  });

  test('a parent and a teacher get no tab bar and are sent home from the tab screens', async ({ browser }) => {
    for (const who of ['ramesh@gmail.com', 'teacher@greenwood.com']) {
      const ctx = await browser.newContext({ baseURL: 'http://localhost:8081' });
      const page = await ctx.newPage();
      await login(page, who);
      await expect(page.getByTestId('student-tab-bar')).toHaveCount(0);
      for (const route of ['/learn', '/school', '/rewards']) {
        await page.goto(route);
        await settle(page);
        expect(new URL(page.url()).pathname, `${who} may not open ${route}`).toBe('/');
      }
      await ctx.close();
    }
  });

  test('Home puts first what matters most, for different amounts of homework', async ({ page }) => {
    test.setTimeout(180000);
    const subject = (over) => ({
      code: 'MATH', name: 'Mathematics', colorHex: null, teachers: [], toDo: 0, overdue: 0, dueToday: 0, handedIn: 0,
      checked: 0, nextDue: null, completionRate: null, pointsEarned: 0, marksAverage: null, marksTrend: [], work: [], ...over,
    });
    let subjects = [];
    let news = [];
    await page.route('**/api/student/subjects', (r) => r.fulfill({ json: subjects }));
    await page.route('**/api/mobile/student/announcements', (r) => r.fulfill({ json: news }));
    await login(page, 'arjun@gmail.com');

    const cases = [
      [[subject({ toDo: 3, overdue: 2 })], [], 'overdue', '2 pieces of homework overdue'],
      [[subject({ toDo: 1, dueToday: 1 })], [], 'dueToday', '1 piece of homework due today'],
      [[subject({ toDo: 2 })], [{ id: 'n1', title: 'Sports day moved', createdAt: new Date().toISOString() }], 'news', 'New from school'],
      [[subject({ toDo: 2 })], [], 'homework', '2 pieces of homework to do'],
      [[], [], 'clear', 'You’re all caught up'],
    ];
    for (const [s, n, kind, text] of cases) {
      subjects = s;
      news = n;
      // A full load: Home asks the server again (the cache lives in the page).
      await page.goto('/');
      await settle(page);
      await expect(page.getByTestId(`home-priority-${kind}`)).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId(`home-priority-${kind}`)).toHaveText(text);
    }
    // The action goes where it says.
    subjects = [subject({ toDo: 3, overdue: 2 })];
    await page.reload();
    await settle(page);
    await page.getByTestId('home-priority-action').click();
    await page.waitForURL(/\/homework/, { timeout: 90000 });
  });

  test('empty and failed loads say so, briefly', async ({ page }) => {
    await page.route('**/api/student/subjects', (r) => r.fulfill({ json: [] }));
    await page.route('**/api/mobile/student/announcements', (r) => r.fulfill({ status: 500, json: { error: 'down' } }));
    await login(page, 'arjun@gmail.com');

    await expect(page.getByTestId('home-news-empty')).toContainText('Couldn’t load school news', { timeout: 30000 });
    await page.getByTestId('tab-school').click();
    await settle(page);
    await expect(page.getByTestId('school-updates-empty')).toContainText('Couldn’t load school news', { timeout: 30000 });
    await page.getByTestId('tab-learn').click();
    await settle(page);
    await expect(page.getByTestId('learn-subjects-empty')).toContainText('No subjects yet', { timeout: 30000 });
    // A school without TenUp shows no chapter practice at all, rather than a dead button.
    await expect(page.getByTestId('learn-chapters')).toHaveCount(0);
  });

  test('nothing overflows or breaks mid-word on a narrow phone', async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://localhost:8081', viewport: { width: 320, height: 640 } });
    const page = await ctx.newPage();
    await login(page, 'arjun@gmail.com');
    for (const [tab, screen] of [['home', 'student-home'], ['learn', 'learn-screen'], ['school', 'school-screen'], ['rewards', 'rewards-screen']]) {
      if (tab !== 'home') await page.getByTestId(`tab-${tab}`).click();
      await settle(page);
      await expect(page.getByTestId(screen)).toBeVisible({ timeout: 30000 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, `${tab} fits 320px without sideways scrolling`).toBeLessThanOrEqual(320);
      // Every row title is one line: a title that wrapped would be twice the height.
      // (TenUp chapter rows may take two lines, at a space, beside their button.)
      const titles = await page.getByTestId(screen).locator('[role="button"][data-testid]:not([data-testid^="learn-chapter-"]) div[dir="auto"]').evaluateAll((els) => els
        .filter((e) => Number(getComputedStyle(e).fontWeight) >= 600 && e.textContent.trim().length > 0 && e.children.length === 0)
        .map((e) => ({ text: e.textContent, wrapped: e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5 })));
      expect(titles.length, `${tab}: row titles were measured`).toBeGreaterThan(0);
      expect(titles.filter((t) => t.wrapped).map((t) => t.text), `${tab}: no row title wraps`).toEqual([]);
    }
    // The tab labels stay whole.
    for (const t of ['Home', 'Learn', 'School', 'Rewards']) {
      await expect(page.getByTestId('student-tab-bar').getByText(t, { exact: true })).toBeVisible();
    }
    await ctx.close();
  });

  test('spending school points lowers the points, not the Scholar Level', async ({ page, request }) => {
    await request.get(`${API}/test/reset`);
    const student = await tokenFor(request, 'arjun@gmail.com');
    const before = await (await request.get(`${API}/api/mobile/student/dashboard`, { headers: student })).json();
    const item = (before.rewardInventoryList ?? [])
      .filter((r) => r.xpCost > 0 && r.xpCost <= before.metrics.schoolXp)
      .sort((a, b) => a.xpCost - b.xpCost)[0];
    test.skip(!item, 'no school reward the student can afford in the seed');

    const bought = await request.post(`${API}/api/student/rewards/${item.id}/redeem`, { headers: student });
    expect(bought.ok()).toBeTruthy();
    const after = await (await request.get(`${API}/api/mobile/student/dashboard`, { headers: student })).json();
    expect(after.metrics.schoolXp).toBe(before.metrics.schoolXp - item.xpCost);
    expect(after.metrics.totalXp, 'XP earned is untouched by spending').toBe(before.metrics.totalXp);
    expect(after.metrics.scholarLevel).toBe(before.metrics.scholarLevel);

    await login(page, 'arjun@gmail.com');
    await page.getByTestId('tab-rewards').click();
    await settle(page);
    await expect(page.getByTestId('rewards-xp')).toHaveText(`${before.metrics.totalXp.toLocaleString('en-US')} XP earned`, { timeout: 30000 });
    await expect(page.getByTestId('rewards-school-store'))
      .toContainText(`${after.metrics.schoolXp.toLocaleString('en-US')} school points`);
    await expect(page.getByTestId('top-points')).toHaveCount(0); // that chip is Home's
    await page.getByTestId('tab-home').click();
    await settle(page);
    await expect(page.getByTestId('top-points')).toContainText(String(after.metrics.schoolXp));
  });
});
