import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('title screen begins a run in the first encounter', async ({ page }) => {
  await open(page);
  expect((await state(page)).screen).toBe('title');
  await expect(page).toHaveTitle('Opalescent');
  await expect(page.getByRole('heading', { name: 'Opalescent', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#t-go')).toBeVisible();

  await page.locator('#t-go').click();
  await waitForPlayerTurn(page, 'hero_duelist');

  // Persistent HUD: turn rail (acting unit + next five), three medallions and the menu.
  await expect(page.locator('.rail .coin')).toHaveCount(6);
  await expect(page.locator('.rail .coin.now')).toHaveAttribute('aria-label', 'Duelist');
  await expect(page.locator('.card-row .card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Battle Menu' })).toBeVisible();
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});

test('Enter begins from the title without casting in the first battle', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_duelist');
  const s = await state(page);
  expect(s.round).toBe(1);
  expect(s.busy).toBe(false);
});

for (const [query, label] of [
  ['?battle=1', 'first encounter'],
  ['?boss=1', 'boss encounter'],
  ['?shrine=1', 'shrine'],
  ['?spoils=1', 'spoils']
] as const) {
  test(`loads the ${label} without errors or missing assets`, async ({ page }) => {
    await page.goto(`./${query}`);
    await page.waitForFunction(() => {
      const e = window.__OPALESCENT_ENGINE__;
      return e && (e.screen === 'shrine' || e.screen === 'reward' || e.isPlayerTurn);
    });
    // Give the stage time to request every sprite, portrait and backdrop.
    await page.waitForLoadState('networkidle');
  });
}

test('prepares reusable sounds and HUD art before the first input', async ({ page }) => {
  await page.addInitScript(() => {
    const rendered = new Set<AudioBuffer>();
    const render = OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering = async function () {
      const buffer = await render.call(this);
      rendered.add(buffer);
      document.documentElement.dataset.sounds = String(rendered.size);
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && rendered.has(this.buffer)) document.documentElement.dataset.cachedSound = 'yes';
      return start.apply(this, args);
    };
  });
  const requests = new Set<string>();
  page.on('request', r => requests.add(new URL(r.url()).pathname));
  await open(page, '?battle=1');
  await expect(page.locator('#preparing')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-sounds', '9');
  expect(requests.has('/assets/cards/card_bodyguard_skill.webp')).toBe(true);
  expect(requests.has('/assets/bg/ult_duelist.webp')).toBe(true);
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await expect(page.locator('html')).toHaveAttribute('data-cached-sound', 'yes');
});
