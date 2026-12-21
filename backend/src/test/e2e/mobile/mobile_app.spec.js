const { test, expect } = require('./fixtures');

test.describe('Native Web App E2E Tests', () => {
  // Use the Expo Web URL instead of the backend URL
  test.use({ baseURL: 'http://localhost:8081' });

  test('Student logs in and reaches every screen through the tabs', async ({ page }) => {
    // Reset database to a clean state
    await page.goto('http://localhost:8080/test/reset');

    // 1. Log in.
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('arjun@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');

    // 2. Home: the compact header, with the level and the points to spend.
    await expect(page.locator('text="Hello, Arjun" >> visible=true')).toBeVisible();
    await expect(page.locator('text=/XP to Level/ >> visible=true').first()).toBeVisible();
    await expect(page.getByTestId('tab-home')).toHaveAttribute('aria-selected', 'true');

    // 3. Learn -> Syllabus. A school student has four tabs along the bottom
    //    (Home, Learn, School, Rewards) in place of the home wheel.
    await page.getByTestId('tab-learn').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('learn-syllabus').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Curriculum Overview" >> visible=true')).toBeVisible();
    // The Syllabus belongs to Learn, so Learn stays lit while it is open.
    await expect(page.getByTestId('tab-learn')).toHaveAttribute('aria-selected', 'true');
    // The card renders the topic name over "<Subject> • <n> XP".
    await expect(page.getByText(/• \d+ XP/).first()).toBeVisible();
    await page.locator('text="Science" >> visible=true').first().click();
    await page.waitForLoadState('networkidle');
    await expect(
      page.locator('text="The Wonderful World of Science" >> visible=true')
        .or(page.locator('text="Food and Health" >> visible=true'))
        .first()
    ).toBeVisible();

    // 4. School -> Attendance.
    await page.getByTestId('tab-school').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('school-attendance').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Attendance Summary" >> visible=true')).toBeVisible();
    await expect(page.locator('text="Attendance History" >> visible=true')).toBeVisible();
    await expect(page.getByTestId('tab-school')).toHaveAttribute('aria-selected', 'true');

    // 5. Rewards -> Quests from home: real quests to tick, or an honest empty state.
    await page.getByTestId('tab-rewards').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('rewards-quests').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Your Quests" >> visible=true')).toBeVisible();
    await expect(
      page.locator('text=/Nothing to do right now/ >> visible=true')
        .or(page.getByRole('button', { name: /^I did it: / }).first())
    ).toBeVisible();

    // 6. Rewards -> Challenges. Back to the tab is the browser's Back.
    await page.goBack();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('rewards-challenges').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Active Challenges" >> visible=true')).toBeVisible();
    await expect(
      page.getByText('No challenges assigned yet.')
        .or(page.getByText(/\+\d+ XP/).first())
    ).toBeVisible();

    // 7. Profile: the avatar at the top of Home, the only way to Log Out.
    await page.getByTestId('tab-home').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('top-profile').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Account Details" >> visible=true')).toBeVisible();
    await expect(page.locator('text="Student Account" >> visible=true')).toBeVisible();
  });

  test('Parent logs in and views Attendance Calendar tab', async ({ page }) => {
    // Reset database to a clean state
    await page.goto('http://localhost:8080/test/reset');

    // 1. Login as parent
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('ramesh@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');

    // 2. Check Parent Dashboard loaded
    await expect(page.locator('text="Hello, Ramesh" >> visible=true')
      .or(page.locator('text="Parent Portal" >> visible=true'))
      .first()
    ).toBeVisible();

    // 3. Navigate to Attendance tab
    await page.locator('text="Attendance" >> visible=true').click();
    await page.waitForLoadState('networkidle');

    // 4. Assert core Parent-only attendance UI elements
    await expect(page.locator('text="Attendance Calendar" >> visible=true')).toBeVisible();
    await expect(page.locator('text="Monitoring" >> visible=true')).toBeVisible();
    await expect(
      page.locator('text="Present" >> visible=true').or(page.locator('text="Absent" >> visible=true')).first()
    ).toBeVisible();
  });

  test('STUDENT CURRICULUM PROFILE TEST', async ({ page }) => {
    // Reset database to a clean state
    await page.goto('http://localhost:8080/test/reset');

    // 1. Go to Login Screen
    await page.goto('/');
    
    // 2. Perform Login as Student
    await page.getByPlaceholder('Email / Username').fill('arjun@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    
    // 3. Wait for Navigation to Dashboard
    await page.waitForLoadState('networkidle');
    
    // 4. Navigate to Syllabus: Learn tab, then its Syllabus row.
    await page.getByTestId('tab-learn').click();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('learn-syllabus').click();
    await page.waitForLoadState('networkidle');
    
    // The chips are built from whatever subjects the curriculum actually holds,
    // which is the point of the data-driven catalog -- so this asserts the
    // seeded Grade 6 subjects rather than a hardcoded list. It used to expect a
    // "Math" chip that the seeded CBSE curriculum has never contained.
    await expect(page.locator('text="All" >> visible=true').first()).toBeVisible();
    await expect(page.locator('text="Science" >> visible=true').first()).toBeVisible();
    await expect(page.locator('text="Social Science" >> visible=true').first()).toBeVisible();
    await expect(page.locator('text="English" >> visible=true').first()).toBeVisible();

    // Simulate clicking the 'Science' chip (.first(): the section header below
    // carries the same text)
    await page.locator('text="Science" >> visible=true').first().click();
    await page.waitForLoadState('networkidle');
    
    // Assert that the interface dynamically updates to display the backend-seeded Grade 6 CBSE curriculum card: "The Wonderful World of Science"
    await expect(page.locator('text="The Wonderful World of Science" >> visible=true').first()).toBeVisible();
  });

  test('PARENT ATTENDANCE LOG TEST', async ({ page }) => {
    // Reset database to a clean state with both PRESENT and ABSENT records seeded
    await page.goto('http://localhost:8080/test/reset');

    // 1. Go to Login Screen
    await page.goto('/');
    
    // 2. Perform Login as Parent
    await page.getByPlaceholder('Email / Username').fill('ramesh@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    
    // 3. Wait for Navigation to Dashboard
    await page.waitForLoadState('networkidle');
    
    // 4. Navigate directly to the newly registered Attendance tab
    await page.locator('text="Attendance" >> visible=true').click();
    await page.waitForLoadState('networkidle');
    
    // Verify the top-level student profile badge accurately reflects the linked child's initials and active class section
    await expect(page.locator('text="Arjun Sharma" >> visible=true')).toBeVisible();
    await expect(page.locator('text="A" >> visible=true').first()).toBeVisible();
    await expect(page.locator('text="Grade 6 – A" >> visible=true')).toBeVisible();
    
    // Target the summary statistic row and assert that the 'Present', 'Absent', and 'Attendance %' numeric data wrappers parse layout states cleanly without breaking
    const presentWrapper = page.locator('text="Present" >> visible=true').first();
    const absentWrapper = page.locator('text="Absent" >> visible=true').first();
    const pctWrapper = page.locator('text=/%/ >> visible=true').first();
    
    await expect(presentWrapper).toBeVisible();
    await expect(absentWrapper).toBeVisible();
    await expect(pctWrapper).toBeVisible();
    
    // Verify numeric data wrappers are parsing clean layout states (numeric stats)
    await expect(presentWrapper.locator('xpath=..')).toContainText(/\d+/);
    await expect(absentWrapper.locator('xpath=..')).toContainText(/\d+/);
    await expect(pctWrapper).toContainText(/\d+%/);
    await expect(pctWrapper.locator('xpath=..')).toContainText('Attendance');
    
    // The calendar colour-codes cells from the backend's PRESENT/ABSENT states.
    //
    // This used to pin exact hexes -- #22c55e on #14532d for present, #ef4444 on
    // #7f1d1d for absent. Those were the dark-background values a token codemod
    // later mapped onto *ink* (text) tokens, which took the cells to 1.45:1. So
    // the assertion was pinning a palette that was failing WCAG, and it broke the
    // moment that was fixed.
    //
    // Colour correctness now belongs to mobile-app/scripts/check-contrast.mjs,
    // which measures every colour pair in every style object against the WCAG
    // floor -- far stronger than one hardcoded hex here, and it cannot pass a
    // screen that rendered nothing. What this test is actually for is that the
    // grid renders a cell per status, so that is all it asserts.
    await expect(page.locator('text="✓" >> visible=true').first()).toBeVisible();
    await expect(page.locator('text="✗" >> visible=true').first()).toBeVisible();
  });

  test('ROLE-BASED ACCESS CONTROL GUARD TEST', async ({ page }) => {
    // Reset database to a clean state
    await page.goto('http://localhost:8080/test/reset');

    // 1. Go to Login Screen
    await page.goto('/');
    
    // 2. Perform Login as Student
    await page.getByPlaceholder('Email / Username').fill('arjun@gmail.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    
    // 3. Wait for Navigation to Dashboard
    await page.waitForLoadState('networkidle');
    
    // 4. Simulate a Student account explicitly trying to deep-link into the '/attendance' route
    await page.goto('/attendance');
    await page.waitForLoadState('networkidle');

    // Same intent as before -- a pupil must not reach their parent's attendance
    // record -- but the answer changed with R3-P1-5. This screen used to render a
    // "Parent View Only" lock card, and the route guard now turns the pupil round
    // at the door instead, so the lock card never gets the chance to draw.
    //
    // Sent home, which is the stronger outcome: a locked screen is still a screen
    // that is not theirs, with the app's furniture around it.
    expect(await page.evaluate(() => window.location.pathname)).toBe('/');
    // And none of the parent's record came with them.
    await expect(page.locator('text="Parent View Only" >> visible=true')).toHaveCount(0);
    await expect(page.locator('text="Attendance Calendar" >> visible=true')).toHaveCount(0);
  });

  test('Unread notifications appear under the wheel and open what they are about', async ({ page }) => {
    // /test/reset seeds three unread notifications for this teacher --
    // ATTENDANCE, TASK and ANNOUNCEMENT.
    await page.goto('http://localhost:8080/test/reset');

    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('teacher@greenwood.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');

    // 1. The strip renders what is waiting, under the wheel.
    await expect(page.locator('text="WAITING FOR YOU" >> visible=true')).toBeVisible();
    await expect(page.locator('text="Attendance Reminder" >> visible=true')).toBeVisible();

    // 2. Tapping one opens the screen it is about. A teacher's attendance
    //    notification means "you still have a register open", which is
    //    answered from their class list.
    await page.locator('text="Attendance Reminder" >> visible=true').click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="My Classes" >> visible=true').first()).toBeVisible();

    // 3. And it is marked read: coming back, that row is gone while the
    //    two that were not tapped remain.
    await page.goBack();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text="Attendance Reminder" >> visible=true')).toHaveCount(0);
    await expect(page.locator('text="New Task Submitted" >> visible=true')).toBeVisible();
  });

  test('TEACHER PORTAL TAB SMOKE TEST', async ({ page }) => {
    // Reset database to a clean state
    await page.goto('http://localhost:8080/test/reset');

    // 1. Login as Teacher
    await page.goto('/');
    await page.getByPlaceholder('Email / Username').fill('teacher@greenwood.com');
    await page.getByPlaceholder('Password').fill(process.env.DEMO_ADMIN_PASSWORD);
    await page.getByText('Log In').click();
    await page.waitForLoadState('networkidle');

    // 2. Navigate to the Teacher Portal tab (My Classes)
    await page.locator('text="My Classes" >> visible=true').last().click();
    await page.waitForLoadState('networkidle');

    // 3. Assert header and roster card render correctly
    await expect(page.locator('text="My Classes" >> visible=true').first()).toBeVisible();

    // 4. Assert the Grade 6 roster card is present
    await expect(
      page.locator('text="Grade 6 – A" >> visible=true').first()
    ).toBeVisible();

    // 5. Assert the active status badge is visible
    await expect(page.locator('text="Active" >> visible=true').first()).toBeVisible();
  });
});
