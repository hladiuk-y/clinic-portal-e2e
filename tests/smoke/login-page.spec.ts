import { test, expect } from '@playwright/test';
import { LoginPage } from '../../src/pages/LoginPage';

// Login page checks that do not need credentials.
// IDs match the "Login & Navigation" tab in the checklist (LG-xxx).

test.describe('Login page', () => {
  test('page loads with all elements', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expect(login.email).toBeVisible();
    await expect(login.email).toHaveAttribute('placeholder', 'name@example.com');
    await expect(login.password).toHaveAttribute('type', 'password');
    await expect(login.submit).toBeEnabled();
    await expect(login.forgotPassword).toBeVisible();
  });

  test('LG-005 empty email and password show required errors', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.submit.click();
    await expect(login.errors).toHaveText(['Please enter your email', 'Please enter your password']);
    await expect(page).toHaveURL(/\/login/);
  });

  for (const value of ['not-an-email', 'test@', 'test.com', 'a b@test.com']) {
    test(`LG-006 invalid email format "${value}" shows error`, async ({ page }) => {
      const login = new LoginPage(page);
      await login.goto();
      await login.email.fill(value);
      await login.submit.click();
      await expect(login.errors.first()).toHaveText('Invalid email');
    });
  }

  test('LG-004 unknown email shows generic "Invalid credentials"', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(`nobody+${Date.now()}@example.com`, 'Wrong-Password-123!');
    await expect(page.locator('.ant-message-notice')).toHaveText('Invalid credentials');
    await expect(page).toHaveURL(/\/login/);
  });

  test('LG-007 password visibility toggle', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.password.fill('Secret123');
    await expect(login.password).toHaveAttribute('type', 'password');
    // Ant Design eye icon sits inside the password input wrapper
    await page.locator('.ant-input-password-icon').click();
    await expect(login.password).toHaveAttribute('type', 'text');
    await page.locator('.ant-input-password-icon').click();
    await expect(login.password).toHaveAttribute('type', 'password');
  });

  test('LG-008 forgot password opens reset dialog and Cancel closes it', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.forgotPassword.click();
    await expect(login.resetDialog).toBeVisible();
    await expect(login.resetDialog).toContainText("If it exists, we'll send a password reset link.");
    await expect(login.resetDialog.getByRole('button', { name: 'Send reset link' })).toBeVisible();
    await login.resetDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(login.resetDialog).toBeHidden();
  });

  test('LG-008 reset dialog validates email before sending', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.forgotPassword.click();
    const send = login.resetDialog.getByRole('button', { name: 'Send reset link' });
    await send.click();
    await expect(login.resetDialog.locator('.ant-form-item-explain-error')).toBeVisible();
    await login.resetDialog.locator('#email').fill('not-an-email');
    await send.click();
    await expect(login.resetDialog.locator('.ant-form-item-explain-error')).toBeVisible();
    await expect(login.resetDialog).toBeVisible();
  });

  test('LG-010 Terms of Use and Privacy Policy open in a new tab', async ({ page, context }) => {
    const login = new LoginPage(page);
    await login.goto();
    const links = [
      { link: login.termsLink, url: /\/terms/, heading: 'Terms of Use' },
      { link: login.privacyLink, url: /\/privacy/, heading: /Privacy/ },
    ];
    for (const { link, url, heading } of links) {
      const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
      await expect(tab).toHaveURL(url);
      await expect(tab.getByRole('heading', { name: heading }).first()).toBeVisible();
      await tab.close();
    }
    await expect(page).toHaveURL(/\/login/);
  });

  test('sign-in link under the form points to Example Clinic', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expect(login.backLink).toHaveAttribute('href', 'https://www.example.com/');
  });

  test('LG-011 branding loads and widget is available', async ({ page }) => {
    const failed: string[] = [];
    page.on('requestfailed', (r) => failed.push(r.url()));
    const login = new LoginPage(page);
    await login.goto();
    await expect(page.locator('iframe[src$="/widget"]')).toBeAttached();
    await expect(page.getByText('Website widget is unavailable')).toHaveCount(0);
    expect(failed.filter((u) => u.includes('clinic-settings/branding'))).toEqual([]);
  });

  test('LG-022 no console errors on login page', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const login = new LoginPage(page);
    await login.goto();
    await page.waitForLoadState('load');
    await page.waitForTimeout(3000);
    expect(errors).toEqual([]);
  });
});

test.describe('Access without session', () => {
  for (const path of ['/appointments', '/patients', '/reminders', '/user-management', '/settings', '/analytics']) {
    test(`LG-013 ${path} redirects to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?redirect=${encodeURIComponent(path)}`));
    });
  }

  // Known issue: on HTTP the API calls fail with CORS. Expected: redirect to HTTPS.
  test('LG-002 HTTP redirects to HTTPS', async ({ page }) => {
    await page.goto('http://app.example.com/login');
    expect(page.url()).toMatch(/^https:\/\//);
  });
});
