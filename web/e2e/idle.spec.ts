import clips from '../src/duelistMotion.json' with { type: 'json' };
import { expect, open, test, unitPoint, waitForPlayerTurn } from './fixtures';

test('the Duelist idle loops with a matching cast texture, hit mask and planted feet', async ({ page }) => {
  await open(page, '?battle=1&seed=2');
  const result = await page.evaluate(async (length) => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const quarters = new Set<number>();
    const frames = new Set();
    const masks = new Set();
    const anchors = new Set();
    // Measure a full loop from the first rendered frame. Decode speed varies by GPU.
    const start = actor.inspectMotion().frame;
    let wrapped = false;
    let previous = -1;
    while (!wrapped || previous < start) {
      await new Promise(requestAnimationFrame);
      const info = actor.inspectMotion();
      if (actor.sprite.texture !== info.castTexture || !actor.mask || actor.sprite.hitArea !== actor.mask) {
        throw new Error('Animation layers out of sync');
      }
      if (info.frame < 0) continue;
      quarters.add(Math.floor(4 * info.frame / length));
      frames.add(actor.sprite.texture);
      masks.add(actor.mask);
      anchors.add(info.contacts.join());
      const index = info.frame;
      if (previous > index) wrapped = true;
      previous = index;
    }
    return { quarters: quarters.size, frames: frames.size, masks: masks.size, anchors: anchors.size };
  }, clips.idle.cells * clips.idle.paths.length);
  // Check progress across the whole clip independently of the host's frame rate.
  expect(result.quarters).toBe(4);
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
  await page.waitForFunction(() => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const info = actor.inspectMotion();
    return info.motion === 'idle' && info.frame >= 0 && actor.sprite.texture === info.castTexture;
  });
});

test('idle keeps advancing when decoding takes longer than a strip', async ({ page }) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args) {
        const bitmap = await Reflect.apply(target, receiver, args);
        // Hold a real decoded strip longer than its two frames at 24 fps.
        if (args[0] instanceof Blob) await new Promise(resolve => setTimeout(resolve, 180));
        return bitmap;
      }
    });
  });
  await open(page, '?battle=1&seed=2');
  await page.waitForFunction((cells) => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    return actor.inspectMotion().frame >= cells * 2;
  }, clips.idle.cells, { timeout: 10_000 });
});

test('Riposte holds a wide stance, then returns through Lunge with bounded decoded strips', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const bar = page.locator('.lb.b');
  const skill = page.locator('.card.skill');
  await skill.click();
  await expect(skill).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
  await skill.click();
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.waitForFunction(() => {
    const info = window.__OPALESCENT_STAGE__.actor('hero_duelist')!.inspectMotion();
    return info.motion === 'riposte' && info.frame === 47;
  });
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
  const result = await page.evaluate(async () => {
    const e = window.__OPALESCENT_ENGINE__;
    const a = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const oldTexture = a.sprite.texture;
    // Begin sampling in the same task as the cast. Control can return before
    // the Lunge follow-through has finished decoding and evicted the guard.
    const cast = e.confirmSelectedAbility();
    let attack = false;
    let enemyBars = false;
    let heroBars = false;
    let counterBars = false;
    let peak = 0;
    while (true) {
      await new Promise(requestAnimationFrame);
      const id = e.activeActionActorId;
      const bars = document.querySelector('.lb.b')!.getBoundingClientRect().height > 0;
      if (id?.startsWith('enemy_') && bars) enemyBars = true;
      if (id === 'hero_crimson' && bars) heroBars = true;
      if (id === 'hero_duelist' && bars) counterBars = true;
      const info = a.inspectMotion();
      peak = Math.max(info.decodedStrips, peak);
      if (info.motion === 'lunge' && info.frame >= 0) attack = true;
      if (a.sprite.texture !== info.castTexture || a.mask !== a.sprite.hitArea) throw new Error('stale frame');
      if (e.activeUnitId === 'hero_bodyguard' && info.motion === 'idle' && info.frame >= 0) break;
    }
    await cast;
    return { peak, attack, enemyBars, heroBars, counterBars, released: oldTexture.destroyed };
  });
  // At most two strips stay decoded. A late frame can miss the moment both are held.
  const { peak, ...rest } = result;
  expect(peak).toBeGreaterThanOrEqual(1);
  expect(peak).toBeLessThanOrEqual(2);
  expect(rest).toEqual({ attack: true, enemyBars: true, heroBars: false, counterBars: true, released: true });
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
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
