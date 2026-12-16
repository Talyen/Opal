import '@fontsource-variable/eb-garamond/wght.css';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import '@fontsource-variable/inter/wght.css';
import './styles.css';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { BOSS_NODE, CombatEngine, SHRINE_NODE } from './engine';
import { duelistActionMs } from './motion';
import { KEYWORDS } from './keywords';
import { runRng, seededRng, seedFromQuery } from './rng';
import { createBattleHud } from './ui/battleHud';
import type { UiContext } from './ui/context';
import { el } from './ui/dom';
import { battleDelay, bindOrientation } from './ui/orientation';
import { bindKeyboard } from './ui/keyboard';
import { createModals, type Modals } from './ui/modals';
import { createOverlays } from './ui/overlays';
import { createEventScreen } from './ui/screens/event';
import { renderResult } from './ui/screens/result';
import { createTitleScreen } from './ui/screens/title';

/* =====================================================================
   BATTLE HUD — Visual-First ("Show, Don't Tell")
   - Zero overlays on ability artwork.
   - Zero redundant labels or pill badges ("3/5", "SINGLE FOE", "ACTING").
   - Action & reaction teach mechanics: hovering/selecting medallions previews
     cooldowns and on-stage damage directly; hovering turn portraits
     spotlights units on stage.
   - Details stay one deliberate gesture away (hover tooltip, tapping a hero,
     holding or right-clicking an enemy, or a turn-portrait click).
   Screens and HUD pieces live in ui/; this file wires them to the engine.
   ===================================================================== */

async function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  // ?seed=<int> replays the same variance and enemy targeting.
  const seed = seedFromQuery(window.location.search);
  const engine = new CombatEngine({
    ...(seed === null ? {} : runRng(seed)),
    delay: battleDelay,
    actionMs: duelistActionMs
  });
  // Independent scenery rolls keep combat replays unchanged.
  const sceneryRng = seed === null ? Math.random : seededRng(seed ^ 0x5343454e);
  const stage = new BattleStage(engine, sceneryRng);
  const stageHost = document.getElementById('stage-host')!;
  const ui = document.getElementById('ui-layer')!;
  const root = document.documentElement;
  // Keyword colors are content-owned (keywords.ts); expose them to CSS as --kw-<id>.
  for (const k of Object.values(KEYWORDS)) root.style.setProperty(`--kw-${k.id}`, k.color);
  // Pixi draws floating numbers in the serif face, so make sure it is ready first.
  await Promise.all([
    document.fonts.load('700 28px "EB Garamond Variable"').catch(() => undefined),
    sound.prepareBattle(),
    stage.mount(stageHost)
  ]);

  bindOrientation(stage);
  stageHost.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    const ui = Math.max(0.62, Math.min(1.5, s));
    root.style.setProperty('--ui', ui.toFixed(3));
    // In portrait the HUD and dialogs can use the space above and below the formation.
    const narrow = window.innerWidth < 660;
    const portrait = narrow && window.innerHeight >= window.innerWidth;
    const hand = Math.min(1, window.innerWidth / 450, window.innerHeight / 720);
    root.style.setProperty('--hand-scale', hand.toFixed(3));
    // The choice row can compress horizontally, but its action must fit short landscapes.
    const pick = Math.min(narrow ? 1 : 1.5, window.innerHeight / (portrait ? 940 : 720),
      window.innerWidth / (narrow ? 610 : 1060));
    root.style.setProperty('--pick-scale', pick.toFixed(3));
  };
  fit();
  window.addEventListener('resize', fit);

  // ---------- layers ----------
  const worldL = el('div', 'layer');
  const lbT = el('div', 'lb t');
  const lbB = el('div', 'lb b');
  const hud = el('div', 'layer');
  const modalL = el('div', 'layer');
  const screens = el('div', 'layer');
  const overlay = el('div', 'layer pass');
  const veil = el('div', 'screen-veil pass');
  ui.append(worldL, lbT, lbB, hud, modalL, screens, overlay, veil);

  const flashVeil = () => {
    veil.classList.remove('flash');
    void veil.offsetWidth;
    veil.classList.add('flash');
  };

  const ctx: UiContext = { engine, stage, root, gate: { suppressUntil: 0 } };
  let modals: Modals | null = null;
  const battleHud = createBattleHud(ctx, { hud, world: worldL }, () => modals!);
  modals = createModals(ctx, modalL, {
    onLayoutChange: () => { if (engine.screen === 'battle') battleHud.render(); }
  });
  const renderOverlays = createOverlays(engine, stage, overlay);
  const titleScreen = createTitleScreen(engine, screens);
  const eventScreen = createEventScreen(engine, screens, () => stage.currentBackdrop);

  // Enter or Space presses the one button on the title and result screens. Captured first and
  // stopped there, so the battle that starts cannot read the same key as a cast.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (engine.screen !== 'title' && engine.screen !== 'victory' && engine.screen !== 'defeat') return;
    const go = screens.querySelector<HTMLButtonElement>('#t-go, #r-go');
    if (!go) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) go.click();
  }, { capture: true });

  // ---------- Frame sync ----------
  let current: string | null = null;
  let lastScreen: string | null = null;
  function renderUI() {
    stage.sync();
    renderOverlays();
    const battle = engine.screen === 'battle';
    hud.style.display = battle ? '' : 'none';
    worldL.style.display = battle ? '' : 'none';
    root.classList.toggle('watching', engine.inEnemySequence);
    if (lastScreen !== null && lastScreen !== engine.screen) flashVeil();
    lastScreen = engine.screen;
    if (battle) {
      if (current !== 'battle') {
        titleScreen.stop();
        screens.innerHTML = '';
        battleHud.reset();
      }
      battleHud.render();
      current = 'battle';
      return;
    }
    battleHud.clear();
    modals!.closeAll();
    const atEvent = engine.screen === 'shrine' || engine.screen === 'reward';
    const sig = atEvent ? eventScreen.signature() : engine.screen;
    if (sig !== current) {
      if (engine.screen === 'title') titleScreen.render();
      else if (atEvent) eventScreen.enter();
      else renderResult(engine, screens, stage.currentBackdrop);
    }
    current = sig;
  }

  bindKeyboard(engine, battleHud, modals);
  engine.subscribe(renderUI);

  // Debug entry points: /?battle=1, /?spoils=1, /?shrine=1 (injured party), /?boss=1.
  if (params.get('battle') === '1') {
    engine.startNewRun();
  } else if (params.get('boss') === '1') {
    engine.startNewRun();
    engine.startNode(BOSS_NODE);
  } else if (params.get('spoils') === '1') {
    engine.startNewRun();
    engine.startNode(2);
  } else if (params.get('shrine') === '1') {
    engine.startNewRun();
    engine.heroes[0].currentHP = 8;
    engine.heroes[1].sanity = 4;
    engine.startNode(SHRINE_NODE);
  } else {
    renderUI();
  }

  document.getElementById('preparing')?.remove();
  // Debug and e2e hooks.
  Object.assign(window, { __OPALESCENT_ENGINE__: engine, __OPALESCENT_STAGE__: stage });
}

bootstrap();
