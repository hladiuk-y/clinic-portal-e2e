import { test, expect } from '@playwright/test';
import { UserManagementPage, USER_COLUMNS, FORM_ROLES, type NewUser } from '../../src/pages/UserManagementPage';
import { chooseOption } from '../../src/pages/PatientsPage';
import { creds } from '../../src/fixtures/env';

// Checklist tab "User Management" (UM-xxx). Runs as a logged-in Admin.
// The list holds real colleagues' accounts: tests only read them. Everything that creates, modifies,
// resets or deletes works on users created by this run (@example.com, fictional 555-01xx phones),
// and afterAll deletes them.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

test.describe('List', () => {
  test.beforeEach(async ({ page }) => {
    await new UserManagementPage(page).goto();
  });

  test('UM-001 list has the expected columns', async ({ page }) => {
    await expect(new UserManagementPage(page).headerCells).toHaveText(USER_COLUMNS);
  });

  test('UM-002 search by name (full and partial)', async ({ page }) => {
    const um = new UserManagementPage(page);
    const [name] = await um.column('Username');
    for (const q of [name, name.slice(0, 4)]) {
      await um.searchFor(q);
      const names = await um.column('Username');
      expect(names.length, `search "${q}"`).toBeGreaterThan(0);
      for (const n of names) expect(n.toLowerCase()).toContain(q.toLowerCase());
    }
  });

  test('UM-002 search by email (full and partial)', async ({ page }) => {
    const um = new UserManagementPage(page);
    const [email] = await um.column('Email');
    for (const q of [email, email.split('@')[0]]) {
      await um.searchFor(q);
      await expect(um.row(email), `search "${q}"`).toHaveCount(1);
    }
  });

  test('UM-002 Role and Status column filters', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.filterColumn('Role', ['Doctor']);
    const roles = await um.column('Role');
    expect(roles.length).toBeGreaterThan(0);
    for (const r of roles) expect(r).toBe('Doctor');
    await um.filterColumn('Role', ['Doctor']); // untick
    await um.filterColumn('Status', ['Active']);
    for (const s of await um.column('Status')) expect(s).toMatch(/^active$/i);
  });

  test('UM-003 Only deleted shows deleted users with Restore; Include deleted adds them to the list', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.onlyDeleted.check();
    await page.waitForTimeout(1500);
    const statuses = await um.column('Status');
    test.skip(!statuses.length, 'no deleted users');
    for (const s of statuses) expect(s).toMatch(/suspended|deleted/i);
    await expect(um.rows.first().getByRole('button', { name: 'Restore' })).toBeVisible();
    await expect(um.rows.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    const deletedEmail = (await um.column('Email'))[0];
    const deletedName = (await um.column('Username'))[0];

    // Search works by name only (see UM-002), so find the user by name and tell rows apart by email
    await um.onlyDeleted.uncheck();
    await page.waitForTimeout(1000);
    await um.searchFor(deletedName);
    await expect(um.row(deletedEmail)).toHaveCount(0);
    await um.includeDeleted.check();
    await page.waitForTimeout(1500);
    await expect(um.row(deletedEmail)).toHaveCount(1);
  });

  test('UM-004 the logged-in Admin is shown in the list', async ({ page }) => {
    const um = new UserManagementPage(page);
    const me = creds('ADMIN')!.email;
    await um.searchFor(me);
    await expect(um.row(me)).toHaveCount(1);
  });

  test('UM-005 Active users have a real Last Login', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.filterColumn('Status', ['Active']);
    const last = await um.column('Last Login');
    expect(last.length).toBeGreaterThan(0);
    expect(last.filter((l) => l === '—'), 'Active users with Last Login "—"').toEqual([]);
  });

  test('UM-006 role names in the table match the form', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.headerCells.filter({ hasText: 'Role' }).locator('.ant-table-filter-trigger').click();
    const tableRoles = await page.locator('.ant-table-filter-dropdown').last().locator('.ant-dropdown-menu-item').allInnerTexts();
    await page.keyboard.press('Escape');
    expect(tableRoles.map((r) => r.trim()).sort()).toEqual([...FORM_ROLES].sort());
  });
});

test.describe('Add User form', () => {
  test.beforeEach(async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.addButton.click();
    await expect(um.form.root).toBeVisible();
  });

  test('UM-007 empty form: Full Name, Email, Phone Number and Role are required', async ({ page }) => {
    const f = new UserManagementPage(page).form;
    await expect(f.root).toContainText('Add User');
    await f.root.getByRole('button', { name: 'Create User' }).click();
    await expect(f.error('Full Name')).toHaveText('Please enter full name');
    await expect(f.error('Email')).toHaveText('Please enter email');
    await expect(f.error('Phone Number')).toHaveText('Please enter phone number');
    await expect(f.error('Role')).toHaveText('Please select role');
  });

  test('UM-011 Role offers Admin, Clinic Staff, Doctor, Nurse, PT, OT', async ({ page }) => {
    const f = new UserManagementPage(page).form;
    await f.role.click();
    const opts = await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').allInnerTexts();
    expect(opts.map((o) => o.trim())).toEqual(FORM_ROLES);
  });

  for (const email of ['test=1@example.com', 'test@', 'te st@example.com', 'testexample.com', 'test@example']) {
    test(`UM-008 invalid email "${email}" is rejected`, async ({ page }) => {
      const f = new UserManagementPage(page).form;
      await f.field('email').fill(email);
      await f.root.getByRole('button', { name: 'Create User' }).click();
      await expect(f.error('Email')).toHaveText('Please enter a valid email');
    });
  }

  test('UM-010 phone: letters cannot be typed, a too short number is rejected', async ({ page }) => {
    const f = new UserManagementPage(page).form;
    await f.phone.pressSequentially('abcdef');
    await expect(f.phone).toHaveValue('');
    await f.phone.fill('201555');
    await f.root.getByRole('button', { name: 'Create User' }).click();
    await expect(f.error('Phone Number')).toHaveText('Please enter a valid phone number for the selected country');
  });
});

test.describe.serial('User lifecycle: create → modify → reset → delete → restore', () => {
  test.describe.configure({ timeout: 120_000 });
  const ts = Date.now();
  const key = `${ts}@example.com`; // every user of this run has an email ending with it
  const phone = (n: number) => `20155501${String(50 + ((ts + n) % 50))}`;
  const users: NewUser[] = FORM_ROLES.map((role, i) => ({
    // Doctor and Nurse get the same name for UM-025
    name: i === 3 ? 'Autotest Doctor' : `Autotest ${role}`,
    email: `um${i}.${key}`,
    phone: phone(i),
    role,
  }));
  const doctor = users[2];
  const edited = { name: 'Autotest Doctor Edited', phone: phone(9), role: 'Nurse' };

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage({ storageState: '.auth/admin.json' });
    try {
      const um = new UserManagementPage(page);
      await um.goto();
      for (let i = 0; i < 10; i++) {
        await um.searchFor(key);
        if (!(await um.rows.count())) break;
        await um.delete(key);
      }
    } finally {
      await page.close();
    }
  });

  test('UM-011 create a user with each role: status Invited', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    for (const u of users) await um.create(u);
    await um.searchFor(key);
    for (const u of users) {
      const row = um.row(u.email);
      await expect(row, u.role).toHaveCount(1);
      await expect(row).toContainText(/invited/i);
    }
  });

  test('UM-025 two users with the same name are both listed and told apart by email', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.searchFor(key);
    await expect(um.rows.filter({ hasText: /^Autotest Doctor\b/ }).filter({ hasNotText: 'Edited' })).toHaveCount(2);
  });

  test('UM-009 existing email is refused', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.addButton.click();
    await um.form.fill({ ...doctor, name: 'Autotest Duplicate', phone: phone(8) });
    await um.form.root.getByRole('button', { name: 'Create User' }).click();
    const message = page.locator('.ant-message, .ant-notification, .ant-form-item-explain-error').filter({ hasText: /exist|already|taken|use/i });
    await expect(message.first()).toBeVisible({ timeout: 10000 });
    await um.searchFor(doctor.email);
    await expect(um.row(doctor.email)).toHaveCount(1);
  });

  test('UM-023 new Doctor appears in Clinic → Integrations Doctor mapping', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('tab', { name: 'Integrations' }).click();
    await expect(page.locator('.ant-tabs-tabpane-active')).toContainText('Doctor mapping');
    await expect(page.locator('.ant-tabs-tabpane-active').getByText(doctor.name, { exact: true }).first()).toBeVisible();
  });

  test('UM-015 modify name, phone and role', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.searchFor(doctor.email);
    await um.row(doctor.email).getByRole('button', { name: 'Modify' }).click();
    await expect(um.form.root).toContainText('Modify User');
    await expect(um.form.field('name')).toHaveValue(doctor.name);
    await expect(um.form.field('email')).toHaveValue(doctor.email);
    await um.form.fill(edited);
    await um.form.root.getByRole('button', { name: 'Save Changes' }).click();
    await expect(um.form.root).toBeHidden({ timeout: 15000 });

    await um.searchFor(doctor.email);
    const row = um.row(doctor.email);
    await expect(row).toContainText(edited.name);
    await expect(row).toContainText(edited.role);
    await expect(row).toContainText(edited.phone.slice(-4));
  });

  test('UM-017 Reset Password sends a reset email', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.searchFor(doctor.email);
    await um.row(doctor.email).getByRole('button', { name: 'Reset Password' }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: /reset/i }).getByRole('button', { name: /reset|send|yes|ok/i });
    if (await confirm.count()) await confirm.first().click();
    await expect(page.locator('.ant-message, .ant-notification').filter({ hasText: /sent|email|reset/i }).first())
      .toBeVisible({ timeout: 10000 });
  });

  test('UM-018 delete needs a reason, then the user moves to Only deleted', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.searchFor(doctor.email);
    await um.row(doctor.email).getByRole('button', { name: 'Delete' }).click();
    await expect(um.deleteDialog).toContainText(edited.name);
    await um.deleteDialog.getByRole('button', { name: 'Delete User' }).click();
    await expect(um.deleteDialog.locator('.ant-form-item-explain-error')).toHaveText('Please provide a reason for deletion');
    await um.deleteDialog.locator('#reason').fill('Autotest: delete');
    await um.deleteDialog.getByRole('button', { name: 'Delete User' }).click();
    await expect(um.deleteDialog).toBeHidden({ timeout: 15000 });

    await um.searchFor(doctor.email);
    await expect(um.row(doctor.email)).toHaveCount(0);
    await um.onlyDeleted.check();
    await page.waitForTimeout(1500);
    await expect(um.row(doctor.email)).toHaveCount(1);
    await expect(um.row(doctor.email)).toContainText(/suspended|deleted/i);
  });

  test('UM-021 restore a deleted user', async ({ page }) => {
    const um = new UserManagementPage(page);
    await um.goto();
    await um.onlyDeleted.check();
    await page.waitForTimeout(1000);
    await um.searchFor(doctor.email);
    await um.row(doctor.email).getByRole('button', { name: 'Restore' }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: /restore/i }).getByRole('button', { name: /restore|yes|ok/i });
    if (await confirm.count()) {
      const reason = page.getByRole('dialog').filter({ hasText: /restore/i }).locator('#reason');
      if (await reason.count()) await reason.fill('Autotest: restore');
      await confirm.last().click();
    }
    await page.waitForTimeout(1500);
    await um.onlyDeleted.uncheck();
    await page.waitForTimeout(1000);
    await um.searchFor(doctor.email);
    await expect(um.row(doctor.email)).toHaveCount(1);
    await expect(um.row(doctor.email)).not.toContainText(/suspended/i);
  });

  test('UM-027 create, modify and delete of users are in the Audit log', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('tab', { name: 'Audit log' }).click();
    const rows = page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row');
    await expect(rows.first()).toBeVisible();
    const mine = rows.filter({ hasText: /Autotest/ });
    await expect(mine.filter({ hasText: /create/i }).first()).toBeVisible();
    await expect(mine.filter({ hasText: /update|delete|restore/i }).first()).toBeVisible();
  });
});
