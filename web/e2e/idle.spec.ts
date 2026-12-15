import { expect, open, test, unitPoint, waitForPlayerTurn } from './fixtures';

test('the Duelist idle loops with a matching cast texture, hit mask and planted feet', async ({ page }) => {
  await open(page, '?battle=1&seed=2');
  const result = await page.evaluate(async () => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const frames = new Set();
    const masks = new Set();
    const anchors = new Set();
    const deadline = performance.now() + 12000;
    let wrapped = false;
    let previous = -1;
    while (!wrapped && performance.now() < deadline) {
      await new Promise(requestAnimationFrame);
      const info = actor.inspectMotion();
      if (actor.sprite.texture !== info.castTexture || !actor.mask || actor.sprite.hitArea !== actor.mask) {
        throw new Error('Animation layers out of sync');
      }
      frames.add(actor.sprite.texture);
      masks.add(actor.mask);
      anchors.add(info.contacts.join());
      const index = info.frame;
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
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const info = actor.inspectMotion();
    return actor.sprite.texture === info.castTexture && info.frame >= 0;
  })).toBe(true);
});

test('Riposte holds a wide stance, then returns through Lunge with bounded decoded strips', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const bar = page.locator('.lb.b');
  await page.locator('.card.skill').click();
  await expect(bar).toHaveCSS('height', '0px');
  await page.locator('.card.skill').click();
  await page.waitForTimeout(350);
  await expect(bar).toHaveCSS('height', '0px');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.waitForFunction(() => {
    const info = window.__OPALESCENT_STAGE__.actor('hero_duelist')!.inspectMotion();
    return info.motion === 'riposte' && info.frame === 47;
  });
  await page.keyboard.press('Enter');
  const result = await page.evaluate(async () => {
    const a = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const oldTexture = a.sprite.texture;
    let attack = false;
    let enemyBars = false;
    let heroBars = false;
    let counterBars = false;
    let peak = 0;
    while (window.__OPALESCENT_ENGINE__.activeUnitId !== 'hero_bodyguard') {
      await new Promise(requestAnimationFrame);
      const id = window.__OPALESCENT_ENGINE__.activeActionActorId;
      const bars = document.querySelector('.lb.b')!.getBoundingClientRect().height > 0;
      if (id?.startsWith('enemy_') && bars) enemyBars = true;
      if (id === 'hero_crimson' && bars) heroBars = true;
      if (id === 'hero_duelist' && bars) counterBars = true;
      const info = a.inspectMotion();
      peak = Math.max(info.decodedStrips, peak);
      if (info.motion === 'lunge' && info.frame >= 0) attack = true;
      if (a.sprite.texture !== info.castTexture || a.mask !== a.sprite.hitArea) throw new Error('stale frame');
    }
    return { peak, attack, enemyBars, heroBars, counterBars, released: oldTexture.destroyed };
  });
  // At most two strips stay decoded. A late frame can miss the moment both are held.
  const { peak, ...rest } = result;
  expect(peak).toBeGreaterThanOrEqual(1);
  expect(peak).toBeLessThanOrEqual(2);
  expect(rest).toEqual({ attack: true, enemyBars: true, heroBars: false, counterBars: true, released: true });
  // The engine hands over on a fixed timer, but the Lunge clock starts only once
  // its first strip decodes, so a busy machine can finish the follow-through
  // a few frames into the next turn.
  await page.waitForFunction(() => window.__OPALESCENT_STAGE__.actor('hero_duelist')!.inspectMotion().motion === 'idle', null, { timeout: 1000 });
  await expect(bar).toHaveCSS('height', '0px');
});

test('consecutive enemies keep the cinematic bars until the next hero', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const heights = await page.evaluate(async () => {
    const e = window.__OPALESCENT_ENGINE__;
    const [first, second] = e.enemies;
    e.turnQueue = [first.id, second.id, e.heroes[1].id];
    const bar = document.querySelector('.lb.b')!;
    const height = () => bar.getBoundingClientRect().height;
    const cast = e.confirmSelectedAbility();
    let full = false;
    let uninterrupted = true;
    while (!e.isPlayerTurn) {
      if (e.activeUnitId === first.id && height() === 48) full = true;
      if (e.activeUnitId === second.id && height() !== 48) uninterrupted = false;
      await new Promise(requestAnimationFrame);
    }
    await cast;
    return { full, uninterrupted, end: height() };
  });
  expect(heights).toEqual({ full: true, uninterrupted: true, end: 0 });
});
