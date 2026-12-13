import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('title screen begins a run in the first encounter', async ({ page }) => {
  await open(page);
  expect((await state(page)).screen).toBe('title');
  await expect(page.locator('#t-go')).toBeVisible();

  await page.locator('#t-go').click();
  await waitForPlayerTurn(page, 'hero_duelist');

  // Persistent HUD: turn rail (acting unit + next five), three medallions, menu and sound.
  await expect(page.locator('.rail .coin')).toHaveCount(6);
  await expect(page.locator('.rail .coin.now')).toHaveAttribute('aria-label', 'Duelist');
  await expect(page.locator('.card-row .card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Battle Menu' })).toBeVisible();
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});

for (const [query, label] of [
  ['?battle=1', 'first encounter'],
  ['?boss=1', 'boss encounter'],
  ['?shrine=1', 'shrine']
] as const) {
  test(`loads the ${label} without errors or missing assets`, async ({ page }) => {
    await page.goto(`./${query}`);
    await page.waitForFunction(() => {
      const e = window.__VEIL_ENGINE__;
      return e && (e.screen === 'shrine' || e.isPlayerTurn);
    });
    // Give the stage time to request every sprite, portrait and backdrop.
    await page.waitForLoadState('networkidle');
  });
}
