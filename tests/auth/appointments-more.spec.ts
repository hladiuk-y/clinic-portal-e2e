import { test, expect, type Page } from '@playwright/test';
import { AppointmentsPage } from '../../src/pages/AppointmentsPage';
import { creds } from '../../src/fixtures/env';
import { ensureTestPatient, runTag, TEST_PATIENT } from '../../src/fixtures/testData';

// Checklist tab "Appointments", part 2: filters, form details, participants, reschedule, repeats.
// Data is created only for the test patient (notifications off) and cancelled at the end.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

const usDate = (s: string) => s.match(/(\d{2})\/(\d{2})\/(\d{4})/)!; // [all, MM, DD, YYYY]
const dayMs = (s: string) => { const m = usDate(s); return Date.UTC(+m[3], +m[1] - 1, +m[2]); };

async function cancelOpenOf(ap: AppointmentsPage, tag: string) {
  await ap.cancelOpen(tag, tag);
}
async function confirmCancel(page: Page, reason?: string) {
  await new AppointmentsPage(page).confirmCancel(reason);
}

type NewAppt = { notes: string; status?: 'confirmed'; preset?: string; count?: number; participant?: RegExp; doubleClick?: boolean };
async function createAppointment(ap: AppointmentsPage, o: NewAppt) {
  const f = ap.form;
  await ap.goto('List');
  await ap.addButton.click();
  await f.choose(f.patient, TEST_PATIENT.fullName, TEST_PATIENT.firstName);
  await f.choose(f.provider, /Alice Brown/);
  const slot = await f.pickFirstFreeSlot();
  if (o.status) await f.choose(f.status, /confirmed/i);
  if (o.preset) {
    await f.choose(f.repeat, o.preset);
    if (o.count) await ap.page.locator('[id$="Form_recurrence_count"]').fill(String(o.count));
  }
  if (o.participant) {
    await f.dialog.getByRole('button', { name: 'Add participant' }).click();
    await f.choose(ap.page.locator('[id$="Form_additionalStaff_0_userId"]'), o.participant);
  }
  await f.notes.fill(o.notes);
  if (o.doubleClick) await f.submit.dblclick();
  else await f.submit.click();
  // If the form stays open, report what the app said (toast or field error) instead of a bare timeout
  // Toasts disappear after a few seconds, so read them early
  await ap.page.waitForTimeout(2500);
  const toasts = await ap.page.locator('.ant-message-notice, .ant-notification-notice').allInnerTexts();
  const closed = await f.dialog.waitFor({ state: 'hidden', timeout: 20000 }).then(() => true, () => false);
  if (!closed) {
    const said = [...toasts, ...(await f.errors.allInnerTexts())].join(' | ');
    throw new Error(`Appointment form did not close. App said: ${said || '(nothing visible)'}`);
  }
  // notes are searchable, so search by the unique tag (the test patient has many old visits)
  await ap.searchFor(o.notes);
  return slot;
}

test.describe('Filters', () => {
  test('AP-015 / AP-007 Status column filter shows only that status', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const th = ap.headerCells.filter({ hasText: 'Status' });
    await th.locator('.ant-table-filter-trigger').click();
    const menu = page.locator('.ant-table-filter-dropdown:visible').last();
    await menu.getByText(/^cancelled$/i).click();
    await menu.getByRole('button', { name: /OK/ }).click();
    await page.waitForTimeout(1000);
    // a series row shows "N visits" in Status; its visits carry the status
    const statuses = (await ap.rows.locator('td:nth-child(7)').allInnerTexts()).filter((t) => !/\d+ visits/i.test(t));
    expect(statuses.length).toBeGreaterThan(0);
    for (const s of statuses) expect(s.trim().toLowerCase()).toBe('cancelled');
  });

  test('AP-012 Date & Time range filter keeps rows inside the range', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const day = (await ap.rows.first().locator('td:nth-child(5)').innerText()).trim().slice(0, 10); // MM/DD/YYYY
    const range = page.locator('.ant-picker-range').first();
    await range.locator('input').first().click();
    await range.locator('input').first().fill(day);
    await page.keyboard.press('Enter');
    await range.locator('input').nth(1).fill(day);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    const dates = await ap.rows.locator('td:nth-child(5)').allInnerTexts();
    expect(dates.length).toBeGreaterThan(0);
    for (const d of dates) expect(d.trim().startsWith(day), `${d} is on ${day}`).toBe(true);
  });

  test('AP-006 Month view: Primary provider filter shows only that provider', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('Month');
    const filter = page.locator('.ant-select').filter({ hasText: 'Primary provider' }).first();
    await filter.click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: 'Alice Brown' }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    const events = page.getByText(/^\d{1,2}:\d{2} (AM|PM) - .+ - .+\)/);
    const n = await events.count();
    test.skip(n === 0, 'no appointments of this provider this month');
    for (const t of await events.allInnerTexts()) expect(t).toContain('Alice Brown');
  });

  test('AP-008 recurring label uses the app date format (MM/DD/YYYY)', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('Month');
    const label = page.getByText(/· Every .* until /).first();
    test.skip(!(await label.count()), 'no recurring appointment with an end date this month');
    await expect(label).toHaveText(/until \d{2}\/\d{2}\/\d{4}/);
  });
});

test.describe('Form details', () => {
  test('AP-023 patient search in the form by name', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ensureTestPatient(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.selectWrapper(ap.form.patient).click();
    await ap.form.patient.fill(TEST_PATIENT.lastName);
    const options = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');
    await expect(options.filter({ hasText: TEST_PATIENT.fullName })).toBeVisible();
    for (const t of await options.allInnerTexts()) expect(t.toLowerCase()).toContain(TEST_PATIENT.lastName.toLowerCase());
  });

  test('AP-024 New Patient opens the patient form from the appointment form', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.dialog.getByRole('button', { name: 'New Patient' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Add New Patient' });
    await expect(d).toBeVisible();
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
    await expect(ap.form.dialog).toBeVisible();
  });

  test('AP-034 primary provider is not offered as an additional participant', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.provider, /Alice Brown/);
    await ap.form.pickFirstFreeSlot();
    await ap.form.dialog.getByRole('button', { name: 'Add participant' }).click();
    const opts = await ap.form.options(page.locator('[id$="Form_additionalStaff_0_userId"]'));
    expect(opts.length).toBeGreaterThan(0);
    expect(opts.join('|')).not.toContain('Alice Brown');
  });

  test('AP-071 View and Edit buttons have accessible names', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    const row = ap.rows.first();
    await expect(row.getByRole('button', { name: /view/i })).toHaveCount(1);
    await expect(row.getByRole('button', { name: /edit/i })).toHaveCount(1);
  });
});

test.describe.serial('Participants, reschedule, edit (test patient only)', () => {
  const tag = runTag();
  let slot = '';
  let page: Page;
  let ap: AppointmentsPage;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    page = await browser.newPage({ storageState: '.auth/admin.json' });
    ap = new AppointmentsPage(page);
    await ensureTestPatient(page);
    await cancelOpenOf(ap, TEST_PATIENT.fullName);
  });
  test.afterAll(async () => {
    test.setTimeout(120_000);
    await cancelOpenOf(ap, tag).catch(() => {});
    await page.close();
  });

  test('AP-032 / AP-033 / AP-038 create Confirmed with a participant, double-click saves once', async () => {
    test.setTimeout(120_000);
    slot = await createAppointment(ap, { notes: tag, status: 'confirmed', participant: /Emma Clark/, doubleClick: true });
    const row = ap.row(tag);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/confirmed/i);
    await expect(row.locator('td:nth-child(8)')).toContainText('Emma Clark');
  });

  test('AP-028 provider busy time is not offered again', async () => {
    const m = usDate(slot);
    const time = slot.match(/(\d{1,2}):(\d{2}) (AM|PM)/)!;
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.provider, /Alice Brown/);
    await ap.form.dateTime.click();
    const picker = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').last();
    await page.waitForTimeout(1500);
    // go to the month of the slot
    for (let i = 0; i < 3 && !(await picker.locator(`td[title="${m[3]}-${m[1]}-${m[2]}"].ant-picker-cell-in-view`).count()); i++)
      await picker.locator('.ant-picker-header-next-btn').click();
    await picker.locator(`td[title="${m[3]}-${m[1]}-${m[2]}"] .ant-picker-cell-inner`).click();
    const hour = picker.locator('.ant-picker-time-panel-column[data-type="hour"] li:not(.ant-picker-time-panel-cell-disabled)')
      .filter({ hasText: new RegExp(`^${time[1].padStart(2, '0')}$`) });
    test.skip(!(await hour.count()), 'the whole hour is busy now');
    await hour.click();
    const minutes = await picker.locator('.ant-picker-time-panel-column[data-type="minute"] li:not(.ant-picker-time-panel-cell-disabled)').allInnerTexts();
    expect(minutes.map((x) => x.trim())).not.toContain(time[2]);
  });

  test('AP-048 View Patient opens the patient', async () => {
    await ap.goto('List');
    await ap.searchFor(tag);
    await ap.rowAction(ap.row(tag), 'view').click();
    // View Patient opens "Patient Details" on top of the appointment details
    await ap.details.getByRole('button', { name: 'View Patient' }).click();
    const patient = page.getByRole('dialog').filter({ hasText: 'Patient Details' });
    await expect(patient).toBeVisible();
    await expect(patient).toContainText(TEST_PATIENT.fullName);
    await expect(patient).toContainText(TEST_PATIENT.dob);
  });

  test('AP-051 / AP-050 edit: cleared date is required; notes change is saved', async () => {
    await ap.goto('List');
    await ap.searchFor(tag);
    await ap.rowAction(ap.row(tag), 'edit').click();
    const f = ap.form;
    await f.dateTime.hover();
    await f.dialog.locator('.ant-picker-clear').first().click();
    await f.dialog.getByRole('textbox', { name: /Reason for Update/ }).fill('autotest');
    await f.submit.click();
    await expect(f.errors.filter({ hasText: /date and time/i })).toBeVisible();
    await f.cancel.click();
    await expect(f.dialog).toBeHidden();

    await ap.rowAction(ap.row(tag), 'edit').click();
    await f.notes.fill(`${tag} edited`);
    await f.dialog.getByRole('textbox', { name: /Reason for Update/ }).fill('autotest: notes');
    await f.submit.click();
    await expect(f.dialog).toBeHidden({ timeout: 15000 });
    await expect(ap.row(tag)).toContainText(`${tag} edited`);
  });

  test('AP-053 statuses offered when editing a visit (records the list)', async () => {
    await ap.rowAction(ap.row(tag), 'edit').click();
    const f = ap.form;
    await expect(f.dialog).toBeVisible();
    const statuses = await f.options(f.status);
    test.info().annotations.push({ type: 'AP-053', description: `edit offers: ${statuses.join(', ')}` });
    expect(statuses.map((s) => s.toLowerCase())).toEqual(expect.arrayContaining(['scheduled', 'confirmed']));
    await f.cancel.click();
    await expect(f.dialog).toBeHidden();
  });

  test('AP-055 reschedule: past days cannot be picked', async () => {
    await ap.rowAction(ap.row(tag), 'view').click();
    await ap.details.getByRole('button', { name: 'Reschedule' }).click();
    const f = ap.form;
    await expect(f.dialog).toBeVisible();
    await f.dateTime.click();
    const picker = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').last();
    const y = new Date(Date.now() - 864e5);
    const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    const cell = picker.locator(`td[title="${iso}"]`);
    if (await cell.count()) await expect(cell.first()).toHaveClass(/ant-picker-cell-disabled/);
    await page.keyboard.press('Escape');
    await f.cancel.click();
    await expect(f.dialog).toBeHidden();
    const close = ap.details.getByRole('button', { name: 'Close' }).last();
    if (await close.isVisible()) await close.click();
  });

  test('AP-054 reschedule moves the visit and keeps participants and duration', async () => {
    test.setTimeout(90_000);
    const row = ap.row(tag);
    const before = await row.innerText();
    await ap.rowAction(row, 'view').click();
    await ap.details.getByRole('button', { name: 'Reschedule' }).click();
    const f = ap.form;
    await expect(f.dialog).toBeVisible();
    const newSlot = await f.pickFirstFreeSlot();
    expect(newSlot).not.toBe(slot);
    await f.dialog.getByRole('textbox', { name: /Reason for Update/ }).fill('autotest: reschedule');
    await f.submit.click();
    await expect(f.dialog).toBeHidden({ timeout: 15000 });
    await expect(row).toContainText(newSlot);
    await expect(row.locator('td:nth-child(8)')).toContainText('Emma Clark');
    const dur = before.match(/\d+ min/)![0];
    await expect(row).toContainText(dur);
  });
});

// Each preset: 2 occurrences only, then cancelled
const PRESETS = [
  { id: 'AP-039', preset: 'Daily', minDays: 1 },
  { id: 'AP-040', preset: 'Weekly', minDays: 7 },
  { id: 'AP-043', preset: 'Every weekday (Monday to Friday)', minDays: 1 },
  { id: 'AP-041', preset: 'Monthly', minDays: 28 },
  { id: 'AP-042', preset: 'Annually', minDays: 365 },
];
test.describe.serial('Repeat (test patient only, 2 occurrences)', () => {
  let page: Page;
  let ap: AppointmentsPage;
  const tags: string[] = [];

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ storageState: '.auth/admin.json' });
    ap = new AppointmentsPage(page);
    await ensureTestPatient(page);
  });
  test.afterAll(async () => {
    test.setTimeout(180_000);
    for (const t of tags) await cancelOpenOf(ap, t).catch(() => {});
    await page.close();
  });

  for (const p of PRESETS) {
    test(`${p.id} Repeat = ${p.preset}, ends after 2: two occurrences at the right distance`, async () => {
      test.setTimeout(120_000);
      const tag = `${runTag()}-${p.id}`;
      tags.push(tag);
      try {
        await createAppointment(ap, { notes: tag, preset: p.preset, count: 2 });
      } catch (e) {
        // The provider doesn't work on the next day: the app refuses the whole series and names the date.
        // That's accepted here; whether the series should skip such days instead is an open question.
        const msg = String(e);
        expect(msg, 'refusal must name the unavailable date').toMatch(/unavailable on \d{2}\/\d{2}\/\d{4}/);
        test.info().annotations.push({ type: 'series refused', description: msg });
        await ap.form.cancel.click();
        return;
      }
      // A series is one parent row ("2 visits", capitalized by CSS); its visits show after expanding it
      const parent = ap.rows.filter({ hasText: /2 visits/i }).first();
      await expect(parent).toBeVisible({ timeout: 10000 });
      await ap.expandAll();
      const rows = ap.visitRows.filter({ hasText: tag });
      await expect(rows).toHaveCount(2, { timeout: 10000 });
      const days = (await rows.allInnerTexts()).map(dayMs).sort();
      const diff = (days[1] - days[0]) / 86400000;
      expect(diff).toBeGreaterThanOrEqual(p.minDays);
      if (p.preset === 'Weekly') expect(diff).toBe(7);
      if (p.preset === 'Monthly') expect(diff).toBeLessThanOrEqual(31);
      if (p.preset === 'Annually') {
        expect(diff).toBeLessThanOrEqual(366);
        expect(new Date(days[1]).getUTCMonth()).toBe(new Date(days[0]).getUTCMonth());
      }
      if (p.preset.startsWith('Every weekday'))
        for (const d of days) expect([0, 6]).not.toContain(new Date(d).getUTCDay());
      await expect(parent).toContainText(/2 times/);
    });
  }

  test('AP-046 cancelling one occurrence leaves the other', async () => {
    const weekly = tags.find((t) => t.endsWith('AP-040'));
    test.skip(!weekly, 'weekly series was not created');
    await ap.goto('List');
    await ap.searchFor(weekly!);
    await ap.expandAll();
    const rows = ap.visitRows.filter({ hasText: weekly! });
    await ap.rowAction(rows.first(), 'cancel').click();
    await confirmCancel(page, 'autotest: one occurrence');
    await page.waitForTimeout(1500);
    await ap.expandAll();
    await expect(rows.filter({ hasText: /cancelled/i })).toHaveCount(1, { timeout: 15000 });
    await expect(rows.filter({ hasText: /scheduled/i })).toHaveCount(1);
  });
});
