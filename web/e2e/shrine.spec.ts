import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('choosing an offering at the Shrine and ascending starts the boss', async ({ page }) => {
  await open(page, '?shrine=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'brazier');

  const reliquary = page.locator('.shrine .offer[data-id="reliquary"]');
  await reliquary.click();
  await expect(reliquary).toHaveClass(/\bsel\b/);
  expect(await page.evaluate(() => window.__VEIL_ENGINE__.shrineChoiceMade)).toBe(false);

  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Oath Sealed');
  expect(await page.evaluate(() => window.__VEIL_ENGINE__.activeRelic?.id)).toBe('crown_gilded_thorns');

  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(3);
  expect(s.enemies).toContain('enemy_seraph');
});
