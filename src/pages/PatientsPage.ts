import { expect, type Locator, type Page } from '@playwright/test';
import { hideWidget } from './AppointmentsPage';

// Patients page (/patients). Selectors verified on app.example.com (24.11.2026).

export const PATIENT_COLUMNS = [
  'Actions', 'Patient', 'DOB / Age', 'Contact', 'Primary Provider', 'Last Visit', 'Next Appointment', 'Status',
];

export type NewPatient = {
  firstName: string;
  lastName: string;
  dob: string; // MM/DD/YYYY
  phone: string; // 10 digits, US
  email?: string;
  memberId?: string;
  carrier?: string;
  plan?: string;
};

const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

export async function chooseOption(page: Page, select: Locator, option: string | RegExp) {
  await select.click();
  await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: option }).first().click();
}

export class PatientsPage {
  readonly page: Page;
  readonly addButton: Locator;
  readonly search: Locator;
  readonly statusFilter: Locator;
  readonly providerFilter: Locator;
  readonly rows: Locator;
  readonly headerCells: Locator;
  readonly form: PatientForm;
  readonly details: Locator;
  readonly deactivateDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: 'Add Patient' });
    this.search = page.getByPlaceholder('Search by name, phone, or email');
    // Filter bar order: Status, Primary provider (the page-size select is in the pagination at the bottom)
    this.statusFilter = page.locator('.ant-select').nth(0);
    this.providerFilter = page.locator('.ant-select').nth(1);
    this.rows = page.locator('.ant-table-tbody tr.ant-table-row');
    this.headerCells = page.locator('.ant-table-thead').first().locator('th');
    this.form = new PatientForm(page.getByRole('dialog').filter({ hasText: 'Add New Patient' }));
    this.details = page.getByRole('dialog').filter({ hasText: /Patient Details|Edit Patient/ });
    this.deactivateDialog = page.getByRole('dialog').filter({ hasText: 'Deactivate Patient' });
  }

  async goto() {
    await this.page.goto('/patients');
    await expect(this.addButton).toBeVisible();
    await hideWidget(this.page);
    await expect(this.rows.first()).toBeVisible();
  }

  row(text: string | RegExp) {
    return this.rows.filter({ hasText: text });
  }

  /** Text of one column for every visible row */
  async column(name: string) {
    const idx = PATIENT_COLUMNS.indexOf(name) + 1;
    return (await this.rows.locator(`td:nth-child(${idx})`).allInnerTexts()).map((t) => t.trim());
  }

  /** Patient names (second line of the Patient cell) */
  async names() {
    return (await this.column('Patient')).map((t) => t.split('\n').map((s) => s.trim()).filter(Boolean)[1] ?? '');
  }

  async searchFor(text: string) {
    await this.search.fill(text);
    await this.page.waitForTimeout(1500); // search is debounced and server-side
  }

  async setStatus(status: 'Active' | 'Inactive' | 'All') {
    await chooseOption(this.page, this.statusFilter, new RegExp(`^${status}$`));
    await this.page.waitForTimeout(1000);
  }

  /** Range filter next to its label ("Last visit" / "Next appointment"), dates as MM/DD/YYYY */
  async setDateRange(label: 'Last visit' | 'Next appointment', from: string, to: string) {
    const picker = this.page.locator('.ant-picker-range').nth(label === 'Last visit' ? 0 : 1);
    await picker.locator('input').first().click();
    await this.page.keyboard.type(from);
    await this.page.keyboard.press('Enter');
    await this.page.keyboard.type(to);
    await this.page.keyboard.press('Enter');
    await expect(picker.locator('input').last()).toHaveValue(to);
    await this.page.waitForTimeout(1500);
  }

  async rowKeys() {
    return this.rows.evaluateAll((rs) => rs.map((r) => r.getAttribute('data-row-key')));
  }

  async open(name: string) {
    await this.row(name).first().getByRole('button', { name: 'View patient' }).click();
    await expect(this.details).toBeVisible();
  }

  async create(p: NewPatient, notificationsOff = true) {
    await this.addButton.click();
    await this.form.fill(p);
    if (notificationsOff) await this.form.notificationsOff();
    await this.form.submit.click();
    await expect(this.form.root).toBeHidden({ timeout: 15000 });
  }

  async deactivate(name: string, reason: string) {
    await this.row(name).first().getByRole('button', { name: 'Deactivate patient' }).click();
    await expect(this.deactivateDialog).toBeVisible();
    await this.deactivateDialog.locator('#reason').fill(reason);
    await this.deactivateDialog.getByRole('button', { name: 'Yes, Deactivate' }).click();
    await expect(this.deactivateDialog).toBeHidden({ timeout: 15000 });
  }
}

export class PatientForm {
  readonly root: Locator;
  readonly submit: Locator;
  readonly cancel: Locator;
  readonly phone: Locator;

  constructor(root: Locator) {
    this.root = root;
    this.submit = root.getByRole('button', { name: 'Add Patient' });
    this.cancel = root.getByRole('button', { name: 'Cancel' });
    this.phone = root.getByPlaceholder('Phone number');
  }

  field(id: string) {
    return this.root.locator(`#${id}`);
  }

  async setDob(dob: string) {
    await this.field('dateOfBirth').click();
    await this.field('dateOfBirth').fill(dob);
    await this.root.page().keyboard.press('Enter');
  }

  async fill(p: Partial<NewPatient>) {
    if (p.firstName !== undefined) await this.field('firstName').fill(p.firstName);
    if (p.lastName !== undefined) await this.field('lastName').fill(p.lastName);
    if (p.dob !== undefined) await this.setDob(p.dob);
    if (p.memberId !== undefined) await this.field('memberId').fill(p.memberId);
    if (p.carrier !== undefined) await this.field('primaryInsuranceCarrier').fill(p.carrier);
    if (p.plan !== undefined) await this.field('insurancePlan').fill(p.plan);
    if (p.phone !== undefined) await this.phone.fill(p.phone);
    if (p.email !== undefined) await this.field('email').fill(p.email);
  }

  async notificationsOff() {
    for (const id of ['smsEnabled', 'emailEnabled', 'voiceEnabled']) {
      const sw = this.field(id);
      if ((await sw.getAttribute('aria-checked')) === 'true') await sw.click();
      await expect(sw).toHaveAttribute('aria-checked', 'false');
    }
  }

  /** Error text under a field, found by its label */
  error(label: string) {
    return this.root.locator('.ant-form-item').filter({ has: this.root.page().locator(`label:text-is("${label}")`) })
      .locator('.ant-form-item-explain-error:not(.ant-form-show-help-item-leave)');
  }

  get errors() {
    return this.root.locator('.ant-form-item-explain-error:not(.ant-form-show-help-item-leave)');
  }
}
