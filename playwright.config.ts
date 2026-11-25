import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

export const BASE_URL = process.env.BASE_URL ?? 'https://app.example.com';
export const ADMIN_STATE = '.auth/admin.json';

export default defineConfig({
  testDir: './tests',
  // One worker: appointment tests share the test patient, and cleanup of one file must not cancel another file's data
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    timezoneId: 'America/Chicago', // clinic time zone on dev
  },
  projects: [
    // Login page tests: no credentials needed
    { name: 'no-auth', testMatch: /smoke\/.*\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    // WG-023: the widget in Firefox and Safari's engine (run `npx playwright install firefox webkit` once)
    { name: 'widget-firefox', testMatch: /smoke\/widget\.spec\.ts/, use: { ...devices['Desktop Firefox'] } },
    { name: 'widget-webkit', testMatch: /smoke\/widget\.spec\.ts/, use: { ...devices['Desktop Safari'] } },
    { name: 'widget-mobile-safari', testMatch: /smoke\/widget\.spec\.ts/, use: { ...devices['iPhone 13'] } },
    // Logs in once and saves the session
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    // Tests that run as a logged-in Admin
    {
      name: 'admin',
      testMatch: /auth\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: ADMIN_STATE },
    },
  ],
});
