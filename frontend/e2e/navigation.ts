import AxeBuilder from '@axe-core/playwright';
import {expect, type Page} from '@playwright/test';

// Wide screens show every tool in the sidebar. Phones keep four in the dock and the rest behind More.
export async function navigate(page: Page, name: string) {
  const phone = (page.viewportSize()?.width ?? 1280) <= 860;
  if (phone && ['Discover', 'Experiments', 'Models'].includes(name)) {
    await page.getByRole('button', {name: 'More', exact: true}).click();
    const dialog = page.getByRole('dialog', {name: 'More tools'});
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', {name, exact: true}).click();
    await expect(dialog).not.toBeVisible();
  } else {
    await page.getByRole('button', {name, exact: true}).click();
  }
}

export async function openGraph(page: Page) {
  await navigate(page, 'Memory');
  await page.getByRole('button', {name: 'Graph', exact: true}).click();
}

// Settings summaries show the current choice and carry their purpose as an accessible name.
export const settings = (page: Page, name: string) => page.locator(`summary[aria-label="${name}"]`);

// Colours are only final once fades have finished, so the accessibility check waits for running transitions.
export async function expectAccessible(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => {}))));
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
}
