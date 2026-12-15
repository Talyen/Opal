import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('scenery stays fixed through a turn and resize, then rolls again on restart and after spoils', async ({ page }) => {
  const backdrop = () => page.evaluate(() => window.__OPALESCENT_STAGE__.currentBackdrop);
  await open(page, '?battle=1&seed=4');
  expect(await backdrop()).toBe('assets/bg/bg_ash_toll.webp');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect(await backdrop()).toBe('assets/bg/bg_ash_toll.webp');

  await page.keyboard.press('Escape');
  await page.locator('#m-restart').click();
  await page.locator('#m-restart').click();
  await expect.poll(backdrop).toBe('assets/bg/bg_last_orchard.webp');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.startNode(2));
  await page.locator('.offer[data-unavailable="false"]').first().click();
  await page.locator('#s-confirm').click();
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  await expect.poll(backdrop).toBe('assets/bg/bg_glass_kilns.webp');
});
