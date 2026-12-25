const { test, expect } = require('./fixtures');

/**
 * The two app actions the QA pass could not confirm, driven in a real browser
 * rather than with synthetic pointer events.
 *
 * Both reported symptoms were platform-specific rather than broken logic, and
 * only a browser shows them:
 *
 *  - Hand in appeared to do nothing. The confirmation was Alert.alert, which
 *    is a no-op on React Native Web, and the sheet blanked to " · + XP"
 *    because the task was cleared while the modal was still animating out.
 *    The backend round trip was never at fault -- StudentHandInTest covers
 *    that half.
 *  - Saving gradebook scores gave no confirmation, for the same Alert reason,
 *    and a score above the maximum was accepted. The rule itself is pinned by
 *    ScoreBoundsTest at the service; what this covers is that the teacher is
 *    shown the refusal rather than left guessing.
 */
test.describe('App actions that need a real browser', () => {
  test.use({ baseURL: 'http://localhost:8081' });

  async function login(page, username, password) {
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill(username);
    await page.getByPlaceholder('Password').fill(password);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');
  }

  test('a student handing work in sees it confirmed in the sheet', async ({ page }) => {
    await page.goto('http://localhost:8080/test/reset');
    await login(page, 'arjun@gmail.com', process.env.DEMO_ADMIN_PASSWORD);

    // Challenges is where a pupil's set work lives.
    await page.getByTestId('tab-rewards').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('rewards-challenges').click();
    await page.waitForLoadState('networkidle');

    const firstTask = page.locator('text=/Homework|Practice|Project|Reading/ >> visible=true').first();
    if (await firstTask.count() === 0) {
      test.skip(true, 'no task is set for this pupil in the seed; nothing to hand in');
    }
    await firstTask.click();
    await page.waitForLoadState('networkidle');

    // The sheet must name the task. This is the assertion the blanking bug
    // broke: the header rendered " · + XP" with nothing around it.
    const handIn = page.getByRole('button', { name: 'Hand in' });
    await expect(handIn).toBeVisible({ timeout: 30000 });

    // Every question has to be answered before it will send.
    const answers = page.getByPlaceholder('Your answer');
    const count = await answers.count();
    for (let i = 0; i < count; i++) {
      await answers.nth(i).fill('42');
    }
    await page.getByPlaceholder('Optional note').fill('Handed in by Playwright');

    await handIn.click();
    await page.waitForLoadState('networkidle');

    // In the sheet, not an Alert -- which is the whole point on web.
    await expect(page.locator('text=Handed in >> visible=true').first()).toBeVisible({ timeout: 30000 });
    await expect(page.locator('text=/Waiting for your teacher/ >> visible=true')).toBeVisible();

    // And the sheet still knows which task it was: no " · + XP".
    await expect(page.locator('text=" · + XP"')).toHaveCount(0);

    await page.getByRole('button', { name: 'Done' }).click();
    await page.waitForLoadState('networkidle');
  });

  /**
   * R3-P1-2. Handing in was fixed by keeping the task set after a submission;
   * pressing Close still cleared it, and Close is the path most pupils take --
   * they open a task to read it and back out. The sheet emptied itself on the
   * frame after the tap and slid away as a blank card with " · + XP" where the
   * title had been.
   *
   * <p>Two halves. The frame sampler is the detector for the symptom itself:
   * it reads the page on every animation frame across the slide-out, so a blank
   * frame cannot pass unseen. It asserts an absence, so it cannot time out and
   * cannot flake -- but an absence proves less, which is why the rest is the
   * deterministic half: every reset moved from closeSheet into open(), and this
   * pins that none of it was dropped on the way.
   */
  test('closing the hand-in sheet does not blank it on the way out', async ({ page }) => {
    await page.goto('http://localhost:8080/test/reset');
    await login(page, 'arjun@gmail.com', process.env.DEMO_ADMIN_PASSWORD);

    await page.getByTestId('tab-rewards').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('rewards-challenges').click();
    await page.waitForLoadState('networkidle');

    const firstTask = page.locator('text=/Homework|Practice|Project|Reading/ >> visible=true').first();
    if (await firstTask.count() === 0) {
      test.skip(true, 'no task is set for this pupil in the seed; nothing to open');
    }
    await firstTask.click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: 'Hand in' })).toBeVisible({ timeout: 30000 });

    // Something to leave behind, so the reset has something to prove.
    await page.getByPlaceholder('Optional note').fill('half-written note');

    // Sample every frame of the dismissal. The header renders
    // "{taskType} · +{xpReward} XP", so a healthy frame reads "+50 XP" and the
    // defect reads "+ XP" with the number and the title gone.
    await page.evaluate(() => {
      window.__closeFrames = [];
      const tick = () => {
        window.__closeFrames.push(document.body.innerText);
        if (window.__closeFrames.length < 150) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    await page.getByRole('button', { name: 'Close without handing in' }).click();
    // A fixed window rather than a wait for state: what is being measured is the
    // slide-out itself, and there is no condition that marks its end.
    await page.waitForTimeout(1500);

    const frames = await page.evaluate(() => window.__closeFrames);
    expect(frames.length, 'the frame sampler never ran, so it proved nothing').toBeGreaterThan(5);
    expect(
      frames.filter((f) => f.includes('+ XP')),
      'the sheet emptied its header while sliding away',
    ).toEqual([]);

    // The deterministic half: re-open and the sheet is clean and ready, which is
    // what closeSheet used to be responsible for.
    await page.locator('text=/Homework|Practice|Project|Reading/ >> visible=true').first().click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: 'Hand in' })).toBeVisible({ timeout: 30000 });
    await expect(page.getByPlaceholder('Optional note')).toHaveValue('');
    await expect(page.locator('text=Handed in >> visible=true')).toHaveCount(0);
  });

  test('a teacher cannot save a score above the maximum, and sees it said so', async ({ page }) => {
    await page.goto('http://localhost:8080/test/reset');
    await login(page, 'teacher@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);

    await page.goto('/gradebook');
    await page.waitForLoadState('networkidle');

    const title = `PW Unit Test ${Date.now()}`;
    await page.getByLabel('New assessment title').fill(title);

    // Out of 20, so 150 is unambiguously wrong -- and the choice itself is new:
    // the max was fixed at 100, so a 20-mark quiz had to be faked.
    await page.getByRole('button', { name: 'Out of 20 marks' }).click();
    await page.getByRole('button', { name: 'Create assessment' }).click();
    await page.waitForLoadState('networkidle');

    // A failed create is reported in the page now. If it failed, say so here
    // rather than carrying on against whatever assessment was already open --
    // which is how this test used to "pass" its first half against a pre-seeded
    // assessment out of 100.
    await expect(page.getByText(/could not create assessment/i)).toHaveCount(0);

    // The new assessment is the one open, before any score is typed: its own
    // heading, out of 20, and every score field says out of 20. The panel used
    // to be able to show an older assessment, because two detail requests
    // raced and the last to answer won.
    await expect(page.getByText(`${title.toUpperCase()} — MAX 20`, { exact: true }))
      .toBeVisible({ timeout: 30000 });

    // Guard on the Save button as well as a score field: the detail panel only
    // renders when the teacher has an assigned class with pupils in it, and
    // checking a proxy for it is how this timed out waiting to click Save.
    const saveBtn = page.getByRole('button', { name: 'Save all scores' });
    const scoreFields = page.locator('input[aria-label^="Score for "]');
    const ready = (await scoreFields.count()) > 0 && (await saveBtn.count()) > 0;
    test.skip(!ready, 'this teacher has no assigned class with pupils in the seed, so there is nothing to score');

    const labels = await scoreFields.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    for (const label of labels) {
      expect(label, 'every score field belongs to the new 20-mark assessment').toMatch(/, out of 20$/);
    }
    // A fresh assessment has no marks in it yet.
    for (const value of await scoreFields.evaluateAll((els) => els.map((e) => e.value))) {
      expect(value).toBe('');
    }

    const scoreField = scoreFields.first();
    const pupil = labels[0].replace(/^Score for /, '').replace(/, out of 20$/, '');

    await scoreField.fill('150');
    // The button sits below a ScrollView, so it is present but not in view.
    // Playwright's auto-scroll does not reach inside a React Native Web
    // ScrollView, which is why clicking it timed out on "visible, enabled and
    // stable" rather than on the element being missing.
    await saveBtn.scrollIntoViewIfNeeded();
    await saveBtn.click();
    await page.waitForLoadState('networkidle');

    // The server's own refusal, which names the pupil and the maximum. Not
    // /out of 20/ anywhere on the page: the "Out of 20 marks" control matches
    // that too, so the old assertion passed whether or not anything was
    // refused.
    await expect(page.getByRole('alert')
      .filter({ hasText: `${pupil} scored 150, but this assessment is out of 20.` }))
      .toBeVisible({ timeout: 30000 });

    // A mark inside the range saves, and says so in the page.
    await scoreField.fill('18');
    await saveBtn.scrollIntoViewIfNeeded();
    await saveBtn.click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('alert').filter({ hasText: /^1 score saved\.$/ }))
      .toBeVisible({ timeout: 30000 });
  });

  test('an empty Quests screen says so instead of inventing a quest', async ({ page }) => {
    await page.goto('http://localhost:8080/test/reset');
    await login(page, 'arjun@gmail.com', process.env.DEMO_ADMIN_PASSWORD);

    await page.goto('/quests');
    await page.waitForLoadState('networkidle');

    // Two of the three fabrications. "Extra Screen Time" and "Ice Cream Trip"
    // existed nowhere but the hardcoded empty state, so their absence is the
    // assertion.
    //
    // "Clean your room" is deliberately not checked: the dev harness seeds a
    // real ParentQuest with that description, so after /test/reset it appears
    // here legitimately. The same words had two origins -- a real row in dev,
    // an invented card in production -- which is worth keeping straight rather
    // than asserting away.
    await expect(page.locator('text=Extra Screen Time')).toHaveCount(0);
    await expect(page.locator('text=Ice Cream Trip')).toHaveCount(0);

    // And whatever is on screen came from the API: either real quests, or the
    // empty state that replaced the invented ones.
    // "From home" is what parents set: real quests carry "I did it!" or a
    // waiting note; otherwise the list says it is empty.
    await page.getByTestId('quests-home').click();
    await expect(
      page.locator('text=/I did it!|Waiting for your parent/').first().or(page.getByTestId('quests-empty')).first(),
      'the screen must show real quests or an honest empty state',
    ).toBeVisible({ timeout: 30000 });
  });
});
