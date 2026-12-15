import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

// ?seed= drives damage variance and enemy targeting, so the same opening plays
// out identically on reload.
async function openingHp(page: import('@playwright/test').Page, seed: number) {
  await open(page, `?battle=1&seed=${seed}`);
  await page.keyboard.press('1'); // Basic is preselected: pressing it again casts.
  await waitForPlayerTurn(page, 'hero_crimson');
  return (await state(page)).hp;
}

test('the same seed replays the same opening exchange', async ({ page }) => {
  const first = await openingHp(page, 11);
  const again = await openingHp(page, 11);
  expect(again).toEqual(first);
});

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
