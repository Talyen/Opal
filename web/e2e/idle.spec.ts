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
      const index = actor['motionFrame'];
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
    return actor.sprite.texture === actor['cast'].texture && actor['motionFrame'] >= 0;
  })).toBe(true);
});

test('standard battles use the static sprite and skip the trial sheets', async ({ page }) => {
  const sheets: string[] = [];
  page.on('request', r => { if (r.url().includes('/assets/animations/')) sheets.push(r.url()); });
  await open(page, '?battle=1');
  expect(sheets).toEqual([]);
  expect(await page.evaluate(() => window.__VEIL_STAGE__['actors'].get('hero_duelist')!['motionFrame'])).toBe(-1);
});

test('Riposte holds a wide stance, then returns through Lunge with bounded decoded strips', async ({ page }) => {
  await open(page, '?battle=1&seed=8&idle=1');
  const bar = page.locator('.lb.b');
  await page.locator('.card.skill').click();
  await expect(bar).toHaveCSS('height', '0px');
  await page.locator('.card.skill').click();
  await page.waitForTimeout(350);
  await expect(bar).toHaveCSS('height', '0px');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.waitForFunction(() => {
    const a = window.__VEIL_STAGE__['actors'].get('hero_duelist')!;
    return a['motion'] === 'riposte' && a['motionFrame'] === 47;
  });
  await page.keyboard.press('Enter');
  const result = await page.evaluate(async () => {
    const a = window.__VEIL_STAGE__['actors'].get('hero_duelist')!;
    const oldTexture = a.sprite.texture;
    let attack = false;
    let enemyBars = false;
    let heroBars = false;
    let counterBars = false;
    let peak = 0;
    while (window.__VEIL_ENGINE__.activeUnitId !== 'hero_bodyguard') {
      await new Promise(requestAnimationFrame);
      const id = window.__VEIL_ENGINE__.activeActionActorId;
      const bars = document.querySelector('.lb.b')!.getBoundingClientRect().height > 0;
      if (id?.startsWith('enemy_') && bars) enemyBars = true;
      if (id === 'hero_crimson' && bars) heroBars = true;
      if (id === 'hero_duelist' && bars) counterBars = true;
      const pages = a['playback']!['pages'];
      peak = Math.max(pages.size, peak);
      if (a['motion'] === 'lunge' && a['motionFrame'] >= 0) attack = true;
      if (a.sprite.texture !== a['cast'].texture || a.mask !== a.sprite.hitArea) throw new Error('stale frame');
    }
    return { peak, attack, enemyBars, heroBars, counterBars, released: oldTexture.destroyed };
  });
  expect(result).toEqual({ peak: 2, attack: true, enemyBars: true, heroBars: false, counterBars: true, released: true });
  // The engine hands over on a fixed timer, but the Lunge clock starts only once
  // its first strip decodes, so a busy machine can finish the follow-through
  // a few frames into the next turn.
  await page.waitForFunction(() => window.__VEIL_STAGE__['actors'].get('hero_duelist')!['motion'] === 'idle', null, { timeout: 1000 });
  await expect(bar).toHaveCSS('height', '0px');
});

test('consecutive enemies keep the cinematic bars until the next hero', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const heights = await page.evaluate(async () => {
    const e = window.__VEIL_ENGINE__;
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
