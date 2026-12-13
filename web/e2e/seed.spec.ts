import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

// ?seed= drives crits, damage variance and enemy targeting, so the same opening plays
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
