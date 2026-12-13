import { expect, open, test, unitPoint, state } from './fixtures';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 900, height: 700 }
]) {
  test(`HUD stays on screen and taps still target at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, '?battle=1');

    for (const sel of ['.rail', '.torch-wrap', '.card-row', '.util']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b, sel).not.toBeNull();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(viewport.width);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(viewport.height);
    }

    const canvas = (await page.locator('#stage-host canvas').boundingBox())!;
    expect(Math.round(canvas.width)).toBe(viewport.width);
    expect(Math.round(canvas.height)).toBe(viewport.height);

    const foe = (await state(page)).enemies[1];
    const p = await unitPoint(page, foe);
    await page.mouse.click(p.x, p.y);
    expect((await state(page)).target).toBe(foe);
  });
}

test('resizing mid-battle keeps hit areas aligned', async ({ page }) => {
  await open(page, '?battle=1');
  await page.setViewportSize({ width: 1024, height: 640 });
  const foe = (await state(page)).enemies[2];
  const p = await unitPoint(page, foe);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foe);
});
