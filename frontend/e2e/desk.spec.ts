import {expect, test} from '@playwright/test';
import {expectAccessible} from './navigation';

// Uses the temporary browser database: a citation, a kept passage and the finder, end to end.
test.beforeEach(async ({page}) => {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()); url.port = '8021';
    const response = await route.fetch({url: url.toString()}); await route.fulfill({response});
  });
});

test('a citation opens the source at the passage, and the passage can be kept as a finding', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');
  const question = page.getByRole('textbox', {name: 'Ask a question', exact: true});
  await question.fill('How should we evaluate long-term research memory?');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByRole('heading', {name: 'Evidence', exact: true})).toBeVisible();
  const passage = page.locator('.answer-prose > div').first();
  const text = (await passage.locator('p').textContent())!;
  await passage.locator('.flag').first().click();
  const reader = page.getByRole('dialog');
  await expect(reader.locator('mark')).toHaveText(text);
  await expect(reader.locator('mark')).toBeInViewport();
  await expect(reader.getByRole('heading', {name: 'Cited here', exact: true})).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(reader).not.toBeVisible();
  await passage.getByRole('button', {name: 'Keep as finding', exact: true}).click();
  await expect(reader.getByLabel('The finding')).toHaveValue(text);
  await expect(reader.getByText('A model wrote this text.')).toHaveCount(0);
  await reader.getByRole('button', {name: 'Save finding', exact: true}).click();
  await expect(reader).not.toBeVisible();
  await page.getByRole('button', {name: 'Memory', exact: true}).click();
  await expect(page.locator('.finding-card').filter({hasText: text.slice(0, 80)})).toBeVisible();
});

test('the finder reaches tools and sources from the keyboard', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', {name: 'Ask the papers on your desk.', exact: true})).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  const finder = page.getByRole('dialog');
  await expect(finder).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.type('LoCoMo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', {name: /LoCoMo/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('Experiments');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', {name: 'Experiments', exact: true})).toBeVisible();
});
