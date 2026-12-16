import { expect, open, state, test, unitPoint, waitForPlayerTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await open(page, '?battle=1&seed=42');
});

test('keys 1-3 select, arrows cycle targets, and Enter casts', async ({ page }) => {
  const skill = page.locator('.card.skill');
  await page.keyboard.press('2');
  await expect(skill).toHaveClass(/\bsel\b/);
  expect((await state(page)).kind).toBe('skill');

  // The Ultimate is locked on Turn 1: pressing 3 keeps the Skill selected.
  await page.keyboard.press('3');
  expect((await state(page)).kind).toBe('skill');
  await expect(page.locator('.card.ultimate')).toHaveClass(/\bdark\b/);

  await page.keyboard.press('1');
  const before = await state(page);
  await page.keyboard.press('ArrowRight');
  const right = await state(page);
  expect(right.target).not.toBe(before.target);
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).target).toBe(before.target);
  // Shift+Tab steps back where Tab steps forward.
  await page.keyboard.press('Shift+Tab');
  const back = await state(page);
  expect(back.target).not.toBe(before.target);
  expect(back.target).not.toBe(right.target);
  await page.keyboard.press('Tab');
  expect((await state(page)).target).toBe(before.target);
  // Browser shortcuts with a modifier never select or cast.
  await page.keyboard.press('Control+2');
  expect((await state(page)).kind).toBe('basic');

  // Record the transient state during the cast, even if the next browser round trip is late.
  const hiddenDuringCast = await page.evaluateHandle(() => {
    const e = window.__OPALESCENT_ENGINE__;
    const result = { hidden: false };
    const unsubscribe = e.subscribe(() => {
      if (!e.isBusy) return;
      result.hidden = document.querySelector('.action-bar')!.classList.contains('away');
      unsubscribe();
    });
    return result;
  });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await hiddenDuringCast.jsonValue()).hidden).toBe(true);
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
  await expect(page.locator('.action-bar')).not.toHaveClass(/\baway\b/);
});

test('pressing a selected ability key again confirms it', async ({ page }) => {
  const before = await state(page);
  await page.keyboard.press('1');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
});

test('holding a medallion peeks its tooltip and releasing does not cast', async ({ page }) => {
  const skill = page.locator('.card.skill');
  const box = (await skill.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await expect(page.locator('.card-tip')).toHaveClass(/\bon\b/);
  await expect(page.locator('.card-tip h4')).toHaveText('Riposte');
  await page.mouse.up();

  const s = await state(page);
  expect(s.busy).toBe(false);
  expect(s.kind).toBe('basic');
  expect(s.active).toBe('hero_duelist');
});

test('canvas hit areas match the art: tap a foe to target, tap again to cast, through an enemy turn', async ({ page }) => {
  // Duelist targets the third foe by tapping its art, then confirms by tapping it again.
  const foes = (await state(page)).enemies;
  let p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[2]);
  p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);

  // Crimson acts, then the first minion takes its turn before the Bodyguard.
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');

  p = await unitPoint(page, foes[1], 0.4);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[1]);
});

test('tapping a hero opens their profile; enemy intent stays hidden', async ({ page }) => {
  const p = await unitPoint(page, 'hero_crimson');
  await page.mouse.click(p.x, p.y);
  const dialog = page.getByRole('dialog', { name: 'Crimson' });
  await expect(dialog).toBeVisible();
  const leech = dialog.locator('.kw-leech');
  await expect(leech).toHaveCount(2);
  for (const word of await leech.all()) await expect(word).toHaveCSS('color', 'rgb(209, 136, 142)');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Enemy profile from the turn rail never reveals the next action.
  const foe = page.locator('.rail .coin.foe').first();
  const name = await foe.getAttribute('aria-label');
  await foe.click();
  const enemyDialog = page.getByRole('dialog', { name: name! });
  await expect(enemyDialog).toBeVisible();
  await expect(enemyDialog).not.toContainText('Intent');
  await expect(enemyDialog).not.toContainText(/Strikes|judgment/);
  await expect(enemyDialog.locator('.profile-ab')).toHaveCount(2);
  await expect(enemyDialog).toContainText('Basic');
  await expect(enemyDialog).toContainText('turn cooldown');
  const keyword = enemyDialog.locator('.profile-ab .kw').first();
  await keyword.hover();
  await expect(enemyDialog.getByRole('tooltip')).toBeVisible();
  await keyword.focus();
  await expect(enemyDialog.getByRole('tooltip')).toContainText(await keyword.innerText());
  // Tapping outside the Profile closes it.
  await page.mouse.click(8, 360);
  await expect(enemyDialog).toBeHidden();
  expect((await state(page)).player).toBe(true);
});

test('Escape opens the Battle Menu, and Restart Run asks once, then starts over', async ({ page }) => {
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');

  await page.keyboard.press('Escape');
  await expect(page.locator('#m-restart')).toBeVisible();
  await expect(page.locator('.action-bar')).toHaveClass(/\baway\b/);
  // Ability keys are ignored while the menu is open.
  await page.keyboard.press('Enter');
  expect((await state(page)).busy).toBe(false);

  // The first tap asks; the second ends the run.
  await page.locator('#m-restart').click();
  await expect(page.locator('#m-restart')).toHaveText('Abandon this run?');
  expect((await state(page)).round).toBeGreaterThan(0);
  await page.locator('#m-restart').click();
  await waitForPlayerTurn(page, 'hero_duelist');
  const s = await state(page);
  expect(s.round).toBe(1);
  expect(Object.values(s.hp).every((hp) => hp > 0)).toBe(true);
  await expect(page.locator('#m-restart')).toBeHidden();
});

test('clearing the first encounter leads to spoils', async ({ page }) => {
  await page.evaluate(() => {
    for (const e of window.__OPALESCENT_ENGINE__.enemies) e.currentHP = 1;
  });
  // Duelist, Crimson's Tithe (all foes) finishes the rest.
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen === 'reward');
  await expect(page.locator('.screen.shrine .offer')).toHaveCount(3);
});

test('inspecting a cooling Ultimate and browsing profiles leaves the action intact', async ({ page }) => {
  const before = await state(page);
  await page.keyboard.press('3');
  await expect(page.locator('.card-tip.on .cd-pill')).toHaveText('2');
  await page.locator('.coin.now').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Crimson' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous combatant' }).click();
  await expect(page.getByRole('dialog', { name: 'Duelist' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect((await state(page)).target).toBe(before.target);
  expect((await state(page)).kind).toBe(before.kind);
});

test('sound shortcut keeps the menu and route in sync', async ({ page }) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('.path-marks .here.battle')).toHaveCount(1);
  await page.keyboard.press('m');
  await expect(page.locator('#m-sound')).toHaveText('Unmute');
  await page.locator('#m-sound').click();
  await expect(page.locator('#m-sound')).toHaveText('Mute');
});

test('keyboard inspection keeps the action intact and ready abilities omit the hourglass', async ({ page }) => {
  const start = await state(page);
  await page.keyboard.press('t');
  await expect(page.locator('.torch-tip')).toBeVisible();
  await expect(page.locator('.torch-tip .tip-line')).toHaveText(['Lose 1 Torch each round', 'Below 5, enemies drain 1 more Sanity']);
  await page.keyboard.press('Enter');
  await expect(page.locator('.torch-tip')).toBeHidden();
  await page.keyboard.press('p');
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.profile .cd-tag')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.rail')).toBeVisible();
  const after = await state(page);
  expect(after.active).toBe(start.active);
  expect(after.target).toBe(start.target);
  expect(after.busy).toBe(false);
});

test('ability tips use actual Forge damage and the Health floor', async ({ page }) => {
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].status.forge = 1;
    engine.heroes[1].currentHP = 2;
    engine.enemies[0].shield = 2;
  });
  await page.locator('.card.basic').hover();
  await expect(page.locator('.card-tip')).toContainText('Deal 3 Physical damage');
  // Keep the pointer clear when the next hero's medallions slide back in.
  await page.mouse.move(0, 0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.wbar.tgt .status-icon[aria-label^="Block "]')).toHaveAttribute('aria-label', 'Block 2');
  const chunk = await page.locator('.wbar.tgt .track .p').evaluate((el: HTMLElement) => parseFloat(el.style.width));
  expect(chunk).toBeCloseTo(100 / await page.evaluate(() => window.__OPALESCENT_ENGINE__.enemies[0].maxHP));
  await expect(page.locator('.wbar.tgt .track .p')).toBeVisible();
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await expect(page.locator('.card-tip .tip-line')).toHaveText(['Pay 1 Health', 'Deal 2 Bleed damage to all enemies']);
});

test('fully blocked hits spare Health and status icons disclose effects on inspection', async ({ page }) => {
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    const target = e.unitById(e.selectedTargetId!)!;
    target.status.bleed = 3;
    target.currentHP = 1;
    target.shield = 20;
    e.cycleTarget(1);
    e.cycleTarget(-1);
  });
  await expect(page.locator('.wbar.tgt .track .p, .wbar.tgt .dmg')).toHaveCount(0);
  const icons = page.locator('.wbar.tgt .status-icon');
  await expect(icons).toHaveText(['', ''], { useInnerText: true });
  const bleed = page.getByRole('button', { name: 'Bleed 3' });
  const block = page.getByRole('button', { name: 'Block 20' });
  await bleed.hover();
  await expect(bleed.getByRole('tooltip')).toContainText('Lose 3 Health next turn, then clear Bleed');
  await block.hover();
  await expect(bleed.locator('.status-tip')).toBeHidden();
  await expect(block.getByRole('tooltip')).toHaveText('Block 20Absorbs damage\nHalves each turn');
  await page.mouse.move(0, 0);
  await block.focus();
  await expect(block.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(block.locator('.status-tip')).toBeHidden();
  expect((await state(page)).active).toBe('hero_duelist');
  await page.keyboard.press('2');
  await expect(page.locator('.wbar.ally .status-icon[aria-label^="Block "]')).toHaveCount(0);
});
