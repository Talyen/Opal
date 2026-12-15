import { expect, test as base, type Page } from '@playwright/test';
import type { CombatEngine } from '../src/engine';
import type { BattleStage } from '../src/BattleStage';

declare global {
  interface Window {
    __OPALESCENT_ENGINE__: CombatEngine;
    __OPALESCENT_STAGE__: BattleStage;
  }
}

/**
 * Every test fails on uncaught page errors, console errors, or same-origin requests
 * that fail or return 4xx/5xx (missing art, bad asset paths).
 */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      const local = (url: string) => url.startsWith(baseURL!);
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
      page.on('requestfailed', (r) => { if (local(r.url())) problems.push(`failed: ${r.url()}`); });
      page.on('response', (r) => { if (local(r.url()) && r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true }
  ]
});

export { expect };

/** Load a page and wait until the engine is up and, in battle, the player can act. */
export async function open(page: Page, query = '') {
  await page.goto(`./${query}`);
  await page.waitForFunction((fromTitle) => {
    const e = window.__OPALESCENT_ENGINE__;
    return e && (fromTitle ? e.screen === 'title' : e.screen === 'shrine' || e.screen === 'reward' || e.isPlayerTurn);
  }, !query);
}

export function waitForPlayerTurn(page: Page, heroId?: string) {
  return page.waitForFunction(
    (id) => {
      const e = window.__OPALESCENT_ENGINE__;
      return e.screen === 'battle' && e.isPlayerTurn && (!id || e.activeUnitId === id);
    },
    heroId,
    { timeout: 15_000 }
  );
}

export const state = (page: Page) =>
  page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    return {
      screen: e.screen,
      node: e.currentNodeIndex,
      round: e.roundNumber,
      active: e.activeUnitId,
      busy: e.isBusy,
      player: e.isPlayerTurn,
      kind: e.selectedAbilityKind,
      target: e.selectedTargetId,
      inspected: e.inspectedUnitId,
      torchlight: e.torchlight,
      hp: Object.fromEntries(e.allUnits.map((u) => [u.id, u.currentHP])),
      enemies: e.enemies.map((u) => u.id)
    };
  });

/**
 * Page coordinates of a point inside a combatant's visible art, from the stage's own
 * layout: centred on the feet, `depth` of the way down from the top of the art (the head
 * at ~0.1 stays clear of a larger foreground combatant standing in front).
 */
export async function unitPoint(page: Page, id: string, depth = 0.4) {
  // A fixed delay can expire before the actor finishes moving on a slow renderer.
  await page.waitForFunction((uid) => {
    // After a viewport resize the CSS box can update before Pixi's drawing buffer.
    const canvas = document.querySelector<HTMLCanvasElement>('#stage-host canvas')!;
    const density = Math.min(window.devicePixelRatio, 2);
    if (canvas.width !== Math.round(innerWidth * density) || canvas.height !== Math.round(innerHeight * density)) return false;
    const a = window.__OPALESCENT_STAGE__.actor(uid);
    return a && Math.abs(a.root.x - a.targetX) < 1 && Math.abs(a.root.y - a.targetY) < 1 &&
      Math.abs(a.currentScale - a.targetScale) < 0.01;
  }, id);
  const p = await page.evaluate(([uid, d]) => {
    const a = window.__OPALESCENT_STAGE__.unitAnchor(uid);
    const box = document.querySelector('#stage-host canvas')!.getBoundingClientRect();
    return a && { x: box.left + a.x, y: box.top + a.artTop + (a.y - a.artTop) * d };
  }, [id, depth] as const);
  expect(p, `no stage anchor for ${id}`).not.toBeNull();
  return p!;
}
