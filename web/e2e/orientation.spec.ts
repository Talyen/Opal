import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

test.use({ hasTouch: true, isMobile: true, viewport: landscape });

test('portrait blocks play, then Begin works if fullscreen is denied', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = async () => {
      document.documentElement.dataset.requested = 'true';
      throw new Error('Fullscreen unavailable');
    };
  });
  await page.setViewportSize(portrait);
  await open(page);
  await expect(page.locator('#rotate')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.touchscreen.tap(190, 740);
  expect((await state(page)).screen).toBe('title');
  await page.setViewportSize(landscape);
  await page.locator('#t-go').tap();
  await waitForPlayerTurn(page, 'hero_duelist');
  await expect(page.locator('html')).toHaveAttribute('data-requested', 'true');
});

test('rotation keeps targeting, a browsed Profile and a pending cast intact', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('p');
  await page.keyboard.press('ArrowRight');
  const before = await state(page);
  await page.setViewportSize(portrait);
  await expect(page.locator('#app')).toHaveJSProperty('inert', true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
  await page.setViewportSize(landscape);
  await expect(page.getByRole('dialog', { name: 'Crimson' })).toBeVisible();
  expect(await state(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('.card.basic').tap();
  await page.setViewportSize(portrait);
  await expect(page.locator('#app')).toHaveJSProperty('inert', true);
  const paused = await state(page);
  expect(paused.busy).toBe(true);
  // Wait longer than a Lunge to catch turns advancing under the rotation prompt.
  await page.waitForTimeout(1800);
  expect(await state(page)).toEqual(paused);
  await page.setViewportSize(landscape);
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
});
