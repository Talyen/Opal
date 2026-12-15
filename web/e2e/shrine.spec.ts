import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('choosing an offering at the Shrine and ascending starts the next battle', async ({ page }) => {
  await open(page, '?shrine=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'brazier');
  await expect(page.locator('.shrine-cap .detail')).toContainText('Gain 4 Torchlight.');

  const reliquary = page.locator('.shrine .offer[data-id="reliquary"]');
  await reliquary.click();
  await expect(reliquary).toHaveClass(/\bsel\b/);
  expect(await page.evaluate(() => window.__OPAL_ENGINE__.shrineChoiceMade)).toBe(false);

  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Oath Sealed');
  expect(await page.evaluate(() => window.__OPAL_ENGINE__.relics.map((r) => r.id))).toEqual(['crown_gilded_thorns']);

  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(5);
  expect(s.enemies).toContain('enemy_wraith_b');
});

test('taking spoils keeps a relic and presses on to the next battle', async ({ page }) => {
  await open(page, '?spoils=1&seed=3');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.path-marks i')).toHaveCount(7);
  await expect(page.locator('.path-marks i.here')).toHaveCount(1);

  await page.evaluate(() => {
    const e = window.__OPAL_ENGINE__;
    e.rewardOffers = ['oracle', 'oil', 'salts'];
  });
  await page.evaluate(() => window.__OPAL_ENGINE__.chooseReward('oracle'));
  await expect(page.locator('.shrine-cap h2')).toHaveText('Spoils Taken');
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(3);
  expect(await page.evaluate(() => window.__OPAL_ENGINE__.enemies.every((e) => e.intentRevealed))).toBe(true);
});

test('arrows move between offerings, and Enter takes one and presses on without casting', async ({ page }) => {
  await open(page, '?shrine=1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'rations');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'reliquary');

  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Oath Sealed');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(5);
  expect(s.busy).toBe(false);
});
