import { test, expect } from '@playwright/test';
import { PatientsPage, PATIENT_COLUMNS, chooseOption, type NewPatient } from '../../src/pages/PatientsPage';
import { AppointmentsPage } from '../../src/pages/AppointmentsPage';
import { creds } from '../../src/fixtures/env';

const mdY = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
const parseMdY = (s: string) => { const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(+m[3], +m[1] - 1, +m[2]).getTime() : NaN; };
import { ensureTestPatient, TEST_PATIENT } from '../../src/fixtures/testData';

// Checklist tab "Patients" (PT-xxx). Runs as a logged-in Admin.
// Read-only checks use the existing list and the test patient "Jane Doe".
// The lifecycle block creates one patient per run (fictional 555-01xx phone, example.com email,
// notifications off) and leaves it deactivated at the end.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

test.describe('List', () => {
  test.beforeEach(async ({ page }) => {
    await new PatientsPage(page).goto();
  });

  test('PT-001 list has the expected columns', async ({ page }) => {
    const pt = new PatientsPage(page);
    await expect(pt.headerCells).toHaveText(PATIENT_COLUMNS);
  });

  test('PT-002 search by full name, first name, last name, partial name, phone digits and email', async ({ page }) => {
    const pt = new PatientsPage(page);
    await ensureTestPatient(page);
    await pt.goto();
    for (const q of [TEST_PATIENT.fullName, TEST_PATIENT.firstName, TEST_PATIENT.lastName, 'oliv', TEST_PATIENT.phone]) {
      await pt.searchFor(q);
      await expect(pt.row(TEST_PATIENT.fullName), `search "${q}"`).toHaveCount(1);
    }
    // Email: take one from the list and search by its domain part
    await pt.searchFor('');
    const contacts = await pt.column('Contact');
    const email = contacts.join('\n').match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0];
    test.skip(!email, 'no patient with email on the first page');
    await pt.searchFor(email!);
    await expect(pt.rows.filter({ hasText: email! }).first()).toBeVisible();
  });

  test('PT-003 search by phone in the format shown in the list (+1, spaces, dashes, brackets)', async ({ page }) => {
    const pt = new PatientsPage(page);
    // The list shows the phone as "+1 201-555-0142"; only bare digits are found today
    for (const q of ['+1 201-555-0142', '201-555-0142', '(201) 555-0142', '201 555 0142']) {
      await pt.searchFor(q);
      await expect.soft(pt.row(TEST_PATIENT.fullName), `search "${q}"`).toHaveCount(1);
    }
  });

  test('PT-004 Status filter: Active / Inactive / All', async ({ page }) => {
    const pt = new PatientsPage(page);
    // Default is Active
    await expect(pt.statusFilter.locator('.ant-select-selection-item')).toHaveText('Active');
    for (const s of await pt.column('Status')) expect(s).toMatch(/^active$/i);

    await pt.setStatus('Inactive');
    const inactive = await pt.column('Status');
    for (const s of inactive) expect(s).toMatch(/^inactive$/i);

    await pt.setStatus('All');
    await expect(pt.rows.first()).toBeVisible();
  });

  test('PT-004 Primary provider filter shows only that provider', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.providerFilter.click();
    const option = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').first();
    const label = (await option.innerText()).trim(); // "Alice Brown (Doctor)"
    await option.click();
    await page.waitForTimeout(1500);
    const name = label.replace(/\s*\(.*\)$/, '');
    const providers = await pt.column('Primary Provider');
    expect(providers.length).toBeGreaterThan(0);
    for (const p of providers) expect(p).toContain(name);
  });

  for (const [label, col, from, to] of [
    ['Last visit', 'Last Visit', new Date(2020, 0, 1), new Date()],
    ['Next appointment', 'Next Appointment', new Date(), new Date(Date.now() + 60 * 864e5)],
  ] as const) {
    test(`PT-004 ${label} date filter shows only patients with ${col} in the range`, async ({ page }) => {
      const pt = new PatientsPage(page);
      await pt.setDateRange(label, mdY(from), mdY(to));
      const dates = (await pt.column(col)).map(parseMdY);
      for (const d of dates) {
        expect(d).toBeGreaterThanOrEqual(new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime());
        expect(d).toBeLessThanOrEqual(new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime());
      }
      await page.getByRole('button', { name: 'Clear All' }).click();
    });
  }

  test('PT-005 sort by Patient (first name) A→Z and Z→A', async ({ page }) => {
    // The server sorts by first name only; patients with the same first name may come in any order
    const pt = new PatientsPage(page);
    const header = pt.headerCells.filter({ hasText: /^Patient$/ });
    const first = async () => (await pt.names()).map((n) => n.split(' ')[0]);
    const cmp = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });

    await header.click();
    await page.waitForTimeout(1500);
    const asc = await first();
    expect(asc).toEqual([...asc].sort(cmp));

    await header.click();
    await page.waitForTimeout(1500);
    const desc = await first();
    expect(desc).toEqual([...desc].sort(cmp).reverse());
  });

  test('PT-005 pagination: pages have no duplicate patients', async ({ page }) => {
    const pt = new PatientsPage(page);
    const next = page.locator('.ant-pagination-next');
    test.skip(await next.evaluate((e) => e.classList.contains('ant-pagination-disabled')), 'only one page');
    const first = await pt.rowKeys();
    await next.click();
    await page.waitForTimeout(1500);
    const second = await pt.rowKeys();
    expect(second.length).toBeGreaterThan(0);
    expect(second.filter((k) => first.includes(k))).toEqual([]);
  });

  test('PT-006 no patient in the list has a negative age (future DOB)', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.setStatus('All');
    const bad: string[] = [];
    const pages = page.locator('.ant-pagination-item');
    const count = await pages.count();
    for (let i = 0; i < count; i++) {
      await pages.nth(i).click();
      await page.waitForTimeout(1200);
      const names = await pt.names();
      const dobs = await pt.column('DOB / Age');
      dobs.forEach((d, j) => { if (/-\d+ years?/.test(d)) bad.push(`${names[j]}: ${d.replace(/\n/g, ' ')}`); });
    }
    expect(bad, 'patients with DOB in the future').toEqual([]);
  });

  test('PT-035 Primary provider list has only clinical roles (no Admin)', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.providerFilter.click();
    const options = await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').allInnerTexts();
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) expect(o).not.toMatch(/admin/i);
  });
});

test.describe('Add New Patient form', () => {
  test.beforeEach(async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.addButton.click();
    await expect(pt.form.root).toBeVisible();
  });

  test('PT-008 form has Personal, Insurance, Contact and Notification sections', async ({ page }) => {
    const f = new PatientsPage(page).form;
    for (const s of ['Personal Information', 'Insurance Information', 'Contact Information', 'Notification Preferences']) {
      await expect(f.root.getByText(s, { exact: true })).toBeVisible();
    }
    for (const id of ['firstName', 'lastName', 'dateOfBirth', 'memberId', 'primaryInsuranceCarrier', 'insurancePlan', 'email']) {
      await expect(f.field(id)).toBeVisible();
    }
    await expect(f.phone).toBeVisible();
  });

  test('PT-009 empty form: First Name, Last Name, DOB and Phone are required', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await f.submit.click();
    await expect(f.error('First Name')).toHaveText('Please enter first name');
    await expect(f.error('Last Name')).toHaveText('Please enter last name');
    await expect(f.error('Date of Birth')).toHaveText('Please select date of birth');
    await expect(f.error('Phone')).toHaveText('Please enter phone number');
    await expect(f.errors).toHaveCount(4); // Insurance and Email are optional
    await expect(f.root).toBeVisible();
  });

  test('PT-011 name of spaces only is rejected', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await f.fill({ firstName: '   ', lastName: '   ' });
    await f.submit.click();
    await expect(f.error('First Name')).toBeVisible();
    await expect(f.error('Last Name')).toBeVisible();
  });

  test('PT-012 DOB in the future is rejected', async ({ page }) => {
    const f = new PatientsPage(page).form;
    const next = new Date();
    await f.setDob(`01/01/${next.getFullYear() + 1}`);
    await f.submit.click();
    await expect(f.error('Date of Birth')).toHaveText('Date of birth cannot be in the future.');
  });

  test('PT-012 impossible date 02/30/2000 is not accepted', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await f.setDob('02/30/2000');
    await f.field('firstName').click(); // blur
    await expect(f.field('dateOfBirth')).not.toHaveValue('02/30/2000');
  });

  test('PT-011 very long name (250 chars) and digits in name: no validation today', async ({ page }) => {
    // No length or character rule in the requirements; this records the current behaviour
    const f = new PatientsPage(page).form;
    await f.fill({ firstName: 'A'.repeat(250), lastName: 'Smith2' });
    await f.submit.click();
    await expect(f.field('firstName')).toHaveValue('A'.repeat(250));
    await expect(f.error('First Name')).toHaveCount(0);
    await expect(f.error('Last Name')).toHaveCount(0);
  });

  test('PT-012 DOB in a wrong format (1990-01-15) is not accepted', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await f.setDob('1990-01-15');
    await f.field('firstName').click();
    await expect(f.field('dateOfBirth')).not.toHaveValue('1990-01-15');
  });

  test('PT-013 DOB = today is accepted', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await f.setDob(mdY(new Date()));
    await f.submit.click();
    await expect(f.field('dateOfBirth')).toHaveValue(mdY(new Date()));
    await expect(f.error('Date of Birth')).toHaveCount(0);
  });

  test('PT-021 form has no Primary Provider field (current state)', async ({ page }) => {
    const f = new PatientsPage(page).form;
    await expect(f.root.locator('label').filter({ hasText: /primary provider/i })).toHaveCount(0);
  });

  test('PT-014 phone: letters and too short number are rejected', async ({ page }) => {
    const f = new PatientsPage(page).form;
    for (const phone of ['abcdefghij', '201555']) {
      await f.phone.fill(phone);
      await f.submit.click();
      await expect(f.error('Phone'), `phone "${phone}"`).toBeVisible();
    }
  });

  test('PT-015 invalid emails are rejected', async ({ page }) => {
    const f = new PatientsPage(page).form;
    for (const email of ['testmail.com', 'test=@mail', 'te st@mail.com', 'test@']) {
      await f.field('email').fill(email);
      await f.submit.click();
      await expect(f.error('Email'), `email "${email}"`).toHaveText('Please enter a valid email');
    }
  });

  test('PT-018 SMS, Email and Voice are on by default', async ({ page }) => {
    const f = new PatientsPage(page).form;
    for (const id of ['smsEnabled', 'emailEnabled', 'voiceEnabled']) {
      await expect(f.field(id)).toHaveAttribute('aria-checked', 'true');
    }
  });

  test('PT-022 Cancel closes the form and saves nothing', async ({ page }) => {
    const pt = new PatientsPage(page);
    const name = `Cancelcheck${Date.now()}`;
    await pt.form.fill({ firstName: name, lastName: 'Nosave', dob: '01/01/1990', phone: '2015550199' });
    await pt.form.cancel.click();
    await expect(pt.form.root).toBeHidden();
    await pt.setStatus('All');
    await pt.searchFor(name);
    await expect(pt.row(name)).toHaveCount(0);
  });
});

test.describe('Patient details (test patient)', () => {
  test.beforeEach(async ({ page }) => {
    await ensureTestPatient(page);
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(TEST_PATIENT.fullName);
    await pt.open(TEST_PATIENT.fullName);
  });

  test('PT-023 details show personal, insurance, contact, notifications and status', async ({ page }) => {
    const d = new PatientsPage(page).details;
    for (const s of ['Personal Information', 'Insurance Information', 'Contact Information', 'Notification Preferences', 'Data Management', 'Appointments']) {
      await expect(d.getByText(s, { exact: true })).toBeVisible();
    }
    await expect(d.locator('#firstName')).toHaveValue(TEST_PATIENT.firstName);
    await expect(d.locator('#lastName')).toHaveValue(TEST_PATIENT.lastName);
    await expect(d.locator('#dateOfBirth')).toHaveValue(TEST_PATIENT.dob);
    await expect(d.getByText(/Born 01\/15\/1990/)).toBeVisible();
  });

  test('PT-024 Upcoming does not list cancelled appointments', async ({ page }) => {
    const d = new PatientsPage(page).details;
    await expect(d.getByRole('tab', { name: /Upcoming/ })).toHaveAttribute('aria-selected', 'true');
    const more = d.getByRole('button', { name: /Show more/ });
    if (await more.count()) await more.click();
    // Status text is lower case in the DOM (capitalised by CSS); count only what is visible in the open tab
    await expect(d.getByText(/^cancelled$/i).locator('visible=true')).toHaveCount(0);
  });

  test('PT-025 Schedule New Appointment opens the form with the patient preselected', async ({ page }) => {
    const d = new PatientsPage(page).details;
    await d.getByRole('button', { name: 'Schedule New Appointment' }).click();
    const form = page.getByRole('dialog').filter({ hasText: 'Create New Appointment' });
    await expect(form).toBeVisible();
    await expect(form.locator('.ant-select').first()).toContainText(TEST_PATIENT.fullName);
  });

  test('PT-026 Edit is disabled for a cancelled appointment', async ({ page }) => {
    const d = new PatientsPage(page).details;
    const more = d.getByRole('button', { name: /Show more/ });
    if (await more.count()) await more.click();
    const edits = d.getByRole('button', { name: 'Edit', exact: true }).locator('visible=true');
    // Find the Edit button of the first item marked Cancelled
    const idx = await edits.evaluateAll((bs) => bs.findIndex((b) => {
      let c: HTMLElement | null = b as HTMLElement;
      for (let i = 0; i < 6 && c && !/\d{2}\/\d{2}\/\d{4}/.test(c.innerText); i++) c = c.parentElement;
      return !!c && /cancelled/i.test(c.innerText);
    }));
    test.skip(idx < 0, 'test patient has no cancelled appointment');
    await expect(edits.nth(idx)).toBeDisabled();
  });

  test('PT-027 editing requires a reason for changes', async ({ page }) => {
    const d = new PatientsPage(page).details;
    await d.getByRole('button', { name: 'Edit patient data' }).click();
    await d.getByRole('button', { name: 'Save Changes' }).click();
    await expect(d.locator('.ant-form-item-explain-error')).toHaveText(['Please enter reason for changes']);
    await d.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  });
});

test.describe.serial('Patient lifecycle: create → appointment → edit → deactivate → reactivate', () => {
  test.describe.configure({ timeout: 120_000 });
  const ts = Date.now();
  const key = `${ts}@example.com`; // every patient of this run has an email ending with it
  const p: NewPatient = {
    firstName: 'José',
    lastName: "O'Neil-Smith",
    dob: '02/29/1984',
    phone: `20155501${50 + (ts % 50)}`, // 555-0150…0199, never the test patient's 0142
    email: `at.${key}`,
    memberId: `AT-${ts}`,
    carrier: 'Aetna',
    plan: '<img src=x onerror="window.__xss=1">Gold',
  };
  const fullName = `${p.firstName} ${p.lastName}`;
  const edited = 'Josée';
  const editedName = `${edited} ${p.lastName}`;
  const tag = `AT-${ts}`; // appointment notes
  let slot = '';

  test.afterAll(async ({ browser }) => {
    // Cleanup: cancel the run's appointment and leave every patient of this run inactive
    const page = await browser.newPage({ storageState: '.auth/admin.json' });
    try {
      await new AppointmentsPage(page).cancelOpen(tag, tag);
      const pt = new PatientsPage(page);
      await pt.goto();
      for (let i = 0; i < 5; i++) {
        await pt.searchFor(key);
        if (!(await pt.rows.count())) break;
        const name = (await pt.names())[0];
        await pt.deactivate(name, 'Autotest: cleanup');
      }
    } finally {
      await page.close();
    }
  });

  test('PT-010 PT-016 create patient with accents, apostrophe, hyphen and insurance', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.create(p);
    await pt.searchFor(p.email!);
    await expect(pt.row(fullName)).toHaveCount(1);
    await expect(pt.row(fullName)).toContainText(p.memberId!);
  });

  test('PT-006 age for DOB on Feb 29 is correct', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    const now = new Date();
    const age = now.getFullYear() - 1984 - (now.getMonth() < 1 || (now.getMonth() === 1 && now.getDate() < 29) ? 1 : 0);
    await expect(pt.row(fullName)).toContainText('02/29/1984');
    await expect(pt.row(fullName)).toContainText(`${age} years`);
  });

  test('PT-023 PT-038 details show the saved data, HTML is shown as text', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    await pt.open(fullName);
    const d = pt.details;
    await expect(d.locator('#firstName')).toHaveValue(p.firstName);
    await expect(d.locator('#lastName')).toHaveValue(p.lastName);
    await expect(d.locator('#memberId')).toHaveValue(p.memberId!);
    await expect(d.locator('#primaryInsuranceCarrier')).toHaveValue(p.carrier!);
    await expect(d.locator('#insurancePlan')).toHaveValue(p.plan!);
    await expect(d.locator('#email')).toHaveValue(p.email!);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  });

  test('PT-010 PT-013 PT-017 PT-019 PT-038 second patient: same phone, DOB today, no insurance, HTML in name', async ({ page }) => {
    const pt = new PatientsPage(page);
    const second: NewPatient = {
      firstName: 'Anne-Marie', lastName: '<b>Lee</b>', dob: mdY(new Date()), phone: p.phone, email: `at2.${key}`,
    };
    await pt.goto();
    await pt.addButton.click();
    await pt.form.fill(second);
    await pt.form.notificationsOff();
    await pt.form.submit.click();
    // PT-019: a family may share a phone, so it is either allowed or warned about
    const warned = page.locator('.ant-message, .ant-notification, .ant-modal-confirm, .ant-form-item-explain-error')
      .filter({ hasText: /phone|already|exists/i });
    const nameError = pt.form.error('Last Name');
    const outcome = await Promise.race([
      pt.form.root.waitFor({ state: 'hidden', timeout: 15000 }).then(() => 'saved'),
      warned.first().waitFor({ timeout: 15000 }).then(() => 'warned'),
      nameError.waitFor({ timeout: 15000 }).then(() => 'html-rejected'),
    ]);
    if (outcome === 'html-rejected') {
      // HTML in a name is refused by validation: also fine for PT-038; save without it
      test.info().annotations.push({ type: 'PT-038', description: `name with HTML rejected: ${await nameError.innerText()}` });
      second.lastName = 'Lee';
      await pt.form.field('lastName').fill(second.lastName);
      await pt.form.submit.click();
    }
    if (outcome === 'warned') {
      test.info().annotations.push({ type: 'PT-019', description: `warned: ${await warned.first().innerText()}` });
      return;
    }
    await expect(pt.form.root).toBeHidden({ timeout: 15000 });
    test.info().annotations.push({ type: 'PT-019', description: 'same phone allowed' });

    await pt.searchFor(second.email!);
    const row = pt.rows.first();
    await expect(row).toContainText('Anne-Marie');          // PT-010 hyphen
    await expect(row).toContainText(second.lastName);       // PT-038 shown as text
    await expect(row.locator('b')).toHaveCount(0);
    await expect(row).toContainText(`${second.dob}`);       // PT-013
    await expect(row).toContainText('0 years');
    await row.getByRole('button', { name: 'View patient' }).click();
    await expect(pt.details.locator('#memberId')).toHaveValue('');   // PT-017
    await expect(pt.details.locator('#primaryInsuranceCarrier')).toHaveValue('');
  });

  test('PT-007 new appointment becomes Next Appointment in the list', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.patient, fullName, 'José');
    await ap.form.choose(ap.form.provider, /Doctor/);
    slot = await ap.form.pickFirstFreeSlot();
    await ap.form.notes.fill(tag);
    await ap.form.submit.click();
    await expect(ap.form.dialog).toBeHidden({ timeout: 15000 });

    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    await expect(pt.row(fullName)).toContainText(slot);
  });

  test('PT-027 edited name is saved in the list and in the appointment', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    await pt.open(fullName);
    const d = pt.details;
    await d.getByRole('button', { name: 'Edit patient data' }).click();
    await d.locator('#firstName').fill(edited);
    await d.locator('#reason').fill('Autotest: name correction');
    await d.getByRole('button', { name: 'Save Changes' }).click();
    await expect(d.getByRole('button', { name: 'Save Changes' })).toBeHidden({ timeout: 15000 });

    await pt.goto();
    await pt.searchFor(p.email!);
    await expect(pt.row(editedName)).toHaveCount(1);

    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.searchFor(tag);
    await expect(ap.row(tag)).toContainText(editedName);
  });

  test('PT-030 deactivate needs a reason, then hides the patient from Active', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    await pt.row(editedName).getByRole('button', { name: 'Deactivate patient' }).click();
    await expect(pt.deactivateDialog).toContainText(editedName);
    await pt.deactivateDialog.getByRole('button', { name: 'Yes, Deactivate' }).click();
    await expect(pt.deactivateDialog.locator('.ant-form-item-explain-error')).toHaveText('Please enter a reason for deactivation');
    await pt.deactivateDialog.locator('#reason').fill('Autotest: deactivate');
    await pt.deactivateDialog.getByRole('button', { name: 'Yes, Deactivate' }).click();
    await expect(pt.deactivateDialog).toBeHidden({ timeout: 15000 });

    await pt.goto();
    await pt.searchFor(p.email!);
    await expect(pt.row(editedName)).toHaveCount(0);
    await pt.setStatus('Inactive');
    await expect(pt.row(editedName)).toHaveCount(1);
    await expect(pt.row(editedName)).toContainText(/inactive/i);
  });

  test('PT-032 future appointment of an inactive patient (records what happens)', async ({ page }) => {
    // Requirements don't say whether it is cancelled or kept; the status is written to the report
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.searchFor(tag);
    await expect(ap.row(tag)).toHaveCount(1);
    const status = (await ap.row(tag).innerText()).match(/scheduled|confirmed|cancelled|completed|no.?show/i)?.[0] ?? 'unknown';
    test.info().annotations.push({ type: 'PT-032', description: `appointment status after deactivation: ${status}` });
  });

  test('PT-031 inactive patient cannot be picked for a new appointment', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.selectWrapper(ap.form.patient).click();
    await ap.form.patient.fill(edited);
    await page.waitForTimeout(1500);
    const options = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last().locator('.ant-select-item-option');
    await expect(options.filter({ hasText: editedName })).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('PT-034 reactivate via Data Management → Status', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.setStatus('Inactive');
    await pt.searchFor(p.email!);
    await pt.open(editedName);
    const d = pt.details;
    await d.getByRole('button', { name: 'Edit patient data' }).click();
    await chooseOption(page, d.locator('.ant-form-item').filter({ hasText: 'Status' }).locator('.ant-select'), /^Active$/);
    await d.locator('#reason').fill('Autotest: reactivate');
    await d.getByRole('button', { name: 'Save Changes' }).click();
    await expect(d.getByRole('button', { name: 'Save Changes' })).toBeHidden({ timeout: 15000 });

    await pt.goto();
    await pt.searchFor(p.email!);
    await expect(pt.row(editedName)).toHaveCount(1);
    await expect(pt.row(editedName)).toContainText(/active/i);
  });

  test('PT-007 cancelled appointment is not shown as Next Appointment', async ({ page }) => {
    await new AppointmentsPage(page).cancelOpen(tag, tag);
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.searchFor(p.email!);
    await expect(pt.row(editedName)).not.toContainText(slot);
  });

  test('PT-037 create, edit and deactivate of the patient are in the Audit log', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('tab', { name: 'Audit log' }).click();
    const rows = page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row');
    await expect(rows.first()).toBeVisible();
    // Patient entries have no object type label (appointments show "Appointment"), only the patient name
    const patientRows = rows.filter({ hasText: new RegExp(`${edited}|${p.firstName}`) }).filter({ hasNotText: 'Appointment' });
    await expect(patientRows.filter({ hasText: /create/i }).first()).toBeVisible();
    await expect(patientRows.filter({ hasText: /update|deactivat/i }).first()).toBeVisible();
  });
  // Last in the serial block: a failure here must not skip the other steps
  test('PT-020 same name + DOB as an existing patient: duplicate warning or prevention', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.addButton.click();
    await pt.form.fill({ ...p, firstName: edited, phone: '2015550149', email: `at3.${key}`, memberId: '', carrier: '', plan: '' });
    await pt.form.notificationsOff();
    await pt.form.submit.click();
    // Either the form stays open with a message, or a warning pops up
    const warning = page.locator('.ant-message, .ant-notification, .ant-modal-confirm, .ant-form-item-explain-error')
      .filter({ hasText: /duplicate|already exists|same/i });
    await expect(warning.first()).toBeVisible({ timeout: 8000 });
  });

});
