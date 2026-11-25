import { expect, type Locator, type Page } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly forgotPassword: Locator;
  readonly errors: Locator;
  readonly termsLink: Locator;
  readonly privacyLink: Locator;
  readonly backLink: Locator;
  readonly resetDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Sign in to your account' });
    this.email = page.locator('#login_email');
    this.password = page.locator('#login_password');
    this.submit = page.getByRole('button', { name: 'Log in' });
    this.forgotPassword = page.getByRole('button', { name: 'Forgot password?' });
    this.errors = page.locator('.ant-form-item-explain-error');
    this.termsLink = page.getByRole('link', { name: 'Terms of Use' });
    this.privacyLink = page.getByRole('link', { name: 'Privacy Policy' });
    this.backLink = page.getByRole('link', { name: 'Back to Example Clinic' });
    this.resetDialog = page.getByRole('dialog').filter({ hasText: 'Reset password' });
  }

  async goto() {
    await this.page.goto('/login');
    await expect(this.heading).toBeVisible();
  }

  async login(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}
