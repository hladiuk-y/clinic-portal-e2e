import { expect, type Page } from '@playwright/test';
import { hideWidget } from '../pages/AppointmentsPage';

// One shared test patient for appointment tests.
// SMS / Email / Voice are switched off and the phone is a fictional 555-01xx number,
// so creating, changing or cancelling appointments sends nothing to a real person.
export const TEST_PATIENT = {
  firstName: 'Jane',
  lastName: 'Doe',
  fullName: 'Jane Doe',
  dob: '01/15/1990',
  phone: '2015550142',
};

export const runTag = () => `AT-${Date.now()}`;

export async function ensureTestPatient(page: Page) {
  await page.goto('/patients');
  await hideWidget(page);
  const search = page.getByPlaceholder('Search by name, phone, or email');
  await search.fill(TEST_PATIENT.fullName);
  await page.waitForTimeout(1000);
  const exists = await page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: TEST_PATIENT.fullName }).count();
  if (exists) return;

  await page.getByRole('button', { name: 'Add Patient' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Add New Patient' });
  await dialog.locator('#firstName').fill(TEST_PATIENT.firstName);
  await dialog.locator('#lastName').fill(TEST_PATIENT.lastName);
  await dialog.locator('#dateOfBirth').fill(TEST_PATIENT.dob);
  await page.keyboard.press('Enter');
  await dialog.getByPlaceholder('Phone number').fill(TEST_PATIENT.phone);
  for (const id of ['smsEnabled', 'emailEnabled', 'voiceEnabled']) {
    const sw = dialog.locator(`#${id}`);
    if ((await sw.getAttribute('aria-checked')) === 'true') await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
  }
  await dialog.getByRole('button', { name: 'Add Patient' }).click();
  await expect(dialog).toBeHidden({ timeout: 15000 });
}
