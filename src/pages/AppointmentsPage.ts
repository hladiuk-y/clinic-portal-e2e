import { expect, type Locator, type Page } from '@playwright/test';

// Appointments page (/appointments). Selectors verified on app.example.com (23.11.2026).

export const VIEWS = ['Day', 'Week', 'Month', 'List'] as const;
export const LIST_COLUMNS = [
  'Actions', 'Patient', 'Primary provider', 'Date & Time', 'Duration', 'Status',
  'Additional participants', 'Repeat', 'Notes', 'Creation Date',
];

// The floating AI widget (bottom right) covers form buttons such as "Add participant" at 1280x720.
// Hide it for tests that are not about the widget.
export async function hideWidget(page: Page) {
  await page.addStyleTag({ content: '#website-widget { display: none !important; }' });
}

export class AppointmentsPage {
  readonly page: Page;
  readonly addButton: Locator;
  readonly search: Locator;
  readonly clearAll: Locator;
  readonly rows: Locator;
  readonly headerCells: Locator;
  readonly form: AppointmentForm;
  readonly details: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: 'Add Appointment' });
    this.search = page.getByPlaceholder('Search appointments...');
    this.clearAll = page.getByRole('button', { name: 'Clear All' });
    this.rows = page.locator('.ant-table-tbody tr.ant-table-row');
    // The table has a fixed header copy; take the first header row only
    this.headerCells = page.locator('.ant-table-thead').first().locator('th');
    this.form = new AppointmentForm(page);
    this.details = page.getByRole('dialog').filter({ hasText: 'Appointment Details' });
  }

  async goto(view: (typeof VIEWS)[number] = 'List') {
    await this.page.goto(`/appointments?view=${view}`);
    await expect(this.addButton).toBeVisible();
    await hideWidget(this.page);
  }

  view(name: string) {
    return this.page.locator('.ant-segmented-item').filter({ hasText: new RegExp(`^${name}$`) });
  }

  row(text: string) {
    return this.rows.filter({ hasText: text });
  }

  async searchFor(text: string) {
    await this.search.fill(text);
    await this.page.waitForTimeout(800); // search is debounced
  }

  /** Child rows of expanded series (one row per visit, "1/2", "2/2"…) */
  get visitRows() {
    return this.page.locator('.ant-table-expanded-row tr.ant-table-row');
  }

  async expandAll() {
    const buttons = this.page.getByRole('button', { name: 'Expand row' });
    for (let i = 0; i < 30 && (await buttons.count()); i++) {
      await buttons.first().click();
      await this.page.waitForTimeout(400);
    }
  }

  async setPageSize(size: 10 | 20 | 50 | 100) {
    await this.page.locator('.ant-pagination-options .ant-select').click();
    await this.page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: `${size} / page` }).click();
    await this.page.waitForTimeout(1000);
  }

  cancelDialog() {
    return this.page.getByRole('dialog').filter({ hasText: 'Are you sure you want to cancel the appointment' });
  }

  async confirmCancel(reason = 'Autotest cleanup') {
    const d = this.cancelDialog();
    await expect(d).toBeVisible();
    await d.locator('#reason').fill(reason);
    await d.getByRole('button', { name: 'Cancel Appointment', exact: true }).click();
    await expect(d).toBeHidden({ timeout: 15000 });
  }

  /**
   * Cancels every Scheduled / Confirmed visit found by `search` whose row contains `match`.
   * Series are shown as one parent row; their visits appear only after expanding it.
   */
  async cancelOpen(search: string, match: string) {
    await this.goto('List');
    await this.searchFor(search);
    if (await this.page.locator('.ant-pagination-options').count()) await this.setPageSize(100);
    for (let i = 0; i < 40; i++) {
      await this.expandAll();
      const open = this.rows.filter({ hasText: match }).filter({ hasText: /scheduled|confirmed/i })
        .filter({ has: this.page.getByRole('button', { name: 'Cancel appointment', disabled: false }) });
      if (!(await open.count())) break;
      await open.first().getByRole('button', { name: 'Cancel appointment' }).click();
      await this.confirmCancel();
      await this.page.waitForTimeout(800);
    }
  }

  rowAction(row: Locator, action: 'view' | 'edit' | 'cancel') {
    if (action === 'cancel') return row.getByRole('button', { name: 'Cancel appointment' });
    return row.locator(`[aria-label="${action === 'view' ? 'eye' : 'edit'}"]`).locator('xpath=ancestor::button[1]');
  }
}

export class AppointmentForm {
  readonly page: Page;
  readonly dialog: Locator;
  readonly patient: Locator;
  readonly provider: Locator;
  readonly duration: Locator;
  readonly dateTime: Locator;
  readonly status: Locator;
  readonly repeat: Locator;
  readonly notes: Locator;
  readonly submit: Locator;
  readonly cancel: Locator;
  readonly errors: Locator;

  constructor(page: Page) {
    this.page = page;
    this.dialog = page.locator('.ant-modal').filter({ hasText: /Add Appointment|Edit Appointment/ }).last();
    this.patient = page.locator('#addAppointmentForm_patientId, [id$="Form_patientId"]').first();
    this.provider = page.locator('[id$="Form_doctorId"]').first();
    this.duration = page.locator('[id$="Form_duration"]').first();
    this.dateTime = page.locator('[id$="Form_dateTime"]').first();
    this.status = page.locator('[id$="Form_status"]').first();
    this.repeat = page.locator('[id$="Form_recurrence_preset"]').first();
    this.notes = page.locator('[id$="Form_notes"]').first();
    this.submit = this.dialog.getByRole('button', { name: /Create Appointment|Save|Update/ });
    this.cancel = this.dialog.getByRole('button', { name: 'Cancel', exact: true });
    this.errors = this.dialog.locator('.ant-form-item-explain-error');
  }

  selectWrapper(input: Locator) {
    return input.locator('xpath=ancestor::div[contains(@class,"ant-select")][1]');
  }

  /** Opens an Ant Design select and returns the visible option texts. */
  async options(input: Locator) {
    await this.selectWrapper(input).click();
    const dropdown = this.page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
    await expect(dropdown).toBeVisible();
    const texts = (await dropdown.locator('.ant-select-item-option').allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    return texts;
  }

  async choose(input: Locator, option: string | RegExp, search?: string) {
    await this.selectWrapper(input).click();
    if (search) await input.fill(search);
    const dropdown = this.page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
    await dropdown.locator('.ant-select-item-option').filter({ hasText: option }).first().click();
  }

  /**
   * Picks the first free slot the date picker offers. Day availability loads after the picker opens,
   * so a day without hours is skipped and the next free day is tried. Returns the field value.
   */
  async pickFirstFreeSlot() {
    await this.dateTime.click();
    const picker = this.page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').last();
    await expect(picker).toBeVisible();
    await this.page.waitForTimeout(1500); // provider availability loads
    const hours = picker.locator('.ant-picker-time-panel-column[data-type="hour"] li:not(.ant-picker-time-panel-cell-disabled)');
    const minutes = picker.locator('.ant-picker-time-panel-column[data-type="minute"] li:not(.ant-picker-time-panel-cell-disabled)');
    let found = false;
    for (let month = 0; month < 3 && !found; month++) {
      const free = picker.locator('td.ant-picker-cell-in-view:not(.ant-picker-cell-disabled)');
      const n = await free.count();
      for (let i = 0; i < n && !found; i++) {
        await free.nth(i).locator('.ant-picker-cell-inner').click();
        // isVisible() doesn't wait, so wait explicitly for the hour list to render
        found = await hours.first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false);
      }
      if (!found) await picker.locator('.ant-picker-header-next-btn').click();
    }
    expect(found, 'no day with free time in the next 3 months').toBe(true);
    await hours.first().click();
    await expect(minutes.first()).toBeVisible();
    await minutes.first().click();
    await picker.getByRole('button', { name: 'OK' }).click();
    return this.dateTime.inputValue();
  }
}
