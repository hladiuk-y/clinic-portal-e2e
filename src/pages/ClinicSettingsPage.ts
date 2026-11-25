import { expect, type Locator, type Page } from '@playwright/test';
import { hideWidget } from './AppointmentsPage';

// Clinic settings (/settings). Selectors verified on app.example.com (24.11.2026).
// Tabs are Ant Design tabs; only the active pane is visible.

export const SETTINGS_TABS = ['General', 'Payments', 'Events', 'Templates', 'Flow Configuration', 'Integrations',
  'Branding', 'Website Widget', 'Conversation', 'Audit log'] as const;

export class ClinicSettingsPage {
  readonly page: Page;
  readonly pane: Locator;

  constructor(page: Page) {
    this.page = page;
    this.pane = page.locator('.ant-tabs-tabpane-active').first();
  }

  async goto(tab: (typeof SETTINGS_TABS)[number] = 'General') {
    await this.page.goto('/settings');
    await hideWidget(this.page);
    await this.open(tab);
  }

  async open(tab: (typeof SETTINGS_TABS)[number]) {
    await this.page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(this.page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true');
    await this.page.waitForTimeout(1500);
  }

  get rows() {
    return this.pane.locator('.ant-table-tbody tr.ant-table-row');
  }

  /** Inner tab of the Conversation section (Bot name, First message, …) and its textarea */
  async conversation(section: string) {
    await this.pane.getByRole('tab', { name: section, exact: true }).click();
    const inner = this.pane.locator('.ant-tabs-tabpane-active').last();
    return { inner, text: inner.locator('textarea') };
  }
}
