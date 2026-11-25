import { test, expect, type Page } from '@playwright/test';
import { RemindersPage, REMINDER_COLUMNS, STATUS_TABS } from '../../src/pages/RemindersPage';
import { AppointmentsPage } from '../../src/pages/AppointmentsPage';
import { PatientsPage } from '../../src/pages/PatientsPage';
import { creds } from '../../src/fixtures/env';
import { ensureTestPatient, TEST_PATIENT } from '../../src/fixtures/testData';

// Checklist tab "Reminders" (RM-xxx). Runs as a logged-in Admin.
// Read-only checks use the existing list. The lifecycle block creates its own patient with notifications ON
// (fictional 555-01xx phone, @example.com email), so nothing reaches a real person; every reminder it makes
// is cancelled, its appointment is cancelled and the patient is deactivated at the end.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

const mdY = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
const parseUs = (s: string) => {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2}):(\d{2}) (AM|PM)/);
  if (!m) return NaN;
  let h = Number(m[4]) % 12;
  if (m[6] === 'PM') h += 12;
  return new Date(+m[3], +m[1] - 1, +m[2], h, +m[5]).getTime();
};

test.describe('List', () => {
  test.beforeEach(async ({ page }) => {
    await new RemindersPage(page).goto();
  });

  test('RM-001 each status counter matches the number of reminders in that tab', async ({ page }) => {
    const rm = new RemindersPage(page);
    for (const s of STATUS_TABS) {
      const n = await rm.counterValue(s);
      await rm.counter(s).click();
      await page.waitForTimeout(1500);
      if (n === 0) await expect(rm.rows).toHaveCount(0);
      else expect(await rm.totalValue(), s).toBe(n);
    }
  });

  test('RM-002 list has the expected columns', async ({ page }) => {
    await expect(new RemindersPage(page).headerCells).toHaveText(REMINDER_COLUMNS);
  });

  test('RM-003 search by patient first name and by full name', async ({ page }) => {
    const rm = new RemindersPage(page);
    await expect(rm.rows.first()).toBeVisible();
    const name = (await rm.column('Patient'))[0].split('\n').map((s) => s.trim()).filter(Boolean).pop()!;
    for (const q of [name.split(' ')[0], name]) {
      await rm.searchFor(q);
      const patients = await rm.column('Patient');
      expect(patients.length, `search "${q}"`).toBeGreaterThan(0);
      for (const p of patients) expect(p).toContain(q);
    }
  });

  test('RM-004 channel filter shows only that channel', async ({ page }) => {
    const rm = new RemindersPage(page);
    for (const ch of ['SMS', 'Voice', 'Email']) {
      await rm.choose(/^(All channels|SMS|Voice|Email)$/, ch);
      for (const c of await rm.column('Channel')) expect(c, ch).toBe(ch);
    }
  });

  test('RM-005 sort by Scheduled newest / oldest', async ({ page }) => {
    const rm = new RemindersPage(page);
    const times = async () => (await rm.column('Scheduled At')).map(parseUs).filter((t) => !Number.isNaN(t));
    const newest = await times();
    expect(newest).toEqual([...newest].sort((a, b) => b - a));
    await rm.choose(/^Scheduled \((newest|oldest)\)$/, 'Scheduled (oldest)');
    const oldest = await times();
    expect(oldest).toEqual([...oldest].sort((a, b) => a - b));
  });

  test('RM-006 template channel matches the reminder channel', async ({ page }) => {
    const rm = new RemindersPage(page);
    const bad: string[] = [];
    for (const s of ['Scheduled', 'Sent'] as const) {
      await rm.counter(s).click();
      await page.waitForTimeout(1500);
      const templates = await rm.column('Reminder');
      const channels = await rm.column('Channel');
      templates.forEach((t, i) => {
        const tch = t.match(/\((SMS|Email|Voice)\)|Voice Call/)?.[0];
        if (!tch) return;
        const expected = tch.includes('Voice') ? 'Voice' : tch.replace(/[()]/g, '');
        if (channels[i] !== expected) bad.push(`${s}: "${t.split('\n')[0]}" sent by ${channels[i]}`);
      });
    }
    expect(bad, 'templates of another channel').toEqual([]);
  });

  test('RM-007 Scheduled At is shown in the clinic format (MM/DD/YYYY h:mm AM/PM)', async ({ page }) => {
    const rm = new RemindersPage(page);
    for (const t of await rm.column('Scheduled At')) expect(t).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{1,2}:\d{2} (AM|PM)$/);
  });
});

test.describe('Create Reminder form', () => {
  test.beforeEach(async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.goto();
    await rm.addButton.click();
    await expect(rm.form).toBeVisible();
  });

  test('RM-008 form has Patient, Channel, Appointment, Reason, Message Type, Schedule', async ({ page }) => {
    const f = new RemindersPage(page).form;
    for (const t of ['Patient', 'Channel', 'Appointment (Optional)', 'Reason', 'Message Type', 'Schedule']) {
      // Required labels start with "* "
      await expect(f.getByText(new RegExp(`^(\\*\\s*)?${t.replace(/[()]/g, '\\$&')}$`)).first(), t).toBeVisible();
    }
    const rm = new RemindersPage(page);
    for (const o of ['SMS', 'Phone', 'Email', 'Use Template', 'Custom Message', 'Send Now', 'Schedule for later']) {
      await expect(rm.option(o)).toBeVisible();
    }
  });

  test('RM-009 empty form: Patient, Reason and Template are required', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.submit.click();
    await expect(rm.errors).toContainText(['Please select a patient', 'Please enter a reason', 'Please select a template']);
  });

  test('RM-010 Channel and Appointment are disabled until a patient is selected', async ({ page }) => {
    const rm = new RemindersPage(page);
    await expect(rm.formSelect(1)).toHaveClass(/ant-select-disabled/);
    for (const ch of ['SMS', 'Phone', 'Email'] as const) await expect(rm.channel(ch)).toHaveClass(/disabled/);
  });

  test('RM-011 patient with all notifications off: channels unavailable with a correct message', async ({ page }) => {
    const rm = new RemindersPage(page);
    await ensureTestPatient(page); // notifications off, has a phone
    await rm.goto();
    await rm.addButton.click();
    await rm.pickPatient(TEST_PATIENT.fullName);
    for (const ch of ['SMS', 'Phone', 'Email'] as const) await expect(rm.channel(ch)).toHaveClass(/disabled/);
    // The patient has a phone, so "no phone number" is the wrong reason
    await expect(rm.form).not.toContainText('Patient has no phone number');
  });

  test('RM-012 appointment variables appear only with an appointment selected', async ({ page }) => {
    const rm = new RemindersPage(page);
    await ensureTestPatient(page);
    await rm.goto();
    await rm.addButton.click();
    await rm.pickPatient(TEST_PATIENT.fullName);
    await rm.option('Custom Message').click();
    await expect(rm.variables).toHaveText(['{{patientName}}']);
    await rm.formSelect(1).click();
    const opt = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').first();
    test.skip(!(await opt.count()), 'test patient has no upcoming appointment');
    await opt.click();
    for (const v of ['{{patientName}}', '{{staffList}}', '{{dateTime}}', '{{publicLink}}']) await expect(rm.variables.filter({ hasText: v })).toHaveCount(1);
  });

  test('RM-012 appointment list offers only upcoming non-cancelled visits of the patient', async ({ page }) => {
    const rm = new RemindersPage(page);
    await ensureTestPatient(page);
    await rm.goto();
    await rm.addButton.click();
    await rm.pickPatient(TEST_PATIENT.fullName);
    await rm.formSelect(1).click();
    const opts = await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').allInnerTexts();
    for (const o of opts) {
      expect(o).toContain(TEST_PATIENT.fullName);
      expect(parseUs(o.replace(' ·', ''))).toBeGreaterThan(Date.now());
    }
  });

  test('RM-017 Custom Message with empty text is refused', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.option('Custom Message').click();
    await rm.submit.click();
    await expect(rm.errors.filter({ hasText: 'Please enter message text' })).toHaveCount(1);
  });

  test('RM-020 Schedule for later: past dates cannot be picked', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.option('Schedule for later').click();
    await rm.form.locator('#scheduledDate').click();
    const picker = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').last();
    const y = new Date(Date.now() - 864e5);
    const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    const cell = picker.locator(`td[title="${iso}"]`);
    if (await cell.count()) await expect(cell.first()).toHaveClass(/ant-picker-cell-disabled/);
    const today = new Date();
    const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await expect(picker.locator(`td[title="${isoToday}"]`).first()).not.toHaveClass(/ant-picker-cell-disabled/);
  });
});

// Searches by one word: search by full name finds nothing (see RM-003)
async function remindersOf(page: Page, name: string) {
  const rm = new RemindersPage(page);
  await rm.goto();
  await rm.searchFor(name);
  const out: { template: string; channel: string; status: string; at: number; reason: string }[] = [];
  for (const s of STATUS_TABS) {
    if ((await rm.counterValue(s)) === 0) continue;
    await rm.counter(s).click();
    await page.waitForTimeout(1200);
    const [t, c, st, at, r] = await Promise.all(['Reminder', 'Channel', 'Status', 'Scheduled At', 'Reason'].map((col) => rm.column(col)));
    t.forEach((_, i) => out.push({ template: t[i].split('\n')[0], channel: c[i], status: st[i], at: parseUs(at[i]), reason: r[i] }));
  }
  return out;
}

test.describe.serial('Reminder lifecycle (own patient with notifications on)', () => {
  test.describe.configure({ timeout: 180_000 });
  const ts = Date.now();
  const letters = String(ts).slice(-6).split('').map((d) => 'abcdefghij'[+d]).join('');
  const patient = {
    firstName: 'Remi',
    lastName: `Tester${letters[0].toUpperCase()}${letters.slice(1)}`,
    dob: '05/05/1985',
    phone: `20155501${50 + (ts % 50)}`,
    email: `at.rm.${ts}@example.com`,
  };
  const fullName = `${patient.firstName} ${patient.lastName}`;
  const tag = `AT-RM-${ts}`;
  let slot = '';

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage({ storageState: '.auth/admin.json' });
    try {
      // Cancel whatever is still scheduled for this patient, the appointment, then deactivate the patient
      const rm = new RemindersPage(page);
      await rm.goto();
      await rm.searchFor(patient.lastName); // full-name search finds nothing (RM-003)
      await rm.counter('Scheduled').click();
      await page.waitForTimeout(1200);
      for (let i = 0; i < 15 && (await rm.rows.count()); i++) {
        await rm.rows.first().getByRole('button', { name: 'Cancel reminder' }).click();
        await rm.cancelDialog.getByRole('button', { name: 'Cancel reminder' }).click();
        await page.waitForTimeout(1500);
      }
      await new AppointmentsPage(page).cancelOpen(tag, tag);
      const pt = new PatientsPage(page);
      await pt.goto();
      await pt.searchFor(patient.email);
      if (await pt.rows.count()) await pt.deactivate(fullName, 'Autotest: cleanup');
    } finally {
      await page.close();
    }
  });

  test('setup: patient with notifications on', async ({ page }) => {
    const pt = new PatientsPage(page);
    await pt.goto();
    await pt.create(patient, false);
    await pt.searchFor(patient.email);
    await expect(pt.row(fullName)).toHaveCount(1);
  });

  test('RM-019 scheduled custom reminder with reason "Lab Results Ready"', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.goto();
    await rm.addButton.click();
    await rm.pickPatient(fullName);
    await expect(rm.channel('SMS')).not.toHaveClass(/disabled/);
    await rm.channel('SMS').click();
    await rm.form.locator('#reason').fill('Lab Results Ready');
    await rm.option('Custom Message').click();
    await rm.form.locator('#create-reminder-override-text').fill(`Hello {{patientName}}, your lab results are ready. ${tag}`);
    await rm.option('Schedule for later').click();
    const later = new Date(Date.now() + 30 * 864e5);
    await rm.form.locator('#scheduledDate').fill(mdY(later));
    await page.keyboard.press('Enter');
    await rm.form.locator('#scheduledTime').click();
    await rm.form.locator('#scheduledTime').fill('10:00 AM');
    await page.keyboard.press('Enter');
    await rm.submit.click();
    await expect(rm.form).toBeHidden({ timeout: 15000 });

    // The manual reminder shows as "Manual reminder" in the Reminder column
    const mine = (await remindersOf(page, patient.lastName)).filter((r) => r.template.includes('Manual'));
    expect(mine).toHaveLength(1);
    expect(mine[0].status).toMatch(/scheduled/i);
    test.info().annotations.push({ type: 'RM-022', description: `Reason column: "${mine[0].reason}"` });
    expect(mine[0].channel).toBe('SMS');
    expect(new Date(mine[0].at).getDate()).toBe(later.getDate());
  });

  test('RM-036 cancel a scheduled reminder', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.goto();
    await rm.searchFor(patient.lastName);
    const row = rm.rows.filter({ hasText: 'Manual reminder' });
    await row.getByRole('button', { name: 'Cancel reminder' }).click();
    await expect(rm.cancelDialog).toContainText(fullName);
    await rm.cancelDialog.getByRole('button', { name: 'Cancel reminder' }).click();
    await expect(rm.cancelDialog).toBeHidden();
    const mine = (await remindersOf(page, patient.lastName)).filter((r) => r.template.includes('Manual'));
    expect(mine.map((r) => r.status.toLowerCase())).toEqual(['cancelled']);
  });

  test('RM-023 RM-025 RM-026 appointment creates automatic reminders: before the visit, within 7 AM–8 PM, no duplicates', async ({ page }) => {
    const ap = new AppointmentsPage(page);
    await ap.goto('List');
    await ap.addButton.click();
    await ap.form.choose(ap.form.patient, fullName, patient.firstName);
    await ap.form.choose(ap.form.provider, /Doctor/);
    slot = await ap.form.pickFirstFreeSlot();
    await ap.form.notes.fill(tag);
    await ap.form.submit.click();
    await expect(ap.form.dialog).toBeHidden({ timeout: 15000 });
    await page.waitForTimeout(3000);

    const visit = parseUs(slot);
    const auto = (await remindersOf(page, patient.lastName)).filter((r) => !r.template.includes('Manual'));
    test.info().annotations.push({ type: 'RM-023', description: auto.map((r) => `${r.template} / ${r.channel} / ${new Date(r.at).toString()}`).join('; ') });
    expect(auto.length, 'automatic reminders for the new appointment').toBeGreaterThan(0);
    for (const r of auto) {
      expect(r.at, `${r.template} is before the visit`).toBeLessThan(visit);
      const h = new Date(r.at).getHours() + new Date(r.at).getMinutes() / 60;
      expect(h >= 7 && h <= 20, `${r.template} at ${new Date(r.at).toTimeString()} is within 7 AM–8 PM`).toBe(true);
    }
    const keys = auto.map((r) => `${r.template}|${r.channel}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i), 'duplicate reminders').toEqual([]);
  });

  test('RM-037 cancelling the appointment cancels its pending reminders', async ({ page }) => {
    await new AppointmentsPage(page).cancelOpen(tag, tag);
    await page.waitForTimeout(3000);
    const auto = (await remindersOf(page, patient.lastName)).filter((r) => !r.template.includes('Manual'));
    const pending = auto.filter((r) => /scheduled|processing/i.test(r.status));
    expect(pending, 'reminders still pending after the appointment was cancelled').toEqual([]);
  });

  test('RM-039 creating and cancelling reminders is in the Audit log', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('tab', { name: 'Audit log' }).click();
    const rows = page.locator('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row');
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasText: /reminder/i }).filter({ hasText: patient.firstName }).first()).toBeVisible();
  });

  // Last: if it fails, the steps above have still run
  test('RM-022 the reason typed in the form is shown in the list', async ({ page }) => {
    const mine = (await remindersOf(page, patient.lastName)).filter((r) => r.template.includes('Manual'));
    expect(mine).toHaveLength(1);
    expect(mine[0].reason).toContain('Lab Results Ready');
  });
});
