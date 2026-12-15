import { expect, open, state, test, unitPoint, waitForPlayerTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await open(page, '?battle=1');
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

  await page.keyboard.press('Enter');
  await expect(page.locator('.action-bar')).toHaveClass(/\baway\b/);
  const after = await state(page);
  expect(after.hp[before.target!]).toBeLessThan(before.hp[before.target!]);
  await waitForPlayerTurn(page, 'hero_crimson');
  await expect(page.locator('.action-bar')).not.toHaveClass(/\baway\b/);
});

test('pressing a selected ability key again confirms it', async ({ page }) => {
  const before = await state(page);
  await page.keyboard.press('1');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
});

test('tapping a medallion selects it, tapping again casts', async ({ page }) => {
  const skill = page.locator('.card.skill');
  await skill.click();
  const s = await state(page);
  expect(s.kind).toBe('skill');
  expect(s.busy).toBe(false);

  await skill.click();
  expect((await state(page)).busy).toBe(true);
  await waitForPlayerTurn(page, 'hero_crimson');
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
  // The new target steps into the foreground, so find it again before confirming.
  p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).busy).toBe(true);

  // Crimson acts, then the Stalker takes its turn before the Bodyguard.
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');

  // After an enemy turn's staging, hit areas still follow the art. The selected foe now
  // stands in the foreground covering the others' bodies, so tap a background foe's head.
  p = await unitPoint(page, foes[1], 0.1);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[1]);
});

test('tapping a hero opens their profile; enemy intent stays hidden', async ({ page }) => {
  const p = await unitPoint(page, 'hero_crimson');
  await page.mouse.click(p.x, p.y);
  const dialog = page.getByRole('dialog', { name: 'Crimson' });
  await expect(dialog).toBeVisible();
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

test('Crimson uses the registry color for Leech and Leeches', async ({ page }) => {
  await page.locator('.coin[data-id="hero_crimson"]').first().click();
  const leech = page.locator('.profile .kw-leech');
  await expect(leech).toHaveCount(2);
  for (const word of await leech.all()) await expect(word).toHaveCSS('color', 'rgb(209, 136, 142)');
});

test('keyboard inspection keeps the action intact and ready abilities omit the hourglass', async ({ page }) => {
  const start = await state(page);
  await page.keyboard.press('t');
  await expect(page.locator('.torch-tip')).toBeVisible();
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
  await expect(page.locator('.card-tip')).toContainText('Deal 3 Physical damage.');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.wbar.tgt .status-icon[aria-label^="Block "]')).toHaveAttribute('aria-label', 'Block 2');
  const chunk = await page.locator('.wbar.tgt .track .p').evaluate((el: HTMLElement) => parseFloat(el.style.width));
  expect(chunk).toBeCloseTo(100 / 12);
  await expect(page.locator('.wbar.tgt .track .p')).toBeVisible();
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await expect(page.locator('.card-tip')).toContainText('Pay 1 Health.');
});

test('inspecting Block shows exact counts and fully absorbed hits never preview Health loss', async ({ page }) => {
  for (const amount of [2, 5, 20]) {
    await page.evaluate((n) => {
      const e = window.__OPALESCENT_ENGINE__;
      const target = e.unitById(e.selectedTargetId!)!;
      target.shield = n;
      target.currentHP = 1;
      e.cycleTarget(1);
      e.cycleTarget(-1);
    }, amount);
    const shield = page.locator('.wbar.tgt .status-icon[aria-label^="Block "]');
    await page.mouse.move(0, 0);
    await expect(shield.locator('svg')).toBeVisible();
    await expect(shield).toHaveText('', { useInnerText: true });
    await shield.hover();
    await expect(shield.getByRole('tooltip')).toBeVisible();
    await expect(shield.getByRole('tooltip')).toHaveText(`Block ${amount}Absorbs damage. Halves each turn.`);
    await expect(page.locator('.wbar.tgt .track .p, .wbar.tgt .dmg')).toHaveCount(0);
  }
  await page.keyboard.press('2');
  await expect(page.locator('.wbar.ally .status-icon[aria-label^="Block "]')).toHaveCount(0);
});

test('status icons reveal the active amount and effect only on inspection', async ({ page }) => {
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    const target = e.unitById(e.selectedTargetId!)!;
    target.status.bleed = 3;
    target.status.forge = 2;
    e.cycleTarget(1);
    e.cycleTarget(-1);
  });
  const icons = page.locator('.wbar.tgt .status-icon');
  await expect(icons).toHaveText(['', ''], { useInnerText: true });
  const bleed = icons.getByText('Bleed 3', { exact: true });
  await icons.last().hover();
  await expect(bleed).toBeVisible();
  await expect(icons.last().getByRole('tooltip')).toContainText('Lose 3 Health next turn, then clear.');
  await icons.first().hover();
  await expect(bleed).toBeHidden();
  await expect(icons.first().getByRole('tooltip')).toContainText('Forge adds 1 Physical and Stun damage per stack.');
  await page.mouse.move(0, 0);
  await icons.first().focus();
  await expect(icons.first().getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(icons.first().locator('.status-tip')).toBeHidden();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.isPlayerTurn)).toBe(true);
});
