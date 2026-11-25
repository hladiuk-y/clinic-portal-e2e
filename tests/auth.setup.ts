import { test as setup, expect } from '@playwright/test';
import fs from 'fs';
import { LoginPage } from '../src/pages/LoginPage';
import { creds } from '../src/fixtures/env';
import { ADMIN_STATE } from '../playwright.config';

setup('log in as Admin', async ({ page }) => {
  const admin = creds('ADMIN');
  fs.mkdirSync('.auth', { recursive: true });
  if (!admin) {
    // No credentials yet: save an empty session so logged-in tests skip cleanly
    fs.writeFileSync(ADMIN_STATE, JSON.stringify({ cookies: [], origins: [] }));
    setup.skip(true, 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');
  }
  const login = new LoginPage(page);
  await login.goto();
  await login.login(admin!.email, admin!.password);
  await expect(page).not.toHaveURL(/\/login/);
  await page.context().storageState({ path: ADMIN_STATE });
});
