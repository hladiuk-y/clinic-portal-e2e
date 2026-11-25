import { test, expect } from '@playwright/test';
import { LoginPage } from '../../src/pages/LoginPage';
import { AppShell, MENU } from '../../src/pages/AppShell';
import { creds } from '../../src/fixtures/env';

// Checklist tab "Login & Navigation", tests that need a logged-in Admin.
// Runs with the session saved by auth.setup.ts.

const admin = creds('ADMIN');
test.skip(!admin, 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

test.describe('Navigation', () => {
  test('LG-015 every menu item opens its page and is highlighted', async ({ page }) => {
    const shell = new AppShell(page);
    await page.goto('/appointments');
    for (const item of MENU) {
      await shell.menuItem(item.name).click();
      await expect(page).toHaveURL(new RegExp(item.path));
      await expect(shell.selectedItem).toContainText(item.name);
    }
  });

  test('LG-016 narrow window collapses menu into "…" and items stay reachable', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 900 });
    const shell = new AppShell(page);
    await page.goto('/appointments');
    await expect(shell.overflowMenu).toBeVisible();
    await shell.overflowMenu.hover();
    const hidden = shell.overflowPopup.getByRole('menuitem');
    await expect(hidden.first()).toBeVisible();
    await hidden.getByText('Clinic', { exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
  });

  // Known issue on dev: Patients, Reminders, User Management have no page name in the title
  for (const item of MENU) {
    test(`LG-017 browser tab title contains "${item.name}"`, async ({ page }) => {
      await page.goto(item.path);
      await expect(page).toHaveTitle(item.title);
    });
  }

  // Known issue on dev: GET /analytics returns 500 (banner "not configured" is still shown)
  test('LG-021 Analytics opens with data or "not configured" banner', async ({ page }) => {
    await page.goto('/analytics');
    await expect(page.getByText('Voice calls, text messages, and plan charges')).toBeVisible();
    const banner = page.getByText('Analytics is not configured for this clinic yet.');
    const chart = page.locator('canvas, svg.recharts-surface, .ant-statistic').first();
    await expect(banner.or(chart)).toBeVisible();
  });

  test('LG-021 Analytics API responds without server error', async ({ page }) => {
    const resp = page.waitForResponse((r) => r.url().includes('/analytics?'));
    await page.goto('/analytics');
    expect((await resp).status()).toBeLessThan(500);
  });

  test('LG-022 no console errors and no failed API calls on main pages', async ({ page }) => {
    test.setTimeout(120_000); // six pages, each given time for its API calls
    const problems: string[] = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(`console @ ${page.url()}: ${m.text()}`));
    page.on('response', (r) => {
      if (r.url().includes('api.example.com') && r.status() >= 400)
        problems.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    });
    for (const item of MENU) {
      // The widget keeps a connection open, so 'networkidle' never comes: wait for the DOM and give the API calls time
      await page.goto(item.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(4000);
    }
    expect(problems).toEqual([]);
  });
});

test.describe('Profile', () => {
  test('LG-018 profile shows the logged-in user', async ({ page }) => {
    const shell = new AppShell(page);
    await page.goto('/appointments');
    await shell.openProfile();
    const modal = shell.profileModal;
    await expect(modal).toContainText('Current session user');
    await expect(modal.getByText(admin!.email, { exact: true })).toBeVisible();
    await expect(modal.getByText('Admin', { exact: true }).first()).toBeVisible();
    for (const label of ['Name', 'Email', 'Phone', 'Role']) await expect(modal.getByText(label, { exact: true })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Edit' })).toBeVisible();
    await modal.getByRole('button', { name: 'Close' }).last().click();
    await expect(modal).toBeHidden();
  });
});

test.describe('Session', () => {
  test('LG-014 session is shared with a second tab', async ({ page, context }) => {
    await page.goto('/appointments');
    const second = await context.newPage();
    await second.goto('/patients');
    await expect(second).toHaveURL(/\/patients/);
    await second.close();
  });

  test('LG-014 cleared session sends user back to login', async ({ page, context }) => {
    await page.goto('/appointments');
    await context.clearCookies();
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    // The app redirects to /login while the page is still loading, which aborts page.goto (ERR_ABORTED).
    // That abort is the expected redirect, so ignore it and check where we ended up.
    await page.goto('/patients', { waitUntil: 'commit' }).catch(() => {});
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });
});

// These start from a clean browser, not from the saved session
test.describe('Login flow', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('LG-001 valid credentials log in and land in the app', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(admin!.email, admin!.password);
    await expect(page).toHaveURL(/\/appointments/);
    await expect(new AppShell(page).profileButton).toBeVisible();
  });

  test('LG-013 after login user returns to the page they asked for', async ({ page }) => {
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fpatients/);
    await new LoginPage(page).login(admin!.email, admin!.password);
    await expect(page).toHaveURL(/\/patients/);
  });

  test('LG-003 wrong password shows "Invalid credentials"', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(admin!.email, 'Wrong-Password-123!');
    await expect(page.locator('.ant-message-notice')).toHaveText('Invalid credentials');
    await expect(page).toHaveURL(/\/login/);
  });

  test('LG-012 sign out ends the session and Back does not reopen the app', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(admin!.email, admin!.password);
    await expect(page).not.toHaveURL(/\/login/);
    await new AppShell(page).logout();
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/appointments');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('Roles', () => {
  // LG-020 needs Doctor / Staff accounts. Fill DOCTOR_* / STAFF_* in .env to enable.
  for (const role of ['DOCTOR', 'STAFF'] as const) {
    test(`LG-020 ${role.toLowerCase()} can log in and sees the app`, async ({ browser }) => {
      const c = creds(role);
      test.skip(!c, `${role}_EMAIL / ${role}_PASSWORD are not set`);
      const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const page = await ctx.newPage();
      await new LoginPage(page).goto();
      await new LoginPage(page).login(c!.email, c!.password);
      await expect(page).not.toHaveURL(/\/login/);
      // Which menu items each role must see is not specified yet: list them for review
      const items = await new AppShell(page).topMenu.locator('.ant-menu-item a').allInnerTexts();
      test.info().annotations.push({ type: 'visible menu', description: items.join(', ') });
      await ctx.close();
    });
  }
});
