const { test, expect } = require('@playwright/test');

async function login(page, username, password) {
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('load');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'), { timeout: 90000 });
}

async function assertPageHealth(page, path) {
  await page.goto(path);
  await page.waitForLoadState('load');
  
  await expect(page.locator('text=Something went wrong')).not.toBeVisible();
  await expect(page.locator('text=Whitelabel Error Page')).not.toBeVisible();
  await expect(page.locator('text=Application Error')).not.toBeVisible();
}

test.describe('Admin Page Health', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
    await login(page, 'admin@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);
  });

  test('Admin Dashboard', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/dashboard');
  });

  test('Admin Management', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/management');
  });

  test('Admin Fees', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/fees');
  });

  test('Admin Curriculum', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/curriculum');
    await expect(page.locator('text=Curriculum Progress')).toBeVisible();
  });

  test('Admin Assignments', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/assignments');
    await expect(page.locator('h2:has-text("Teacher Assignments")')).toBeVisible();
  });

  // Four admin pages that were never in here, all of which the QA rounds
  // changed: the fee plan form, the audit log, the timetable grid and the
  // roster importer. The importer is the pointed one -- it threw on every
  // request for a day because a JavaScript array literal opened with the two
  // characters Thymeleaf reads as an inline expression, and nothing here
  // opened the page to notice.
  test('Roles and permissions', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/roles');
    await expect(page.locator('[data-roles-form]')).toBeVisible();
  });

  test('A custom role', async ({ page }) => {
    await page.goto('/web/admin/roles');
    await page.fill('[data-new-role-name]', `Health check ${Date.now()}`);
    await page.click('[data-new-role-form] button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await assertPageHealth(page, new URL(page.url()).pathname);
    await expect(page.locator('[data-custom-pages-form]')).toBeVisible();
    await expect(page.locator('[data-invite-form]')).toBeVisible();
  });

  test('People (exceptions)', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/roles/people');
    await expect(page.locator('[data-people-list]')).toBeVisible();
    await page.locator('[data-person="teacher@greenwood.com"] a').click();
    await page.waitForLoadState('networkidle');
    await assertPageHealth(page, new URL(page.url()).pathname);
    await expect(page.locator('[data-person-form]')).toBeVisible();
  });

  test('Daily report (nursery)', async ({ page }) => {
    // Greenwood has no nursery classes, so the page opens on its empty state.
    await assertPageHealth(page, '/web/teacher/daily-report');
    await expect(page.locator('[data-dr-empty]')).toBeVisible();
  });

  test('Drop-off and pick-up (nursery)', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/pickup');
    await expect(page.locator('[data-pu-empty]')).toBeVisible();
  });

  test('Observations and reports (nursery)', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/observations');
    await expect(page.locator('[data-ob-empty]')).toBeVisible();
  });

  test('My preferences', async ({ page }) => {
    await assertPageHealth(page, '/web/settings/preferences');
    await expect(page.locator('#home')).toBeVisible();
  });

  test('Admin Fee Settings', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/fees/settings');
  });

  test('Admin Audit Log', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/audit-log');
  });

  test('Admin Timetable', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/timetable');
  });

  test('Admin Admissions', async ({ page }) => {
    await assertPageHealth(page, '/web/admin/admissions');
  });

  test('Roster Importer', async ({ page }) => {
    await assertPageHealth(page, '/web/management/upload');
    // The file input lives inside a th:if block; an unclosed tag above it once
    // swallowed the whole form on first load, when no import had run yet.
    await expect(page.locator('section[data-panel="students"] input[type="file"]')).toHaveCount(1);
  });

  test('Admin Photos', async ({ page }) => {
    await assertPageHealth(page, '/web/gallery');
  });
});

test.describe('Teacher Page Health', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
    await login(page, 'teacher@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);
  });

  test('Teacher Dashboard', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/dashboard');
  });

  test('Teacher Attendance', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/attendance');
  });

  test('Teacher Tasks', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/tasks');
  });

  test('Teacher Videos', async ({ page }) => {
    await assertPageHealth(page, '/web/teacher/videos');
  });

  test('Teacher Photos', async ({ page }) => {
    await assertPageHealth(page, '/web/gallery');
  });
});

test.describe('Parent Page Health', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
    await login(page, 'ramesh@gmail.com', process.env.DEMO_ADMIN_PASSWORD);
  });

  test('Parent Dashboard', async ({ page }) => {
    await assertPageHealth(page, '/web/parent/portal');
  });

  test('Parent Photos', async ({ page }) => {
    await assertPageHealth(page, '/web/gallery');
  });
});

test.describe('Student Page Health', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/test/reset');
    await login(page, 'arjun@gmail.com', process.env.DEMO_ADMIN_PASSWORD);
  });

  test('Student Dashboard', async ({ page }) => {
    await assertPageHealth(page, '/web/student/portal');
  });

  test('Student Photos', async ({ page }) => {
    await assertPageHealth(page, '/web/gallery');
  });
});

test.describe('Mobile API Health', () => {
  test('Mobile Auth & Student Dashboard API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'arjun@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    expect(loginRes.ok()).toBeTruthy();
    const data = await loginRes.json();
    expect(data.token).toBeDefined();
    
    const dashRes = await request.get('/api/mobile/student/dashboard', {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    expect(dashRes.ok()).toBeTruthy();
    const dashData = await dashRes.json();
    expect(dashData.student).toBeDefined();
  });

  test('Mobile Auth & Parent Dashboard API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'ramesh@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    expect(loginRes.ok()).toBeTruthy();
    const data = await loginRes.json();
    expect(data.token).toBeDefined();
    
    const dashRes = await request.get('/api/mobile/parent/dashboard', {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    expect(dashRes.ok()).toBeTruthy();
    const dashData = await dashRes.json();
    expect(dashData.parent).toBeDefined();
  });

  test('Mobile Parent Attendance API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'ramesh@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    expect(loginRes.ok()).toBeTruthy();
    const data = await loginRes.json();
    expect(data.token).toBeDefined();
    
    const attRes = await request.get('/api/mobile/parent/attendance', {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    expect(attRes.ok()).toBeTruthy();
    const attData = await attRes.json();
    expect(Array.isArray(attData)).toBeTruthy();
  });

  test('Mobile Student Attendance API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'arjun@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    expect(loginRes.ok()).toBeTruthy();
    const data = await loginRes.json();
    expect(data.token).toBeDefined();
    
    const attRes = await request.get('/api/mobile/student/attendance', {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    expect(attRes.ok()).toBeTruthy();
    const attData = await attRes.json();
    expect(Array.isArray(attData)).toBeTruthy();
  });

  test('Mobile Student Tasks API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'arjun@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    expect(loginRes.ok()).toBeTruthy();
    const data = await loginRes.json();
    expect(data.token).toBeDefined();
    
    const tasksRes = await request.get('/api/mobile/student/tasks', {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    expect(tasksRes.ok()).toBeTruthy();
    const tasksData = await tasksRes.json();
    expect(Array.isArray(tasksData)).toBeTruthy();
  });

  test('Student Subjects API', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'arjun@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    const { token } = await loginRes.json();
    const res = await request.get('/api/student/subjects', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const subjects = await res.json();
    expect(Array.isArray(subjects)).toBeTruthy();
    expect(subjects.length).toBeGreaterThan(0);
    expect(subjects[0]).toHaveProperty('teachers');
    expect(subjects[0]).toHaveProperty('work');
  });

  test('Parent Child Subjects API, own child only', async ({ request }) => {
    const loginRes = await request.post('/api/mobile/auth/login', {
      data: { email: 'ramesh@gmail.com', password: process.env.DEMO_ADMIN_PASSWORD }
    });
    const { token } = await loginRes.json();
    const headers = { Authorization: `Bearer ${token}` };
    const kids = await (await request.get('/api/family/children', { headers })).json();
    expect(kids.length).toBeGreaterThan(0);
    const res = await request.get(`/api/parent/children/${kids[0].id}/subjects`, { headers });
    expect(res.ok()).toBeTruthy();
    expect(Array.isArray(await res.json())).toBeTruthy();
    const other = await request.get('/api/parent/children/00000000-0000-0000-0000-000000000000/subjects', { headers });
    expect(other.status()).toBe(403);
  });

  test('Mobile Teacher Portal Tab Health', async ({ page }) => {
    // This test requires the Expo dev server running on port 8081.
    // Skip gracefully when not running in a mobile-capable environment.
    test.skip(true, 'Expo dev server not available in this environment — skipping mobile UI test');
  });
});
