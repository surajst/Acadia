const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { test, expect } = require('./fixtures');

/**
 * TenUp practice inside ACADIA (docs/integrations/acadia-tenup.md).
 *
 * A Maths topic named like one of TenUp's chapters gets a Practise button on the student's Syllabus.
 * Tapping it opens TenUp with a signed note; when TenUp sends the chapter-check result back, the
 * topic shows the score, and a passing score completes it.
 *
 * Covers GET /api/mobile/student/tenup/topics, POST /api/mobile/student/tenup/launch,
 * PUT /api/admin/tenup/topics/{id} and POST /api/integrations/tenup/results.
 *
 * Needs the backend started with ACADIA_TENUP_LAUNCH_SECRET, ACADIA_TENUP_RESULTS_SECRET and
 * TENUP_BASE_URL (CI sets throwaway values in .github/workflows/ci.yml). TenUp itself is not
 * contacted: its address is answered by the test.
 */
test.describe('TenUp practice', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';
  const TENUP = (process.env.TENUP_BASE_URL || 'https://tenup.concept-edu.com').replace(/\/+$/, '');
  const RESULTS_SECRET = process.env.ACADIA_TENUP_RESULTS_SECRET;
  const CHAPTERS = JSON.parse(fs.readFileSync(
    path.join(__dirname, '../../../main/resources/tenup/chapters.json'), 'utf8')).chapters;

  async function tokenFor(request, email) {
    const res = await request.post(`${API}/api/mobile/auth/login`, {
      data: { email, password: process.env.DEMO_ADMIN_PASSWORD },
    });
    expect(res.ok()).toBeTruthy();
    return { Authorization: `Bearer ${(await res.json()).token}` };
  }

  function signedResult(body) {
    const t = Math.floor(Date.now() / 1000);
    const v1 = crypto.createHmac('sha256', RESULTS_SECRET).update(`${t}.${body}`).digest('hex');
    return { 'Content-Type': 'application/json', 'X-TenUp-Signature': `t=${t},v1=${v1}` };
  }

  test('student opens TenUp from Syllabus; the result comes back as a score and a completed topic', async ({ page, request }) => {
    test.skip(!RESULTS_SECRET, 'the backend under test has no TenUp secrets');
    test.setTimeout(300000);
    await request.get(`${API}/test/reset`);

    const student = await tokenFor(request, 'arjun@gmail.com');
    const admin = await tokenFor(request, 'admin@greenwood.com');

    // Arjun's class, from his own syllabus; TenUp covers Classes 6 to 10.
    const syllabus = await (await request.get(`${API}/api/mobile/student/syllabus`, { headers: student })).json();
    const standard = syllabus[0]?.standard;
    const chapter = CHAPTERS.find((c) => c.grade === standard);
    test.skip(!chapter, `TenUp has no chapters for Class ${standard}`);

    // Leftovers from an interrupted run would also match the chapter.
    const existing = await (await request.get(`${API}/api/admin/curriculum?standard=${standard}`, { headers: admin })).json();
    for (const t of (Array.isArray(existing) ? existing : []).filter((x) => x.topicName === chapter.name)) {
      await request.delete(`${API}/api/admin/curriculum/${t.id}`, { headers: admin });
    }

    // A school admin adds the Maths topic, then pins it to the chapter.
    const created = await request.post(`${API}/api/admin/curriculum`, {
      headers: admin,
      data: { subjectCode: 'MATH', standard, topicName: chapter.name, xpReward: 30 },
    });
    expect(created.ok()).toBeTruthy();
    const topicId = (await created.json()).id;
    try {
      const pinned = await request.put(`${API}/api/admin/tenup/topics/${topicId}`, {
        headers: admin, data: { tenupChapter: chapter.code },
      });
      expect(pinned.ok()).toBeTruthy();
      expect((await pinned.json()).matched).toBe(chapter.code);
      const wrongClass = CHAPTERS.find((c) => c.grade !== standard);
      expect((await request.put(`${API}/api/admin/tenup/topics/${topicId}`, {
        headers: admin, data: { tenupChapter: wrongClass.code },
      })).status()).toBe(400);

      const topics = await (await request.get(`${API}/api/mobile/student/tenup/topics`, { headers: student })).json();
      expect(topics.find((t) => t.topicId === topicId)).toMatchObject({ chapter: chapter.code, lastScore: null });

      // ── The student taps Practise on Syllabus ───────────────────────────
      await page.context().route(`${TENUP}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<p>TenUp</p>' }));
      await page.goto('/');
      await page.getByPlaceholder('Email / Username').fill('arjun@gmail.com');
      await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
      await page.getByText('Log In').click();
      await page.waitForLoadState('networkidle');
      await page.getByTestId('tab-school').click();
      await page.waitForLoadState('networkidle');
      await page.getByTestId('school-syllabus').click();
      await page.waitForLoadState('networkidle');

      const practise = page.getByTestId(`tenup-practise-${topicId}`).last();
      await expect(practise).toBeVisible({ timeout: 30000 });
      const [tab] = await Promise.all([page.waitForEvent('popup'), practise.click()]);
      await tab.waitForURL(/\/partner\/acadia\/launch\?t=/, { timeout: 90000 });
      const note = decodeURIComponent(new URL(tab.url()).searchParams.get('t'));
      const claims = JSON.parse(Buffer.from(note.split('.')[1], 'base64url').toString('utf8'));
      expect(claims).toMatchObject({ iss: 'acadia', aud: 'tenup', grade: standard, chapter: chapter.code });
      expect(claims.exp - claims.iat).toBe(120);
      await tab.close();

      // ── TenUp sends the chapter-check result back ───────────────────────
      const body = JSON.stringify({
        v: 1, event_id: crypto.randomUUID(), type: 'chapter_check.completed', student: claims.sub, school: claims.school,
        chapter: chapter.code, chapter_name: chapter.name, score: 7, max: 10, completed_at: new Date().toISOString(),
      });
      const sent = await request.post(`${API}/api/integrations/tenup/results`, { headers: signedResult(body), data: body });
      expect(sent.status()).toBe(200);
      expect(await sent.json()).toMatchObject({ ok: true, duplicate: false });
      const resent = await request.post(`${API}/api/integrations/tenup/results`, { headers: signedResult(body), data: body });
      expect(await resent.json()).toMatchObject({ ok: true, duplicate: true });
      expect((await request.post(`${API}/api/integrations/tenup/results`, {
        headers: { 'Content-Type': 'application/json', 'X-TenUp-Signature': 't=1,v1=00' }, data: body,
      })).status()).toBe(401);

      // The Syllabus shows the score, and 7/10 completes the topic.
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.getByTestId('tab-school').click();
      await page.waitForLoadState('networkidle');
      await page.getByTestId('school-syllabus').click();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('text="Last practice check: 7/10" >> visible=true').first()).toBeVisible({ timeout: 30000 });
      const after = await (await request.get(`${API}/api/mobile/student/syllabus`, { headers: student })).json();
      expect(after.find((t) => t.id === topicId)).toMatchObject({ completed: true });

      // ── Learn (from School) lists the chapter with its score ──────────────────
      const topicsAfter = await (await request.get(`${API}/api/mobile/student/tenup/topics`, { headers: student })).json();
      expect(topicsAfter.find((t) => t.topicId === topicId))
        .toMatchObject({ chapter: chapter.code, chapterName: chapter.name, lastScore: 7, lastMax: 10 });
      expect(topicsAfter.find((t) => t.topicId === topicId).lastAt).toBeTruthy();
      await page.getByTestId('tab-school').click();
      await page.waitForLoadState('networkidle');
      await page.getByTestId('school-learn').click();
      await page.waitForLoadState('networkidle');
      const row = page.getByTestId(`learn-chapter-${chapter.code}`);
      await expect(row).toBeVisible({ timeout: 30000 });
      await expect(row.getByText('Last check: 7/10')).toBeVisible();
      await expect(page.getByTestId(`learn-practise-${chapter.code}`)).toBeVisible();

      // ── And Home offers to continue it ──────────────────────────────────
      await page.getByTestId('tab-home').click();
      await page.waitForLoadState('networkidle');
      const resume = page.getByTestId('continue-learning');
      await expect(resume).toBeVisible({ timeout: 30000 });
      await expect(resume.getByText('Continue learning')).toBeVisible();
      await expect(resume.getByText(chapter.name)).toBeVisible();
      await expect(resume.getByText('Last chapter check: 7/10')).toBeVisible();
      const [again] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('continue-learning-open').click()]);
      await again.waitForURL(/\/partner\/acadia\/launch\?t=/, { timeout: 90000 });
      await again.close();
    } finally {
      await request.delete(`${API}/api/admin/curriculum/${topicId}`, { headers: admin });
    }
  });
});
