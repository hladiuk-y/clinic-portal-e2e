import { expect, type Locator, type Page } from '@playwright/test';
import { hideWidget } from './AppointmentsPage';

// Reminders page (/reminders). Selectors verified on app.example.com (24.11.2026).

export const REMINDER_COLUMNS = ['Actions', 'Patient', 'Reminder', 'Source', 'Channel', 'Status', 'Scheduled At', 'Sent At', 'Reason'];
export const STATUS_TABS = ['Scheduled', 'Processing', 'Sent', 'Confirmed', 'Cancelled', 'Failed'] as const;

const dropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();

export class RemindersPage {
  readonly page: Page;
  readonly addButton: Locator;
  readonly search: Locator;
  readonly rows: Locator;
  readonly headerCells: Locator;
  readonly total: Locator;
  readonly form: Locator;
  readonly cancelDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: /Add Reminder/ });
    this.search = page.getByPlaceholder('Search by name, phone, or email');
    this.rows = page.locator('.ant-table-tbody tr.ant-table-row');
    this.headerCells = page.locator('.ant-table-thead').first().locator('th');
    this.total = page.getByText(/^\d+ reminders?$/);
    this.form = page.getByRole('dialog').filter({ hasText: 'Create Reminder' });
    this.cancelDialog = page.getByRole('dialog').filter({ hasText: 'Cancel this reminder' });
  }

  async goto() {
    await this.page.goto('/reminders');
    await expect(this.addButton).toBeVisible();
    await hideWidget(this.page);
  }

  /** Status counter button, e.g. "Scheduled 38" */
  counter(status: (typeof STATUS_TABS)[number]) {
    return this.page.getByRole('tab', { name: new RegExp(`^${status}\\s+\\d+$`) });
  }

  async counterValue(status: (typeof STATUS_TABS)[number]) {
    return Number((await this.counter(status).innerText()).match(/\d+/)![0]);
  }

  async totalValue() {
    return Number((await this.total.innerText()).match(/\d+/)![0]);
  }

  select(current: string | RegExp) {
    return this.page.locator('.ant-select')
      .filter({ has: this.page.locator('.ant-select-selection-item').filter({ hasText: current }) }).first();
  }

  async choose(current: string | RegExp, option: string) {
    await this.select(current).click();
    await dropdown(this.page).locator('.ant-select-item-option').filter({ hasText: new RegExp(`^${option.replace(/[()]/g, '\\$&')}$`) }).click();
    await this.page.waitForTimeout(1500);
  }

  async searchFor(text: string) {
    await this.search.fill(text);
    await this.page.waitForTimeout(1500);
  }

  async column(name: string) {
    const idx = REMINDER_COLUMNS.indexOf(name) + 1;
    return (await this.rows.locator(`td:nth-child(${idx})`).allInnerTexts()).map((t) => t.trim());
  }

  // ---- Create Reminder form ----
  formSelect(n: 0 | 1) {
    return this.form.locator('.ant-select').nth(n); // 0 Patient, 1 Appointment
  }

  async pickPatient(name: string) {
    await this.formSelect(0).click();
    await this.formSelect(0).locator('input').fill(name.split(' ')[0]);
    await dropdown(this.page).locator('.ant-select-item-option').filter({ hasText: name }).first().click();
    await this.page.waitForTimeout(1000);
  }

  channel(name: 'SMS' | 'Phone' | 'Email') {
    return this.form.locator('.ant-radio-wrapper').filter({ hasText: new RegExp(`^${name}$`) });
  }

  option(name: string) {
    return this.form.locator('.ant-radio-wrapper').filter({ hasText: new RegExp(`^${name}$`) });
  }

  get variables() {
    return this.form.getByText(/^\{\{\w+\}\}$/);
  }

  get errors() {
    return this.form.locator('.ant-form-item-explain-error:not(.ant-form-show-help-item-leave)');
  }

  get submit() {
    return this.form.getByRole('button', { name: 'Create Reminder' });
  }
}
