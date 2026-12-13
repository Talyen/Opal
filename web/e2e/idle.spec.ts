import { expect, open, test, unitPoint, waitForPlayerTurn } from './fixtures';

test('the Duelist idle loops with a matching cast texture, hit mask and planted feet', async ({ page }) => {
  await open(page, '?battle=1&seed=2&idle=1');
  const result = await page.evaluate(async () => {
    const actor = window.__VEIL_STAGE__['actors'].get('hero_duelist')!;
    const frames = new Set();
    const masks = new Set();
    const anchors = new Set();
    const deadline = performance.now() + 12000;
    let wrapped = false;
    let previous = -1;
    while (!wrapped && performance.now() < deadline) {
      await new Promise(requestAnimationFrame);
      if (actor.sprite.texture !== actor['cast'].texture || !actor.mask || actor.sprite.hitArea !== actor.mask) {
        throw new Error('Animation layers out of sync');
      }
      frames.add(actor.sprite.texture);
      masks.add(actor.mask);
      anchors.add(actor['contacts'].map(c => [c.x, c.y]).join());
      const index = actor['idleFrame'];
      wrapped = previous > index;
      previous = index;
    }
    return { wrapped, frames: frames.size, masks: masks.size, anchors: anchors.size };
  });
  expect(result.wrapped).toBe(true);
  expect(result.frames).toBeGreaterThan(36);
  expect(result.masks).toBe(result.frames);
  expect(result.anchors).toBe(1);
  await page.setViewportSize({ width: 1024, height: 768 });
  const hero = await unitPoint(page, 'hero_duelist');
  await page.mouse.click(hero.x, hero.y);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');
  expect(await page.evaluate(() => {
    const actor = window.__VEIL_STAGE__['actors'].get('hero_duelist')!;
    return actor.sprite.texture === actor['cast'].texture && actor['idleFrame'] >= 0;
  })).toBe(true);
});

test('standard battles use the static sprite and skip the trial sheets', async ({ page }) => {
  const sheets: string[] = [];
  page.on('request', r => { if (r.url().includes('/assets/animations/')) sheets.push(r.url()); });
  await open(page, '?battle=1');
  expect(sheets).toEqual([]);
  expect(await page.evaluate(() => window.__VEIL_STAGE__['actors'].get('hero_duelist')!['idleFrame'])).toBe(-1);
});
