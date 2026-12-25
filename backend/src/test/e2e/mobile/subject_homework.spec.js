const { test, expect } = require('./fixtures');

/**
 * Homework by subject. Each teacher sets work in their own subject; the student
 * sees what is due, switches to one card per subject the class studies, opens a subject for its teacher,
 * marks, on-time rate, points and work (with the teacher's feedback once it is
 * checked). The parent sees the same
 * for their child and can message the subject's teacher from the page.
 *
 * Covers GET /api/student/subjects, GET /api/parent/children/{id}/subjects and
 * the optional feedback on /api/teacher/milestone/approve.
 *
 * Uses the local demo school: Arjun, his parent Ramesh, and the pilot teacher
 * who teaches Arjun's class Mathematics.
 */
test.describe('Homework by subject', () => {
  test.use({ baseURL: 'http://localhost:8081' });
  const API = 'http://localhost:8080';
  const TASK = 'Fractions worksheet, questions 1-12';
  const COMMENT = 'Neat working on question 7 -- well done!';

  async function login(page, username) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(username);
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByPlaceholder('Password')).toHaveCount(0, { timeout: 30000 });
  }
  const settle = (page) => page.waitForLoadState('networkidle');
  const newPage = async (browser) => (await browser.newContext({
    baseURL: 'http://localhost:8081', viewport: { width: 412, height: 915 },
  })).newPage();

  test('student by subject, teacher feedback, parent sees it and messages the teacher', async ({ browser }) => {
    test.setTimeout(300000);
    const reset = await browser.newPage();
    await reset.goto(`${API}/test/reset`, { waitUntil: 'load' });
    await reset.close();

    // ── The student: due work first, then one card per subject ─────────────
    const kid = await newPage(browser);
    await login(kid, 'arjun@gmail.com');
    await kid.getByTestId('tab-school').click();
    await settle(kid);
    await kid.getByTestId('school-homework').click();
    await kid.waitForURL(/\/homework/, { timeout: 90000 });
    await settle(kid);
    await expect(kid.getByTestId(`homework-${TASK}`).last()).toBeVisible({ timeout: 30000 });
    await expect(kid.getByTestId('homework-Read chapter 4 of the class novel').last()).toBeVisible();
    await kid.getByTestId('homework-view-subject').last().click();
    const maths = kid.getByTestId('subject-Mathematics').last();
    await expect(maths).toBeVisible({ timeout: 30000 });
    await expect(maths.getByText('Teacher Pilot')).toBeVisible();
    for (const name of ['English', 'Science', 'Social Science']) {
      await expect(kid.getByTestId(`subject-${name}`).last()).toBeVisible();
    }

    // And back to everything by due date.
    await kid.getByTestId('homework-view-due').last().click();
    await expect(kid.getByTestId(`homework-${TASK}`).last()).toBeVisible();
    await kid.getByTestId('homework-view-subject').last().click();

    // The subject page: marks, work labelled by type, and the way in to answer.
    await maths.click();
    await kid.waitForURL(/\/subject\?code=MATHEMATICS/, { timeout: 90000 });
    await settle(kid);
    await expect(kid.getByTestId('stat-marks').last().getByText('71%')).toBeVisible({ timeout: 20000 });
    const work = kid.getByTestId(`work-${TASK}`).last();
    await expect(work.getByText('Homework', { exact: true })).toBeVisible();
    await kid.getByLabel(new RegExp(`^Open ${TASK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).last().click();
    await kid.waitForURL(/\/challenges/, { timeout: 90000 });
    await settle(kid);

    // Hand it in.
    await kid.getByRole('button', { name: `${TASK}, 20 XP. Open to hand in.` }).last().click();
    const handIn = kid.locator('role=button[name="Hand in"] >> visible=true').last();
    await expect(handIn).toBeVisible({ timeout: 30000 });
    const answers = kid.locator('[placeholder="Your answer"] >> visible=true');
    for (let i = 0; i < await answers.count(); i++) await answers.nth(i).fill('42');
    await handIn.click();
    await settle(kid);
    await expect(kid.locator('text=/Waiting for your teacher/ >> visible=true')).toBeVisible({ timeout: 30000 });

    // Handed in, it leaves Due and waits under Submitted.
    await kid.goto('/homework');
    await settle(kid);
    await expect(kid.getByTestId('homework-Read chapter 4 of the class novel').last()).toBeVisible({ timeout: 30000 });
    await expect(kid.getByTestId(`homework-${TASK}`)).toHaveCount(0);
    await kid.getByTestId('homework-submitted').last().click();
    await expect(kid.getByTestId(`homework-${TASK}`).last()).toBeVisible();

    // ── The teacher approves it with a comment ──────────────────────────────
    const teacher = await newPage(browser);
    await login(teacher, 'teacher@greenwood.com');
    await teacher.goto('/verification');
    await settle(teacher);
    const comment = teacher.getByLabel(`Comment for the student on Arjun Sharma · ${TASK}`);
    await expect(comment).toBeVisible({ timeout: 30000 });
    await comment.fill(COMMENT);
    const card = teacher.locator('div').filter({ has: comment }).filter({ hasText: 'Award XP' }).last();
    const approved = teacher.waitForRequest((r) => r.method() === 'POST' && /\/milestone\/approve\?.*feedback=/.test(r.url()));
    await card.getByText('Award XP').click();
    await approved;
    await settle(teacher);

    // ── The parent: the same subject, the feedback, and a message ───────────
    const parent = await newPage(browser);
    await login(parent, 'ramesh@gmail.com');
    await parent.getByTestId('tile-child-homework').click();
    await parent.waitForURL(/\/homework\?id=/, { timeout: 90000 });
    await settle(parent);
    // Checked work is under Graded.
    await parent.getByTestId('homework-graded').last().click();
    await expect(parent.getByTestId(`homework-${TASK}`).last()).toBeVisible({ timeout: 20000 });
    await parent.getByTestId('homework-view-subject').last().click();
    await parent.getByTestId('subject-Mathematics').last().click();
    await parent.waitForURL(/\/subject\?code=MATHEMATICS&id=/, { timeout: 90000 });
    await settle(parent);
    await expect(parent.getByTestId(`feedback-${TASK}`).last().getByText(COMMENT)).toBeVisible({ timeout: 20000 });
    await expect(parent.getByTestId('stat-points').last().getByText('20')).toBeVisible();
    await expect(parent.getByLabel(new RegExp(`^Open ${TASK.slice(0, 10)}`))).toHaveCount(0);

    await parent.getByLabel('Message Teacher Pilot about Mathematics').last().click();
    await parent.waitForURL(/\/messages\?/, { timeout: 90000 });
    await settle(parent);
    // A new message to the teacher, or -- when they've talked before (the web
    // suite runs first in CI and starts one) -- the existing chat's reply box.
    const box = parent.locator('[placeholder="Type a message…"], [placeholder="Type a reply…"]').last();
    await expect(box).toHaveValue('About Mathematics: ', { timeout: 20000 });
  });
});
