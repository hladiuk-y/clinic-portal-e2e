import { test, expect, type Page } from '@playwright/test';
import { AppointmentsPage, LIST_COLUMNS, VIEWS } from '../../src/pages/AppointmentsPage';
import { creds } from '../../src/fixtures/env';
import { ensureTestPatient, runTag, TEST_PATIENT } from '../../src/fixtures/testData';

// Checklist tab "Appointments" (AP-xxx). Runs as a logged-in Admin.
// Tests that create data use only the test patient "Jane Doe" (notifications off, fictional 555 number)
// and cancel what they created.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

const parseUs = (s: string) => {
  // "12/14/2026 7:00 PM" -> Date
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2}):(\d{2}) (AM|PM)/);
  if (!m) return NaN;
  let h = Number(m[4]) % 12;
  if (m[6] === 'PM') h += 12;
  return new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h, Number(m[5])).getTime();
};

async function dateColumn(ap: AppointmentsPage) {
  const idx = LIST_COLUMNS.indexOf('Date & Time') + 1; // +1: expand column before Actions
  const texts = await ap.rows.locator(`td:nth-child(${idx + 1})`).allInnerTexts();
  return texts.map((t) => parseUs(t.trim()));
}

test.describe('Views', () => {
  test('AP-001 Day / Week / Month / List switch and update the URL', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    for (const v of VIEWS) {
      await ap.view(v).click();
      await expect(page).toHaveURL(new RegExp(`view=${v}`));
    }
  });

  test('AP-003 selected view is kept after reload', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('Week');
    await page.reload();
    await expect(page).toHaveURL(/view=Week/);
    await expect(page.getByText(/This week ·/)).toBeVisible();
  });

  // Found on 23.11: header says "Nov 21 - Nov 28" while the grid shows Sun 22 - Sat 28,
  // and Next Week starts on Nov 28 again
  test('AP-002 Week view: header and Previous / Next ranges match the grid', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('Week');
    const current = await page.getByRole('button', { name: /Current Week/ }).innerText();
    const next = await page.getByRole('button', { name: /Next Week/ }).innerText();
    const prev = await page.getByRole('button', { name: /Previous Week/ }).innerText();
    const range = (t: string) => t.replace(/.*Week\s*/s, '').trim(); // "Nov 22 - Nov 28"
    const [curStart, curEnd] = range(current).split(' - ');
    const [nextStart] = range(next).split(' - ');
    const [, prevEnd] = range(prev).split(' - ');
    expect(nextStart, 'next week must start after the current one ends').not.toBe(curEnd);
    expect(prevEnd, 'previous week must end before the current one starts').not.toBe(curStart);
    await expect(page.getByText(/This week ·/)).toContainText(curStart);
  });

  test('AP-002 Previous / Current / Next move the period and Current returns', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('Month');
    const next = page.getByRole('button', { name: /Next Month/ });
    // The button reads "Next Month" + the month it leads to, e.g. "Dec 2026"
    const nextMonth = ((await next.textContent()) ?? '').replace('Next Month', '').trim();
    await expect(page.getByText(/This month ·/)).toBeVisible();
    await next.click();
    await expect(next).not.toContainText(nextMonth);
    await expect(page.getByText(/This month ·/)).toHaveCount(0);
    await page.getByRole('button', { name: /Current Month/ }).click();
    await expect(next).toContainText(nextMonth);
    await expect(page.getByText(/This month ·/)).toBeVisible();
  });
});

test.describe('List', () => {
  test('AP-009 list has all columns', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const headers = (await ap.headerCells.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    expect(headers).toEqual(LIST_COLUMNS);
  });

  test('AP-010 search by part of patient name, any case', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const name = (await ap.rows.first().locator('td').nth(2).innerText()).trim();
    const part = name.split(' ')[0].slice(0, 4).toLowerCase();
    await ap.searchFor(part);
    await expect(ap.rows.first()).toBeVisible();
    for (const t of await ap.rows.locator('td:nth-child(3)').allInnerTexts())
      expect(t.toLowerCase()).toContain(part);
  });

  // Found on 23.11: "Jane" and "Doe" find the appointment, "Jane Doe" finds nothing
  test('AP-010 search by full patient name (first + last)', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const name = (await ap.rows.first().locator('td').nth(2).innerText()).trim();
    expect(name).toContain(' ');
    await ap.searchFor(name);
    // check the Patient column: search also matches other fields (participants, staff)
    const patients = (await ap.rows.locator('td:nth-child(3)').allInnerTexts()).map((t) => t.trim());
    expect(patients, `appointments of ${name}`).toContain(name);
  });

  test('AP-011 search with no match shows empty state', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.searchFor('zzqx-no-such-patient');
    await expect(ap.rows).toHaveCount(0);
    await expect(page.locator('.ant-empty')).toBeVisible();
  });

  test('AP-013 Clear All resets the search', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.searchFor('zzqx-no-such-patient');
    await expect(ap.rows).toHaveCount(0);
    await ap.clearAll.click();
    await expect(ap.search).toHaveValue('');
    await expect(ap.rows.first()).toBeVisible();
  });

  test('AP-014 sort by Date & Time ascending and descending', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const header = ap.headerCells.filter({ hasText: 'Date & Time' });
    for (const dir of ['ascending', 'descending'] as const) {
      for (let i = 0; i < 3 && (await header.getAttribute('aria-sort')) !== dir; i++) {
        await header.click();
        await page.waitForTimeout(1000);
      }
      await expect(header).toHaveAttribute('aria-sort', dir);
      const dates = await dateColumn(ap);
      const sorted = [...dates].sort((a, b) => (dir === 'ascending' ? a - b : b - a));
      expect(dates, `rows sorted ${dir}`).toEqual(sorted);
    }
  });

  test('AP-016 page 2 shows other rows than page 1', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await expect(ap.rows).toHaveCount(10);
    // compare by row id: two different visits can have the same text
    const keys = () => ap.rows.evaluateAll((rs) => rs.map((r) => r.getAttribute('data-row-key')));
    const first = await keys();
    await page.locator('.ant-pagination-item-2').click();
    await page.waitForTimeout(1500);
    const second = await keys();
    expect(second.length).toBeGreaterThan(0);
    expect(second.filter((k) => first.includes(k)), 'rows shown on both pages').toEqual([]);
  });
});

test.describe('Create form', () => {
  test('AP-018 form has all fields; AP-030 status is Scheduled or Confirmed', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    const d = ap.form.dialog;
    for (const label of ['Patient', 'Primary Provider', 'Duration', 'Date & Time', 'Status', 'Repeat', 'Notes'])
      await expect(d.locator('label').filter({ hasText: new RegExp(`^${label}$`) })).toBeVisible();
    await expect(d.getByText(/Additional Participants/)).toBeVisible();
    await expect(d.getByRole('button', { name: 'Add participant' })).toBeVisible();
    expect((await ap.form.options(ap.form.status)).map((s) => s.toLowerCase())).toEqual(['scheduled', 'confirmed']);
    expect(await ap.form.options(ap.form.repeat)).toEqual([
      'Does not repeat', 'Daily', 'Weekly', 'Monthly', 'Annually', 'Every weekday (Monday to Friday)', 'Custom…',
    ]);
  });

  test('AP-019 empty form shows required errors', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.submit.click();
    await expect(ap.form.errors).toHaveText([
      'Please select a patient',
      'Please select a primary provider',
      'Please select the appointment date and time',
    ]);
  });

  test('AP-020 / AP-021 Date & Time waits for provider, Duration waits for date', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await expect(ap.form.dateTime).toBeDisabled();
    await expect(ap.form.dateTime).toHaveAttribute('placeholder', 'Select primary provider first');
    await expect(ap.form.duration).toBeDisabled();
    await ap.form.choose(ap.form.provider, /Doctor/);
    await expect(ap.form.dateTime).toBeEnabled();
    await expect(ap.form.duration).toBeDisabled();
    await ap.form.pickFirstFreeSlot();
    await expect(ap.form.duration).toBeEnabled();
  });

  test('AP-026 past days cannot be picked', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.provider, /Doctor/);
    await ap.form.dateTime.click();
    const picker = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').last();
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const yesterday = new Date(today.getTime() - 86400000);
    if (yesterday.getMonth() === today.getMonth())
      await expect(picker.locator(`td[title="${iso(yesterday)}"]`)).toHaveClass(/ant-picker-cell-disabled/);
  });

  test('AP-035 Notes stop at 500 characters', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.notes.fill('a'.repeat(501));
    expect((await ap.form.notes.inputValue()).length).toBe(500);
    await expect(ap.form.dialog.getByText('500 / 500')).toBeVisible();
  });

  test('AP-037 Cancel closes the form and saves nothing', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const tag = runTag();
    await ap.addButton.click();
    await ap.form.notes.fill(tag);
    await ap.form.cancel.click();
    await expect(ap.form.dialog).toBeHidden();
    await ap.searchFor(tag);
    await expect(ap.rows).toHaveCount(0);
  });
});

// "Cancel Appointment" dialog: required reason + Keep Appointment / Cancel Appointment
function cancelDialog(page: Page) {
  return page.getByRole('dialog').filter({ hasText: 'Are you sure you want to cancel the appointment' });
}

async function confirmCancel(page: Page, reason = 'Autotest cleanup') {
  const d = cancelDialog(page);
  await expect(d).toBeVisible();
  await d.locator('#reason').fill(reason);
  await d.getByRole('button', { name: 'Cancel Appointment', exact: true }).click();
  await expect(d).toBeHidden({ timeout: 15000 });
}

// Cancels Scheduled / Confirmed autotest visits (notes start with "AT-") left by an earlier failed run
async function cancelLeftovers(ap: AppointmentsPage) {
  await ap.cancelOpen('AT-', TEST_PATIENT.fullName);
}

// One appointment goes through create → details → edit → cancel, in order
test.describe.serial('Create, edit, cancel (test patient only)', () => {
  const tag = runTag();
  const notes = `${tag} <b>not bold</b>`;
  let slot = '';
  let page: Page;
  let ap: AppointmentsPage;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ storageState: '.auth/admin.json' });
    ap = new AppointmentsPage(page);
    await ensureTestPatient(page);
    await cancelLeftovers(ap);
  });
  test.afterAll(async () => { await page.close(); });

  test('AP-031 create appointment: appears in List with Scheduled status', async () => {
    test.setTimeout(90_000);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.patient, TEST_PATIENT.fullName, TEST_PATIENT.firstName);
    await ap.form.choose(ap.form.provider, /Doctor/);
    slot = await ap.form.pickFirstFreeSlot();
    await ap.form.notes.fill(notes);
    await ap.form.submit.click();
    await expect(ap.form.dialog).toBeHidden({ timeout: 15000 });
    await ap.searchFor(tag); // notes are searchable; the test patient has many old visits
    const row = ap.row(tag);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/scheduled/i);
    await expect(row).toContainText(slot);
  });

  test('AP-036 Notes with HTML are shown as plain text', async () => {
    await expect(ap.row(tag)).toContainText('<b>not bold</b>');
    await expect(ap.row(tag).locator('b')).toHaveCount(0);
  });

  test('AP-047 Details show the appointment data', async () => {
    await ap.rowAction(ap.row(tag), 'view').click();
    const d = ap.details;
    await expect(d).toBeVisible();
    for (const t of [TEST_PATIENT.fullName, 'Primary Provider', slot, 'Does not repeat', tag, 'Created by', 'Created at'])
      await expect(d).toContainText(t);
    await expect(d).toContainText(/scheduled/i);
    await d.getByRole('button', { name: 'Close' }).last().click(); // AP-049
    await expect(d).toBeHidden();
  });

  test('AP-052 edit status Scheduled → Confirmed', async () => {
    await ap.rowAction(ap.row(tag), 'edit').click();
    await expect(ap.form.dialog).toBeVisible();
    await ap.form.choose(ap.form.status, /confirmed/i);
    // Edit needs a reason (audit log); without it the form shows an error
    await ap.form.submit.click();
    await expect(ap.form.dialog.getByText('Please provide a reason for this update')).toBeVisible();
    await ap.form.dialog.getByRole('textbox', { name: /Reason for Update/ }).fill(`${tag} status changed by autotest`);
    await ap.form.submit.click();
    await expect(ap.form.dialog).toBeHidden({ timeout: 15000 });
    await expect(ap.row(tag)).toContainText(/confirmed/i);
  });

  test('AP-068 Audit log has the created appointment', async () => {
    await page.goto('/settings');
    await page.getByRole('tab', { name: 'Audit log' }).click();
    const firstRows = page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row');
    await expect(firstRows.filter({ hasText: /Appointment/ }).first()).toBeVisible();
  });

  test('AP-056 / AP-057 cancel dialog: Keep changes nothing, reason required, Cancel → Cancelled; AP-058 Cancel button then disabled', async () => {
    await ap.goto('List');
    await ap.searchFor(tag); // notes are searchable; the test patient has many old visits
    const row = ap.row(tag);
    await ap.rowAction(row, 'cancel').click();
    const d = cancelDialog(page);
    await expect(d).toContainText(TEST_PATIENT.fullName);
    await expect(d).toContainText(slot);
    // AP-057: Keep Appointment closes the dialog and changes nothing
    await d.getByRole('button', { name: 'Keep Appointment' }).click();
    await expect(d).toBeHidden();
    await expect(row).toContainText(/confirmed/i);
    // reason is required
    await ap.rowAction(row, 'cancel').click();
    await d.getByRole('button', { name: 'Cancel Appointment', exact: true }).click();
    await expect(d.locator('.ant-form-item-explain-error')).toBeVisible();
    await confirmCancel(page, `${tag} cancelled by autotest`);
    await expect(row).toContainText(/cancelled/i, { timeout: 15000 });
    await expect(ap.rowAction(row, 'cancel')).toBeDisabled();
  });
});
