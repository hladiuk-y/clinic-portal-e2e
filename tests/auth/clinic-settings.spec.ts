import { test, expect } from '@playwright/test';
import { ClinicSettingsPage } from '../../src/pages/ClinicSettingsPage';
import { RemindersPage } from '../../src/pages/RemindersPage';
import { creds } from '../../src/fixtures/env';

// Checklist tab "Clinic Settings" (CS-xxx). Runs as a logged-in Admin.
// Settings are shared by everyone on dev, so tests never press Save on General, Events, Flow, Integrations,
// Branding, Widget or Conversation: they check what is shown and the validation before saving, then reload.
// The only write is one test template (Templates tab), deleted at the end.

test.skip(!creds('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env');

test.describe('General', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('General');
  });

  test('CS-001 General has Name, Phone, Bot numbers, Callback locations, Country, Address, Locale, Notification hours', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    for (const t of ['Name', 'Phone', 'Bot phone numbers', 'Callback locations', 'Country', 'Address', 'Time zone',
      'Date format', 'Time format', 'Notification hours', 'Start', 'End']) {
      await expect(cs.pane.getByText(t, { exact: true }).first(), t).toBeVisible();
    }
    await expect(cs.pane.locator('#name')).not.toHaveValue('');
    await expect(cs.pane.locator('#notificationStart')).toHaveValue(/AM|PM|:/);
    await expect(cs.pane.locator('#notificationEnd')).toHaveValue(/AM|PM|:/);
  });

  test('CS-003 City matches the city in Address', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const city = await cs.pane.locator('#city').inputValue();
    const address = await cs.pane.locator('#address').inputValue();
    expect(address, `City "${city}" vs Address "${address}"`).toContain(city);
  });

  test('CS-004 the clinic has a bot phone number shown', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await expect(cs.pane).toContainText('Contact your account manager');
    await expect(cs.pane).not.toContainText('No bot phone numbers assigned');
  });

  test('CS-006 dates and times in the app follow Date format / Time format', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const fmt = (await cs.pane.locator('.ant-form-item').filter({ hasText: 'Date format' }).innerText()).match(/[MDY\/.-]{8,}/)?.[0];
    const twelve = (await cs.pane.locator('.ant-form-item').filter({ hasText: 'Time format' }).innerText()).includes('12');
    test.skip(fmt !== 'MM/DD/YYYY', `check written for MM/DD/YYYY, clinic uses ${fmt}`);
    await page.goto('/appointments?view=List');
    await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible({ timeout: 15000 });
    const cells = await page.locator('.ant-table-tbody tr.ant-table-row td:nth-child(5)').allInnerTexts();
    expect(cells.length).toBeGreaterThan(0);
    // Series rows show a range "start – end"; check single visits only
    for (const c of cells.filter((x) => !x.includes('–'))) expect(c.trim()).toMatch(twelve ? /^\d{2}\/\d{2}\/\d{4} \d{1,2}:\d{2} (AM|PM)$/ : /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });
});

test.describe('Payments', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Payments');
  });

  test('CS-009 Payments shows current plan, overage balance, usage counters and the plans catalog', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    for (const t of ['Current plan', 'Overage balance', 'Voice minutes', 'SMS', 'Basic', 'Pro', 'Enterprise']) {
      await expect(p.getByText(t, { exact: true }).first(), t).toBeVisible();
    }
  });

  test('CS-010 SMS counter has a real allowance (not "N of 0")', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    const text = await p.innerText();
    const sms = text.match(/SMS\s*\n?\s*(\d[\d,]*) of (\d[\d,]*)/);
    expect(sms, 'SMS counter').not.toBeNull();
    expect(sms![2], `SMS ${sms![1]} of ${sms![2]}`).not.toBe('0');
  });

  test('CS-011 renewal date and "through" date are the same', async ({ page }) => {
    const text = await new ClinicSettingsPage(page).pane.innerText();
    const renews = text.match(/renews (\w+ \d{1,2})/)?.[1];
    const through = text.match(/through (\d{2})\/(\d{2})\/\d{4}/);
    test.skip(!renews || !through, 'dates not shown');
    const d = new Date(`${renews} 2000`);
    expect(`${d.getMonth() + 1}/${d.getDate()}`).toBe(`${+through![1]}/${+through![2]}`);
  });

  test('CS-012 auto top-up offers $20 / $50 / $100', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    for (const v of ['$20.00', '$50.00', '$100.00']) await expect(p.getByText(v, { exact: true }).first()).toBeVisible();
    for (const v of ['Add $20.00', 'Add $50.00', 'Add $100.00']) await expect(p.getByText(v).first()).toBeVisible();
  });

  test('CS-013 catalog prices match example.com', async ({ page }) => {
    const text = (await new ClinicSettingsPage(page).pane.innerText()).replace(/\n+/g, ' | ');
    const plan = (name: string) => text.slice(text.indexOf(name), text.indexOf(name) + 400);
    expect(plan('Basic')).toMatch(/\$99\/mo[\s\S]*100 voice minutes and 500 SMS/);
    expect(plan('Pro')).toMatch(/\$199\/mo[\s\S]*300 voice minutes and 1,500 SMS[\s\S]*BAA/);
    expect(plan('Enterprise')).toMatch(/\$399\/mo[\s\S]*1,000 voice minutes and 5,000 SMS/);
    expect(text).toMatch(/14-day/);
  });
});

test.describe('Events', () => {
  test('CS-015 each event uses the template of the same event and channel', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Events');
    const text = await cs.pane.innerText();
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
    const bad: string[] = [];
    for (let i = 0; i < lines.length - 2; i++) {
      const [event, channel, template] = lines.slice(i, i + 3);
      if (!/^(Created|Rescheduled|Cancelled|Confirmed)$/.test(event) || !/^(SMS|Email|Voice)$/.test(channel)) continue;
      const tEvent = template.match(/Appointment (\w+)/)?.[1] ?? '';
      const tChannel = template.match(/\((SMS|Email|Voice)\)/)?.[1] ?? (template.includes('Voice') ? 'Voice' : '');
      const sameEvent = tEvent.startsWith(event.slice(0, 7)); // "Reschedule" vs "Rescheduled"
      if (!sameEvent || (tChannel && tChannel !== channel)) bad.push(`${event} ${channel} → ${template}`);
    }
    expect(bad, 'event / channel mapped to another template').toEqual([]);
  });

  test('CS-018 removing a notification without Save is not applied', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Events');
    const before = await cs.pane.getByRole('button', { name: 'Remove' }).count();
    expect(before).toBeGreaterThan(0);
    await cs.pane.getByRole('button', { name: 'Remove' }).first().click();
    const confirm = page.locator('.ant-popover:visible, .ant-modal-confirm:visible').getByRole('button', { name: /OK|Yes|Remove/ });
    if (await confirm.count()) await confirm.last().click();
    await page.waitForTimeout(1000);
    page.once('dialog', (d) => d.accept()); // a "leave page?" prompt, if the app shows one
    await page.reload();
    await cs.open('Events');
    await expect(cs.pane.getByRole('button', { name: 'Remove' })).toHaveCount(before);
  });
});

test.describe('Templates', () => {
  test('CS-019 list has Name, Type, Content Preview, Variables, Actions and SYS- / RMD- templates', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Templates');
    await expect(cs.pane.locator('thead th')).toHaveText(['Name', 'Type', 'Content Preview', 'Variables', 'Actions']);
    await expect(cs.rows.filter({ hasText: /^SYS - / }).first()).toBeVisible();
    await expect(cs.rows.filter({ hasText: /^RMD - / }).first()).toBeVisible();
  });

  test('CS-021 empty template: name, type and content are required', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Templates');
    await cs.pane.getByRole('button', { name: 'Create Template' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Create Template' });
    await d.getByRole('button', { name: 'OK' }).click();
    await expect(d.locator('.ant-form-item-explain-error')).toHaveText([
      'Please enter a template name', 'Please select a template type', 'Please enter template content',
    ]);
  });

  test('CS-025 SYS- templates: edit / delete availability (records the current behaviour)', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Templates');
    const row = cs.rows.filter({ hasText: /^SYS - / }).first();
    const del = row.locator('button').filter({ has: page.locator('[aria-label="delete"]') });
    const edit = row.locator('button').filter({ has: page.locator('[aria-label="edit"]') });
    test.info().annotations.push({ type: 'CS-025', description: `SYS- template: edit ${await edit.isEnabled() ? 'enabled' : 'disabled'}, delete ${await del.isEnabled() ? 'enabled' : 'disabled'}` });
    await expect(row).toBeVisible();
  });
});

test.describe.serial('Template lifecycle: create → use in Reminders → delete', () => {
  const name = `AT Template ${Date.now()}`;

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage({ storageState: '.auth/admin.json' });
    try {
      const cs = new ClinicSettingsPage(page);
      await cs.goto('Templates');
      for (let i = 0; i < 3; i++) {
        const row = cs.rows.filter({ hasText: /^AT Template / });
        if (!(await row.count())) break;
        await row.first().locator('button').filter({ has: page.locator('[aria-label="delete"]') }).click();
        const confirm = page.getByRole('dialog').filter({ hasText: 'Confirm Template Deletion' });
        await confirm.locator('#reason').fill('Autotest: cleanup');
        await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
        await expect(confirm).toBeHidden({ timeout: 15000 });
        await page.waitForTimeout(1000);
      }
    } finally {
      await page.close();
    }
  });

  test('CS-020 CS-026 create a template with variables and type Actionable', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Templates');
    await cs.pane.getByRole('button', { name: 'Create Template' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Create Template' });
    await d.locator('#name').fill(name);
    await d.locator('.ant-select').click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: 'Actionable' }).click();
    await d.locator('#template-editor-content').fill('Hi {{patientName}}, please call us back. Autotest.');
    await d.getByRole('button', { name: 'OK' }).click();
    await expect(d).toBeHidden({ timeout: 15000 });
    const row = cs.rows.filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Actionable');
    await expect(row).toContainText('{{patientName}}');
  });

  test('CS-020 new template is offered in Create Reminder', async ({ page }) => {
    const rm = new RemindersPage(page);
    await rm.goto();
    await rm.addButton.click();
    await rm.form.locator('.ant-form-item').filter({ hasText: 'Template' }).locator('.ant-select').click();
    await expect(page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: name })).toHaveCount(1);
  });

  test('CS-056 creating a template is in the Audit log', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Audit log');
    await expect(cs.rows.first()).toBeVisible();
    await expect(cs.rows.filter({ hasText: /template/i }).filter({ hasText: /create/i }).first()).toBeVisible();
  });
  // Last in the block: if it fails, the other steps still run
  test('CS-022 template with unknown variable {{abc}} is refused or warned', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.goto('Templates');
    await cs.pane.getByRole('button', { name: 'Create Template' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Create Template' });
    await d.locator('#name').fill(`${name} bad`);
    await d.locator('.ant-select').click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: 'Informational' }).click();
    await d.locator('#template-editor-content').fill('Hi {{abc}}');
    await d.getByRole('button', { name: 'OK' }).click();
    const warning = page.locator('.ant-form-item-explain-error, .ant-message, .ant-notification, .ant-alert').filter({ hasText: /variable|abc|unknown|invalid/i });
    await expect(warning.first()).toBeVisible({ timeout: 8000 });
  });

});

test.describe('Flow Configuration', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Flow Configuration');
  });

  test('CS-027 steps: 72h SMS, 72h Email, 48h SMS, 48h Email, 2h Voice with their RMD templates', async ({ page }) => {
    const text = (await new ClinicSettingsPage(page).pane.innerText()).replace(/\n+/g, ' | ');
    const steps = [...text.matchAll(/(\d+) hours before[\s\S]*?Template \| (RMD - [^|]+)/g)].map((m) => `${m[1]}h ${m[2].trim()}`);
    expect(steps).toEqual([
      '72h RMD - Appointment First Reminder(SMS)',
      '72h RMD - Appointment First Reminder(Email)',
      '48h RMD - Appointment Second Reminder(SMS)',
      '48h RMD - Appointment Second Reminder(Email)',
      '2h RMD - Voice Call Reminder',
    ]);
  });

  test('CS-030 timing offers only fixed positive values (no 0 or negative)', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.pane.locator('.ant-select').first().click();
    const opts = await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').allInnerTexts();
    expect(opts.length).toBeGreaterThan(0);
    for (const o of opts) expect(o).toMatch(/^[1-9]\d* hours before$/);
  });
});

test.describe('Integrations', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Integrations');
  });

  test('CS-032 EHR sync interval shows min / max delay', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await expect(p.locator('#minDelayMinutes')).toHaveValue(/^\d+$/);
    await expect(p.locator('#maxDelayMinutes')).toHaveValue(/^\d+$/);
  });

  test('CS-033 negative delay is not accepted (not saved)', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await p.locator('#maxDelayMinutes').fill('-5');
    await p.locator('#maxDelayMinutes').blur();
    await expect(p.locator('#maxDelayMinutes')).not.toHaveValue('-5');
    await page.reload(); // discard
  });

  test('CS-036 Doctor mapping: no doctor listed twice', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    const names = await p.locator('.ant-table-tbody tr.ant-table-row td:first-child').allInnerTexts();
    expect(names.length).toBeGreaterThan(0);
    const dup = names.map((n) => n.trim()).filter((n, i, a) => a.indexOf(n) !== i);
    expect(dup, 'names listed more than once').toEqual([]);
  });
});

test.describe('Branding', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Branding');
  });

  test('CS-039 logo upload refuses a non-image file', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await p.locator('input[type=file]').first().setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
    await expect(page.locator('.ant-message, .ant-notification, .ant-form-item-explain-error, .ant-upload-list-item-error')
      .filter({ hasText: /png|jpg|svg|image|format|type/i }).first()).toBeVisible({ timeout: 8000 });
    await page.reload();
  });

  // The URL is validated only on Save, and saving would change the shared sign-in link: manual
  test.fixme('CS-041 Sign-in link with an invalid URL shows a validation error (not saved)', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await p.locator('#website-url').fill('not a url');
    await p.locator('#website-url').blur();
    await expect(p.locator('.ant-form-item-explain-error').first()).toBeVisible();
    await page.reload();
  });
});

test.describe('Website Widget', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Website Widget');
  });

  test('CS-042 widget title updates the preview as you type (not saved)', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await p.locator('#website-widget-title').fill('Autotest Preview Title');
    await expect(p.getByText(/Autotest Preview Title/i).last()).toBeVisible();
    await page.reload();
  });

  test('CS-043 embed code uses a signed URL and has no agent id', async ({ page }) => {
    const code = await new ClinicSettingsPage(page).pane.locator('textarea').filter({ hasText: '<iframe' }).inputValue();
    expect(code).toContain('id="website-widget"');
    expect(code).toContain('/widget');
    expect(code).toContain('signed-url');
    expect(code).not.toMatch(/agent[_-]?id|agent_[a-z0-9]{8,}/i);
  });
});

test.describe('Conversation', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Conversation');
  });

  test('CS-046 sections: Bot name, First message, Personality, Environment, Tone, Goal, Scope', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    for (const s of ['Bot name', 'First message', 'Personality', 'Environment', 'Tone', 'Goal', 'Scope']) {
      await expect(p.getByRole('tab', { name: s, exact: true })).toBeVisible();
    }
  });

  test('CS-047 every section is within its limit (so Save is possible)', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const over: string[] = [];
    for (const [s, min] of [['Bot name', 20], ['First message', 20], ['Personality', 50], ['Environment', 50], ['Tone', 50], ['Goal', 50], ['Scope', 50]] as const) {
      const { text } = await cs.conversation(s);
      const len = (await text.inputValue()).length;
      if (len < min || len > 500) over.push(`${s}: ${len} chars (${min}–500)`);
    }
    expect(over, 'sections outside the limit').toEqual([]);
    await expect(cs.pane.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('CS-048 a short Bot name like "Ava" is accepted (not saved)', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const { inner, text } = await cs.conversation('Bot name');
    await text.fill('Ava');
    await text.blur();
    await expect(inner.locator('.ant-form-item-explain-error')).toHaveCount(0);
    await page.reload();
  });

  test('CS-049 the bot has one name in Bot name, First message and Personality', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const bot = (await (await cs.conversation('Bot name')).text.inputValue()).trim();
    const first = await (await cs.conversation('First message')).text.inputValue();
    const personality = await (await cs.conversation('Personality')).text.inputValue();
    const named = (s: string) => s.match(/(?:This is|You are|I'm|I am) ([A-Z][a-z]+)/)?.[1];
    test.info().annotations.push({ type: 'CS-049', description: `Bot name "${bot}", First message "${named(first)}", Personality "${named(personality)}"` });
    expect(first).toContain(bot);
    expect(personality).toContain(bot);
  });

  test('CS-052 edit a section and leave without saving: the change is not kept', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    const { text } = await cs.conversation('Tone');
    const before = await text.inputValue();
    await text.fill(`${before} Autotest unsaved edit.`);
    page.once('dialog', (d) => d.accept());
    await page.reload();
    await cs.open('Conversation');
    expect(await (await cs.conversation('Tone')).text.inputValue()).toBe(before);
  });
});

test.describe('Audit log', () => {
  test.beforeEach(async ({ page }) => {
    await new ClinicSettingsPage(page).goto('Audit log');
  });

  test('CS-053 columns: Timestamp, Actor, Action, Object, Patient ID', async ({ page }) => {
    const p = new ClinicSettingsPage(page).pane;
    await expect(p.locator('thead th')).toHaveText(['Timestamp', 'Actor', 'Action', 'Object', 'Patient ID']);
  });

  test('CS-054 Actor filter shows only that actor', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await cs.pane.locator('.ant-select').first().click();
    const opt = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').first();
    const actor = (await opt.innerText()).replace(/\s*\(.*\)$/, '').trim();
    await opt.click();
    await page.waitForTimeout(1500);
    const actors = await cs.rows.locator('td:nth-child(2)').allInnerTexts();
    expect(actors.length).toBeGreaterThan(0);
    for (const a of actors) expect(a).toContain(actor);
  });

  test('CS-055 entries have no edit or delete actions', async ({ page }) => {
    const cs = new ClinicSettingsPage(page);
    await expect(cs.rows.first()).toBeVisible();
    await expect(cs.rows.locator('button')).toHaveCount(0);
  });
});
