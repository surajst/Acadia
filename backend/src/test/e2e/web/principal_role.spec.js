const { test, expect } = require('@playwright/test');

async function login(page, username, password) {
  await page.goto('/login');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(url => url.pathname.includes('/web/') && !url.pathname.includes('/login'));
}

test.describe('Sprint 3: PRINCIPAL role and access boundaries', () => {

  test('Principal sees read-only oversight KPIs and is blocked from data-entry pages', async ({ page }) => {
    const suffix = Date.now();
    const principalEmail = `principal-${suffix}@greenwood.com`;

    // Invite a PRINCIPAL as an existing ADMIN
    await login(page, 'admin@greenwood.com', process.env.DEMO_ADMIN_PASSWORD);
    const inviteResult = await page.evaluate(async (email) => {
      const params = new URLSearchParams({
        fullName: 'New Principal', email, role: 'PRINCIPAL',
      });
      const res = await fetch('/web/admin/staff/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      return res.json();
    }, principalEmail);
    expect(inviteResult.status).toBe('created');
    // Invites land APPROVED: this console is only reachable by an ADMIN or
    // PRINCIPAL, the two roles the approval queue waits for, so a pending
    // invite waited on a decision the inviter had already made.
    expect(inviteResult.approvalStatus).toBe('APPROVED');

    // No approval step any more: inviting from this console is the approval, so
    // the queue has nothing to decide and /approve refuses a non-pending
    // account. What matters is that the registry reports the account usable.
    const registryStatus = await page.evaluate(async (email) => {
      const staff = await (await fetch('/web/admin/staff')).json();
      return staff.find(s => s.email === email);
    }, principalEmail);
    expect(registryStatus.approvalStatus).toBe('APPROVED');
    expect(registryStatus.active).toBe(true);

    // Log in as the new principal
    await page.context().clearCookies();
    await login(page, principalEmail, inviteResult.temporaryPassword);

    // Dashboard renders the read-only KPI cards. The Slate-mist reskin split the
    // labels into an eyebrow + a percent figure, so the card reads "Curriculum"
    // (not the old "Curriculum Completion") and "Fee collection" (sentence case since the shell).
    await page.goto('/web/admin/dashboard');
    await expect(page.locator('body')).not.toContainText('Forbidden');
    await expect(page.locator('body')).toContainText('Curriculum');
    await expect(page.locator('body')).toContainText('Fee collection');

    // Marks by class: one group per grade with marks, bars labelled with their percentage,
    // and a hover title naming the grade and term. Greenwood's seed has graded tests.
    const marks = page.getByTestId('marks-by-class');
    await expect(marks).toBeVisible();
    await expect(marks.locator('h2')).toHaveText('Marks by class');
    const chart = marks.getByTestId('marks-chart');
    await expect(chart).toBeVisible();
    await expect(chart).toHaveAttribute('aria-label', /^Average marks by class\. .+: Term 1 \d+%/);
    expect(await chart.locator('[data-marks-group]').count()).toBeGreaterThan(0);
    await expect(chart.locator('rect title').first()).toHaveText(/, Term 1: \d+%$/);

    // Every link in the principal's sidebar opens. It used to offer School
    // Management, Fees, Subjects, the Setup Wizard and more -- all ADMIN-only,
    // so a principal clicking round the sidebar met a 403 at almost every turn.
    await page.waitForLoadState('networkidle');
    const sidebarLinks = await page.locator('a.navlink').evaluateAll(
      (links) => [...new Set(links.map((a) => a.getAttribute('href')))]);
    expect(sidebarLinks.length, 'the sidebar should still offer something').toBeGreaterThan(0);
    for (const href of sidebarLinks) {
      const res = await page.request.get(href);
      expect(res.status(), `sidebar link ${href} must open for a principal`).not.toBe(403);
    }
    for (const adminOnly of ['/web/admin/management', '/web/admin/subjects',
      '/web/onboard/setup', '/web/admin/assignments', '/web/management/upload']) {
      expect(sidebarLinks, `${adminOnly} is ADMIN-only and must not be offered`).not.toContain(adminOnly);
    }

    // Blocked from ADMIN-only data-entry / setup pages
    for (const path of ['/web/admin/management', '/web/admin/fees/settings', '/web/admin/subjects', '/web/onboard/setup']) {
      const response = await page.goto(path);
      expect(response.status(), `expected 403 for ${path}`).toBe(403);
    }

    // Every link on the principal's dashboard opens. The "Fee ledger" quick
    // action was offered to the principal while the ledger itself was
    // ADMIN-only: a 403, then a "Return to dashboard" button that went to the
    // login page and looked like being signed out.
    await page.goto('/web/admin/dashboard');
    const dashboardLinks = await page.locator('.shell-body a[href^="/web/"]:not([href*="logout"])').evaluateAll(
      (links) => [...new Set(links.map((a) => a.getAttribute('href')))]);
    for (const href of dashboardLinks) {
      const res = await page.request.get(href);
      expect(res.status(), `dashboard link ${href} must open for a principal`).not.toBe(403);
    }

    // The ledger is read-only for the principal: no office-only actions.
    await page.goto('/web/admin/dashboard');
    // The dashboard's quick action, not the sidebar item of the same name.
    await page.locator('.qa-label', { hasText: 'Fee ledger' }).click();
    await expect(page).toHaveURL(/\/web\/admin\/fees$/);
    await expect(page.locator('[data-principal-ledger-note]')).toBeVisible();
    await expect(page.locator('[data-open-create-invoice]')).toHaveCount(0);
    await expect(page.locator('[data-open-custom-invoice]')).toHaveCount(0);
    await expect(page.locator('[data-record-payment]')).toHaveCount(0);
    await expect(page.locator('[data-fee-settings-link]')).toHaveCount(0);
    for (const report of ['/web/admin/fees/defaulters', '/web/admin/fees/collections']) {
      expect((await page.request.get(report)).status(), `${report} opens for a principal`).toBe(200);
    }

    // A page the principal may not open says so, and "Return to dashboard"
    // goes back to the dashboard with the session intact.
    const forbidden = await page.goto('/web/admin/fees/settings');
    expect(forbidden.status()).toBe(403);
    await expect(page.locator('[data-error-forbidden]')).toBeVisible();
    await page.locator('[data-error-home]').click();
    await expect(page).toHaveURL(/\/web\/admin\/dashboard/);

    // Read-only oversight APIs are still accessible
    const schoolProgress = await page.request.get('/api/principal/progress/school');
    expect(schoolProgress.status()).toBe(200);
    const feeSummary = await page.request.get('/api/principal/fee-summary');
    expect(feeSummary.status()).toBe(200);
  });

});
