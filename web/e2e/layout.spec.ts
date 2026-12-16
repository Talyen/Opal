import { expect, open, test, unitPoint, state } from './fixtures';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 1600, height: 720 },
  { width: 900, height: 700 }
]) {
  test(`HUD stays on screen and taps still target at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Include the wide wolf whose resting silhouette already reaches the central gap.
    await open(page, '?battle=1&seed=7');

    for (const sel of ['.rail', '.torch-wrap', '.card-row', '.util']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b, sel).not.toBeNull();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(viewport.width);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(viewport.height);
    }

    for (const selector of ['.action-bar', '.card-row', '.card.skill']) {
      const box = (await page.locator(selector).boundingBox())!;
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2), selector).toBeLessThan(1);
    }

    const canvas = (await page.locator('#stage-host canvas').boundingBox())!;
    expect(Math.round(canvas.width)).toBe(viewport.width);
    expect(Math.round(canvas.height)).toBe(viewport.height);

    const positions = await page.evaluate(() => window.__OPALESCENT_ENGINE__.allUnits.map(unit =>
      window.__OPALESCENT_STAGE__.unitAnchor(unit.id)!.x));
    for (const [i, x] of positions.entries()) expect(x).toBeCloseTo([17, 40, 63, 97, 120, 143][i] * viewport.width / 160, 1);

    const foe = (await state(page)).enemies[1];
    const p = await unitPoint(page, foe);
    await page.mouse.click(p.x, p.y);
    expect((await state(page)).target).toBe(foe);
  });
}

test('resizing mid-battle keeps hit areas aligned', async ({ page }) => {
  await open(page, '?battle=1');
  await page.setViewportSize({ width: 1600, height: 720 });
  const outer = (await state(page)).enemies[2];
  expect((await unitPoint(page, outer)).x).toBeCloseTo(1430, 1);
  await page.setViewportSize({ width: 1024, height: 640 });
  const p = await unitPoint(page, outer);
  expect(p.x).toBeCloseTo(915.2, 1);
  // The elite can cover the centre of the flank. Tap its exposed outer shoulder.
  await page.mouse.click(p.x + 24, p.y);
  expect((await state(page)).target).toBe(outer);
});

test('the formation stays put across targeting and turns with wide enemies', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const formation = () => page.evaluate(() => {
    const stage = window.__OPALESCENT_STAGE__;
    return window.__OPALESCENT_ENGINE__.allUnits.map(unit => {
      const actor = stage.actor(unit.id)!;
      return [unit.id, actor.targetX, actor.targetY, actor.targetScale, actor.isForeground];
    });
  });
  const initial = await formation();
  await page.keyboard.press('ArrowRight');
  expect(await formation()).toEqual(initial);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.activeHero?.id === 'hero_crimson' &&
    window.__OPALESCENT_ENGINE__.isPlayerTurn);
  expect(await formation()).toEqual(initial);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.activeHero?.id === 'hero_bodyguard' &&
    window.__OPALESCENT_ENGINE__.isPlayerTurn);
  expect(await formation()).toEqual(initial);
});

test('narrow desktop HUD, edge ability tips and profiles stay reachable through rotation', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  for (const [width, height] of [[390, 844], [320, 568], [640, 320]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('.rail')!.getBoundingClientRect().right <
      document.querySelector('.util')!.getBoundingClientRect().left
    )).toBe(true);
    await expect(page.locator('#rotate')).toBeHidden();
    await page.keyboard.press('3');
    await expect(page.locator('.card-tip.on')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('p');
    for (let i = 0; i < 6; i++) {
      await expect(page.locator('.profile')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.profile-browse button').last()).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('a mouse choice clears the previous keyboard highlight', async ({ page }) => {
  await open(page, '?shrine=1');
  await page.keyboard.press('ArrowLeft');
  await page.locator('.offer').first().hover();
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'brazier');
  await expect(page.locator('.offer:not(.sel):focus-visible')).toHaveCount(0);
});

test('changing sound with M cancels a pending restart like the sound button', async ({ page }) => {
  await open(page, '?battle=1');
  await page.keyboard.press('Escape');
  await page.locator('#m-restart').click();
  await expect(page.locator('#m-restart')).toHaveText('Abandon this run?');
  await page.keyboard.press('m');
  await expect(page.locator('#m-restart')).toHaveText('Restart Run');
});
