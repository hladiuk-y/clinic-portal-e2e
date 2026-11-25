import { test, expect, type Page } from '@playwright/test';
import { AppointmentsPage } from '../../src/pages/AppointmentsPage';
import { creds } from '../../src/fixtures/env';
import { ensureTestPatient, runTag, TEST_PATIENT } from '../../src/fixtures/testData';

// Checklist tab "Appointments", part 3: default duration, long notes, same time in every view,
// same patient twice at one time, Custom repeat, editing one visit of a series.
// Data is created only for the test patient (notifications off) and cancelled at the end.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

const usDate = (s: string) => s.match(/(\d{2})\/(\d{2})\/(\d{4})/)!;
const dayMs = (s: string) => { const m = usDate(s); return Date.UTC(+m[3], +m[1] - 1, +m[2]); };

async function create(ap: AppointmentsPage, notes: string, setup?: () => Promise<void>, provider: RegExp = /Alice Brown/) {
  const f = ap.form;
  await ap.goto('List');
  await ap.addButton.click();
  await f.choose(f.patient, TEST_PATIENT.fullName, TEST_PATIENT.firstName);
  await f.choose(f.provider, provider);
  const slot = await f.pickFirstFreeSlot();
  if (setup) await setup();
  await f.notes.fill(notes);
  await f.submit.click();
  await ap.page.waitForTimeout(2500);
  const toasts = await ap.page.locator('.ant-message-notice, .ant-notification-notice').allInnerTexts();
  const closed = await f.dialog.waitFor({ state: 'hidden', timeout: 20000 }).then(() => true, () => false);
  if (!closed) throw new Error(`Appointment form did not close. App said: ${[...toasts, ...(await f.errors.allInnerTexts())].join(' | ') || '(nothing)'}`);
  await ap.searchFor(notes.slice(0, 40));
  return slot;
}

test.describe.serial('Appointments: views, notes, same time, custom repeat (test patient only)', () => {
  let page: Page;
  let ap: AppointmentsPage;
  const tag = runTag();
  const longNotes = `${tag} ${'Long note to check truncation in the list. '.repeat(10)}`.slice(0, 480);
  const tags = [tag, `${tag}-AP-029`, `${tag}-AP-044`];
  let slot = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage({ storageState: '.auth/admin.json' });
    ap = new AppointmentsPage(page);
    await ensureTestPatient(page);
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    for (const t of tags) await ap.cancelOpen(t, t).catch(() => {});
    await page.close();
  });

  test('AP-022 default Duration (records the current value)', async () => {
    await ap.goto('List');
    await ap.addButton.click();
    const value = (await ap.form.duration.locator('xpath=ancestor::div[contains(@class,"ant-select")][1]').innerText()).trim();
    test.info().annotations.push({ type: 'AP-022', description: `default duration: ${value} (bot books 15 min: clarify)` });
    expect(value).toMatch(/^(15|30) minutes$/);
    await ap.form.cancel.click();
  });

  test('AP-017 long Notes are cut in the list and shown in full in Details', async () => {
    test.setTimeout(120_000);
    slot = await create(ap, longNotes);
    const row = ap.row(tag);
    await expect(row).toHaveCount(1);
    const cut = await row.locator('td').evaluateAll((tds, start) => {
      const td = tds.find((t) => (t.textContent || '').includes(start as string));
      if (!td) return null;
      const el = (td.querySelector('.ant-typography, span, div') as HTMLElement) || (td as HTMLElement);
      return { scroll: el.scrollWidth, client: el.clientWidth, overflow: getComputedStyle(td).textOverflow };
    }, tag);
    expect(cut, 'notes cell').not.toBeNull();
    expect(cut!.scroll > cut!.client || cut!.overflow === 'ellipsis', 'notes are cut in the list').toBe(true);
    await ap.rowAction(row, 'view').click();
    await expect(ap.details).toContainText(longNotes.trim());
    await ap.details.getByRole('button', { name: 'Close' }).last().click();
  });

  test('AP-004 the same time in List, Details and the Month calendar', async () => {
    const time = slot.match(/\d{1,2}:\d{2} (AM|PM)/)![0];
    const row = ap.row(tag);
    await expect(row).toContainText(slot);
    await ap.rowAction(row, 'view').click();
    await expect(ap.details).toContainText(slot);
    await ap.details.getByRole('button', { name: 'Close' }).last().click();

    // Month view of the visit's month: a label "<time> - Jane Doe - Alice Brown …" on that day
    await ap.goto('Month');
    const [, mm, , yyyy] = usDate(slot);
    for (let i = 0; i < 3; i++) {
      const head = await page.locator('main').innerText();
      if (head.includes(new Date(+yyyy, +mm - 1, 1).toLocaleString('en-US', { month: 'long' }))) break;
      await page.getByRole('button', { name: /Next/ }).first().click();
      await page.waitForTimeout(1200);
    }
    await expect(page.getByText(new RegExp(`${time.replace(' ', '\\s')} - ${TEST_PATIENT.fullName}`)).first()).toBeVisible();
  });

  test('AP-029 same patient, same time, another provider (records what happens)', async () => {
    test.setTimeout(120_000);
    const f = ap.form;
    await ap.goto('List');
    await ap.addButton.click();
    await f.choose(f.patient, TEST_PATIENT.fullName, TEST_PATIENT.firstName);
    await f.choose(f.provider, /Laura White|Emma Clark/);
    // Type the first visit's date and time; the picker may refuse it if that provider is busy or off then
    await f.dateTime.click();
    await f.dateTime.fill(slot);
    await page.keyboard.press('Enter');
    await f.notes.fill(`${tag}-AP-029`);
    await f.submit.click();
    await page.waitForTimeout(3000);
    const said = (await page.locator('.ant-message-notice, .ant-notification-notice').allInnerTexts()).join(' | ')
      + (await f.errors.allInnerTexts()).join(' | ');
    const created = await f.dialog.isHidden();
    test.info().annotations.push({ type: 'AP-029', description: created ? 'second visit at the same time was created' : `refused: ${said || '(no message)'}` });
    if (!created) await f.cancel.click();
  });

  test('AP-044 Custom repeat: every 2 weeks, ends after 2 → visits 14 days apart', async () => {
    test.setTimeout(150_000);
    const t = `${tag}-AP-044`;
    try {
      await create(ap, t, async () => {
        await ap.form.choose(ap.form.repeat, /^Custom/);
        await page.locator('[id$="Form_recurrence_interval"]').fill('2');
        await ap.form.choose(page.locator('[id$="Form_recurrence_frequency"]'), /^week\(s\)$/);
        await ap.form.choose(page.locator('[id$="Form_recurrence_endType"]'), /^After$/);
        await page.locator('[id$="Form_recurrence_count"]').fill('2');
      });
    } catch (e) {
      const msg = String(e);
      test.info().annotations.push({ type: 'series refused', description: msg });
      expect(msg, 'refusal must name the unavailable date').toMatch(/unavailable on \d{2}\/\d{2}\/\d{4}/);
      await ap.form.cancel.click();
      return;
    }
    await ap.expandAll();
    const rows = ap.visitRows.filter({ hasText: t });
    await expect(rows).toHaveCount(2, { timeout: 10000 });
    const days = (await rows.allInnerTexts()).map(dayMs).sort();
    expect((days[1] - days[0]) / 86400000).toBe(14);
  });

  test('AP-045 edit one visit of a series: "This visit only" changes just that visit', async () => {
    test.setTimeout(120_000);
    const t = `${tag}-AP-044`;
    await ap.goto('List');
    await ap.searchFor(t);
    await ap.expandAll();
    const rows = ap.visitRows.filter({ hasText: t });
    test.skip((await rows.count()) < 2, 'custom series was not created');
    await ap.rowAction(rows.first(), 'edit').click();
    const f = ap.form;
    await expect(f.dialog).toContainText('This visit is part of a series');
    await f.notes.fill(`${t} edited-one`);
    await page.locator('#modifyAppointmentForm_reason').fill('autotest: edit one visit');
    await f.dialog.getByRole('button', { name: 'Save Changes' }).click();
    const scope = page.getByRole('dialog').filter({ hasText: 'Edit series visits' });
    await expect(scope).toBeVisible();
    for (const o of ['This visit only', 'This and following (same staff)', 'All visits with the same staff'])
      await expect(scope.getByText(o)).toBeVisible();
    await scope.getByText('This visit only').click();
    await scope.getByRole('button', { name: 'Apply' }).click();
    await expect(scope).toBeHidden({ timeout: 15000 });
    await expect(f.dialog).toBeHidden({ timeout: 15000 });

    await ap.goto('List');
    await ap.searchFor(t);
    await ap.expandAll();
    await expect(ap.visitRows.filter({ hasText: 'edited-one' })).toHaveCount(1);
    await expect(ap.visitRows.filter({ hasText: t })).toHaveCount(2);
  });
});
