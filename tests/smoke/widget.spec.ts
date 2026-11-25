import { test, expect, devices } from '@playwright/test';

// Checklist tab "Widget" (WG-xxx). No login needed: the widget is the page /widget, embedded as an iframe.
// Calls and callbacks need Cloudflare Turnstile and a microphone, so they stay manual; these tests cover
// what is visible before verification. Tests never solve or bypass the Turnstile check.

const WIDGET = '/widget';

test.describe('Widget', () => {
  test('WG-001 start screen: title, "Talk to AI Assistant" and "Request a callback"', async ({ page }) => {
    await page.goto(WIDGET);
    await expect(page.getByText(/AI ASSISTANT/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Talk to AI Assistant' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Request a callback/ })).toBeVisible();
    await expect(page.locator('video')).toHaveCount(1); // greeting video
  });

  test('WG-002 login page embeds the widget and does not say it is unavailable', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('iframe#website-widget, iframe[src*="/widget"]').first()).toBeAttached();
    await page.waitForTimeout(3000);
    await expect(page.getByText('Website widget is unavailable')).toHaveCount(0);
    const frame = page.frameLocator('iframe[src*="/widget"]').first();
    await expect(frame.getByRole('button', { name: 'Talk to AI Assistant' })).toBeVisible();
  });

  test('WG-003 minimize and reopen from the corner icon', async ({ page }) => {
    await page.goto(WIDGET);
    await page.getByRole('button', { name: 'Minimize chat' }).click();
    await expect(page.getByRole('button', { name: 'Talk to AI Assistant' })).toBeHidden();
    const reopen = page.getByRole('button', { name: /^Open .*Assistant/i });
    await expect(reopen).toBeVisible();
    await reopen.click();
    await expect(page.getByRole('button', { name: 'Talk to AI Assistant' })).toBeVisible();
  });

  test('WG-014 callback form: first name, last name, phone and Turnstile verification', async ({ page }) => {
    await page.goto(WIDGET);
    await page.getByRole('button', { name: /Request a callback/ }).click();
    await expect(page.getByText('Request a callback')).toBeVisible();
    for (const p of ['Jane', 'Doe']) await expect(page.getByPlaceholder(p)).toBeVisible();
    await expect(page.locator('input[type=tel]')).toBeVisible();
    await expect(page.locator('input[name="cf-turnstile-response"]')).toBeAttached();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Talk to AI Assistant' })).toBeVisible();
  });

  test('WG-016 callback phone: letters cannot be typed', async ({ page }) => {
    await page.goto(WIDGET);
    await page.getByRole('button', { name: /Request a callback/ }).click();
    const phone = page.locator('input[type=tel]');
    await phone.pressSequentially('abc');
    await expect(phone).not.toHaveValue(/[a-z]/i);
  });

  test('WG-017 "Call me back" stays disabled until verification passes', async ({ page }) => {
    await page.goto(WIDGET);
    await page.getByRole('button', { name: /Request a callback/ }).click();
    await page.getByPlaceholder('Jane').fill('Auto');
    await page.getByPlaceholder('Doe').fill('Test');
    await page.locator('input[type=tel]').fill('2015550199');
    await expect(page.getByRole('button', { name: /Call me back/ })).toBeDisabled();
  });

  test('WG-022 widget page source has no agent id', async ({ page }) => {
    const res = await page.goto(WIDGET);
    const html = (await res!.text()) + (await page.content());
    expect(html).not.toMatch(/agent[_-]?id["'\s:=]+["']?[a-z0-9_-]{8,}|agent_[a-z0-9]{16,}/i);
  });
});

test.describe('Widget on a phone', () => {
  // Phone size in Chromium (a device preset would switch the browser to WebKit, which a describe can't do)
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test('WG-004 widget fits the screen on mobile', async ({ page }) => {
    await page.goto(WIDGET);
    const talk = page.getByRole('button', { name: 'Talk to AI Assistant' });
    await expect(talk).toBeVisible();
    const box = await talk.boundingBox();
    const vw = page.viewportSize()!.width;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vw);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
