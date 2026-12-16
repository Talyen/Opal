import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('choosing an offering at the Shrine and ascending starts the next battle', async ({ page }) => {
  await open(page, '?shrine=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'brazier');
  await expect(page.locator('.shrine-cap .tip-line')).toHaveText(['Gain 4 Torch', 'Living heroes restore 3 Sanity and 3 Health']);

  const reliquary = page.locator('.shrine .offer[data-id="reliquary"]');
  await reliquary.click();
  await expect(reliquary).toHaveClass(/\bsel\b/);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.shrineChoiceMade)).toBe(false);

  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Crown of Gilded Thorns');
  await expect(page.locator('.shrine-cap p, .shrine-cap .detail')).toHaveCount(0);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.relics.map((r) => r.id))).toEqual(['crown_gilded_thorns']);

  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(5);
  expect(s.enemies).toHaveLength(3);
  expect(s.enemies[2]).toBe(`${s.enemies[0]}_b`);
});

test('taking spoils keeps a relic and presses on to the next battle', async ({ page }) => {
  await open(page, '?spoils=1&seed=4');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.path-marks i')).toHaveCount(7);
  await expect(page.locator('.path-marks i.here')).toHaveCount(1);

  await page.getByRole('button', { name: 'Bulwark Charm', exact: true }).click();
  await page.getByRole('button', { name: 'Loot', exact: true }).click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Spoils Taken');
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(3);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.shield))).toEqual([1, 2, 2]);
});

test('arrows move between offerings, and Enter takes one and presses on without casting', async ({ page }) => {
  await open(page, '?shrine=1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'rations');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'reliquary');

  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Crown of Gilded Thorns');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page);
  const s = await state(page);
  expect(s.node).toBe(5);
  expect(s.busy).toBe(false);
});

test('Rations preview matches revival and the chosen card persists', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[1].currentHP = 0;
    engine.startNode(4);
  });
  await page.keyboard.press('ArrowRight');
  const fallen = page.locator('.shrine-hero').nth(1);
  await fallen.hover();
  await expect(fallen.locator('.condition')).toContainText('Fallen');
  const preview = await fallen.locator('.recovery').evaluate((bar: HTMLElement) => bar.style.width);
  await page.keyboard.press('Enter');
  await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'rations');
  expect(await fallen.locator('.bar i').first().evaluate((bar: HTMLElement) => bar.style.width)).toBe(preview);
});

test('hover selects one card and moves its tooltip without committing', async ({ page }) => {
  // Seed 4 offers Lamp Oil.
  await open(page, '?spoils=1&seed=4');
  const scene = page.locator('.shrine .key');
  const initial = await scene.getAttribute('style');
  const oil = page.locator('.offer[data-id="oil"]');
  await oil.hover();
  await expect(oil).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tooltip')).toContainText('Torch 8 → 10');
  await expect(page.locator('#s-confirm')).toHaveText('Loot');
  await page.mouse.move(5, 5);
  await expect(oil).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(scene).toHaveAttribute('style', initial!);
  expect((await state(page)).torchlight).toBe(10);
  await expect(page.locator('.offer-face')).toHaveCount(1);
  await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'oil');
  await expect(page.locator('.detail')).toContainText('Torch 8 → 10');
});

test.describe('touch choices', () => {
  test.use({ hasTouch: true });

  test('taps inspect and only the action commits, even after resizing', async ({ page }) => {
    await open(page, '?shrine=1');
    const crown = page.locator('.offer[data-id="reliquary"]');
    for (const [width, height] of [[844, 390], [568, 320], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await crown.tap();
      await expect.poll(async () => {
        const box = (await page.getByRole('tooltip').boundingBox())!;
        return box.x + box.width / 2;
      }).toBeGreaterThan(width / 2);
      const tip = await page.getByRole('tooltip').boundingBox();
      const action = await page.locator('#s-confirm').boundingBox();
      const card = (await crown.boundingBox())!;
      const middle = (await page.locator('.offer').nth(1).boundingBox())!;
      expect(middle.x + middle.width / 2).toBeCloseTo(width / 2, 0);
      expect(action!.x + action!.width / 2).toBeCloseTo(width / 2, 0);
      expect(tip!.y).toBeGreaterThan(card.y + card.height / 2);
      expect(tip!.x).toBeGreaterThanOrEqual(0);
      expect(tip!.x + tip!.width).toBeLessThanOrEqual(width);
      expect(tip!.y + tip!.height).toBeLessThan(action!.y);
      expect(action!.y + action!.height).toBeLessThanOrEqual(height);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#rotate')).toBeVisible();
    await page.keyboard.press('Enter');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(crown).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#s-confirm').tap();
    await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'reliquary');
    await expect.poll(() => page.locator('.shrine-cap').evaluate(cap => {
      const top = cap.querySelector('h2')!.getBoundingClientRect().top;
      const bottom = cap.querySelector('#s-go')!.getBoundingClientRect().bottom;
      const bounds = cap.getBoundingClientRect();
      return (top - bounds.top) - (bounds.bottom - bottom);
    })).toBeCloseTo(0, 0);
  });
});

test('party inspection shows only current values and preserves the selection', async ({ page }) => {
  await open(page, '?shrine=1');
  await page.keyboard.press('ArrowLeft');
  const crimson = page.locator('.shrine-hero').nth(1);
  await crimson.hover();
  await expect(crimson.locator('.condition')).toContainText('Sanity 4/10');
  await expect(crimson.locator('.condition')).not.toContainText('→');
  await expect(page.locator('.shrine-cap h2')).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(page.locator('.shrine-cap h2')).toBeVisible();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes[1].sanity)).toBe(2);
});

test('Field Dressing discloses a full party and reports only actual gains', async ({ page }) => {
  await open(page, '?spoils=1&seed=9');
  await page.locator('[data-id="dressing"]').hover();
  await expect(page.locator('.detail .offer-name')).toHaveText('Field Dressing');
  await expect(page.locator('.offer .offer-name')).toHaveCount(0);
  await expect(page.locator('.detail')).toContainText('All heroes have full Health');
  await expect(page.locator('.offer.sel .offer-face')).toHaveCSS('filter', /grayscale/);
  await expect(page.locator('#s-confirm')).toBeDisabled();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.takenOffer)).toBeNull();
  await open(page, '?battle=1&seed=9');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].currentHP = 0;
    engine.heroes[1].currentHP = 9;
    engine.startNode(2);
  });
  await page.locator('[data-id="dressing"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.detail')).toContainText('Duelist revived with 5 Health');
  await expect(page.locator('.detail')).toContainText('Crimson regained 2 Health');
  await expect(page.locator('.detail')).not.toContainText('Bodyguard');
});

test('a fully recovered party can pass an entirely ineffective offer', async ({ page }) => {
  // Seed 73 offers Smelling Salts, Lamp Oil and Field Dressing, none of which can help a full party.
  await open(page, '?battle=1&seed=73');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.torchlight = 10;
    for (const h of e.heroes) h.sanity = 10;
    e.startNode(2);
  });
  await expect(page.locator('.offer[data-unavailable="true"]')).toHaveCount(3);
  await expect(page.locator('#s-confirm')).toHaveText('Press On');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page);
  expect((await state(page)).node).toBe(3);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.takenOffer)).toBeNull();
});
