import { expect, type Locator, type Page } from '@playwright/test';

// Top navigation + profile modal shared by all logged-in pages.
// Selectors verified on app.example.com (23.11.2026).

export const MENU = [
  { name: 'Analytics', path: '/analytics', title: /Analytics/ },
  { name: 'Appointments', path: '/appointments', title: /Appointments/ },
  { name: 'Patients', path: '/patients', title: /Patients/ },
  { name: 'Reminders', path: '/reminders', title: /Reminders/ },
  { name: 'User Management', path: '/user-management', title: /User Management/ },
  { name: 'Clinic', path: '/settings', title: /Settings|Clinic/ },
] as const;

export class AppShell {
  readonly page: Page;
  readonly header: Locator;
  readonly topMenu: Locator;
  readonly selectedItem: Locator;
  readonly overflowMenu: Locator;
  readonly overflowPopup: Locator;
  readonly profileButton: Locator;
  readonly profileModal: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.locator('header.ant-layout-header');
    this.topMenu = this.header.locator('ul.ant-menu-horizontal');
    this.selectedItem = this.topMenu.locator('.ant-menu-item-selected');
    this.overflowMenu = this.topMenu.locator('.ant-menu-overflow-item-rest');
    this.overflowPopup = page.locator('.ant-menu-submenu-popup:not(.ant-menu-submenu-hidden)');
    this.profileButton = page.getByRole('button', { name: 'User profile' });
    this.profileModal = page.getByRole('dialog').filter({ hasText: 'User Profile' });
  }

  // Menu items carry an icon with its own aria-label, so match the link inside the item
  menuItem(name: string) {
    return this.topMenu.getByRole('link', { name, exact: true });
  }

  async openProfile() {
    await this.profileButton.click();
    await expect(this.profileModal).toBeVisible();
  }

  async logout() {
    await this.openProfile();
    await this.profileModal.getByRole('button', { name: 'Sign out' }).click();
    await expect(this.page).toHaveURL(/\/login/);
  }
}
