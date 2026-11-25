import { expect, type Locator, type Page } from '@playwright/test';
import { hideWidget } from './AppointmentsPage';
import { chooseOption } from './PatientsPage';

// User Management page (/user-management). Selectors verified on app.example.com (24.11.2026).

export const USER_COLUMNS = ['Username', 'Role', 'Phone', 'Email', 'Last Login', 'Status', 'Calendar Synced', 'Actions'];
export const FORM_ROLES = ['Admin', 'Clinic Staff', 'Doctor', 'Nurse', 'Physical Therapist', 'Occupational Therapist'];

export type NewUser = { name: string; email: string; phone: string; role: string };

export class UserManagementPage {
  readonly page: Page;
  readonly addButton: Locator;
  readonly search: Locator;
  readonly rows: Locator;
  readonly headerCells: Locator;
  readonly includeDeleted: Locator;
  readonly onlyDeleted: Locator;
  readonly form: UserForm;
  readonly deleteDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: /^(plus )?User$/ });
    this.search = page.getByPlaceholder('Search users...');
    this.rows = page.locator('.ant-table-tbody tr.ant-table-row');
    this.headerCells = page.locator('.ant-table-thead').first().locator('th');
    this.includeDeleted = page.getByLabel('Include deleted');
    this.onlyDeleted = page.getByLabel('Only deleted');
    this.form = new UserForm(page.getByRole('dialog').filter({ hasText: /Add User|Modify User/ }));
    this.deleteDialog = page.getByRole('dialog').filter({ hasText: 'Delete User' });
  }

  async goto() {
    await this.page.goto('/user-management');
    await expect(this.addButton).toBeVisible();
    await hideWidget(this.page);
    await expect(this.rows.first()).toBeVisible();
  }

  row(text: string | RegExp) {
    return this.rows.filter({ hasText: text });
  }

  async column(name: string) {
    const idx = USER_COLUMNS.indexOf(name) + 1;
    return (await this.rows.locator(`td:nth-child(${idx})`).allInnerTexts()).map((t) => t.trim());
  }

  async searchFor(text: string) {
    await this.search.fill(text);
    await this.page.waitForTimeout(1500);
  }

  /** Column header filter (Role, Status): picks the given values and applies */
  async filterColumn(column: 'Role' | 'Status', values: string[]) {
    await this.headerCells.filter({ hasText: column }).locator('.ant-table-filter-trigger').click();
    const dd = this.page.locator('.ant-table-filter-dropdown').last();
    await expect(dd).toBeVisible();
    for (const v of values) await dd.locator('.ant-dropdown-menu-item').filter({ hasText: new RegExp(`^${v}$`) }).click();
    await dd.getByRole('button', { name: /OK/ }).click();
    await this.page.waitForTimeout(1500);
  }

  async create(u: NewUser) {
    await this.addButton.click();
    await this.form.fill(u);
    await this.form.root.getByRole('button', { name: 'Create User' }).click();
    await expect(this.form.root).toBeHidden({ timeout: 15000 });
  }

  async delete(name: string | RegExp, reason = 'Autotest: cleanup') {
    await this.row(name).first().getByRole('button', { name: 'Delete' }).click();
    await expect(this.deleteDialog).toBeVisible();
    await this.deleteDialog.locator('#reason').fill(reason);
    await this.deleteDialog.getByRole('button', { name: 'Delete User' }).click();
    await expect(this.deleteDialog).toBeHidden({ timeout: 15000 });
  }
}

export class UserForm {
  readonly root: Locator;
  readonly phone: Locator;
  readonly role: Locator;

  constructor(root: Locator) {
    this.root = root;
    this.phone = root.getByPlaceholder('Phone number');
    this.role = root.locator('.ant-form-item').filter({ hasText: 'Role' }).locator('.ant-select');
  }

  field(id: string) {
    return this.root.locator(`#${id}`);
  }

  async fill(u: Partial<NewUser>) {
    if (u.name !== undefined) await this.field('name').fill(u.name);
    if (u.email !== undefined) await this.field('email').fill(u.email);
    if (u.phone !== undefined) await this.phone.fill(u.phone);
    if (u.role !== undefined) await chooseOption(this.root.page(), this.role, new RegExp(`^${u.role}$`));
  }

  error(label: string) {
    return this.root.locator('.ant-form-item').filter({ has: this.root.page().locator(`label:text-is("${label}")`) })
      .locator('.ant-form-item-explain-error:not(.ant-form-show-help-item-leave)');
  }

  get errors() {
    return this.root.locator('.ant-form-item-explain-error:not(.ant-form-show-help-item-leave)');
  }
}
