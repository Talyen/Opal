import '@fontsource-variable/eb-garamond/wght.css';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import '@fontsource-variable/inter/wght.css';
import './styles.css';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { CombatEngine } from './engine';
import { duelistActionMs } from './motion';
import { KEYWORDS } from './keywords';
import { seededRng, seedFromQuery } from './rng';
import { createBattleHud } from './ui/battleHud';
import type { UiContext } from './ui/context';
import { el } from './ui/dom';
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
  const preview = params.get('idle') === '1';
  const engine = new CombatEngine({
    rng: seed === null ? undefined : seededRng(seed),
    actionMs: preview ? duelistActionMs : undefined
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
    stage.mount(stageHost, preview)
  ]);

  stageHost.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    root.style.setProperty('--ui', Math.max(0.62, Math.min(1.5, s)).toFixed(3));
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
  ui.append(worldL, lbT, lbB, hud, modalL, screens, overlay);

  const ctx: UiContext = { engine, stage, root, gate: { suppressUntil: 0 } };
  let modals: Modals | null = null;
  const battleHud = createBattleHud(ctx, { hud, world: worldL }, () => modals!);
  modals = createModals(ctx, modalL, {
    onLayoutChange: () => { if (engine.screen === 'battle') battleHud.render(); },
    onSoundToggled: () => battleHud.syncMute(),
    onReturnToTitle: () => renderUI()
  });
  const renderOverlays = createOverlays(engine, overlay);
  const titleScreen = createTitleScreen(engine, screens, () => battleHud.syncMute());
  const eventScreen = createEventScreen(engine, screens);

  // ---------- Frame sync ----------
  let current: string | null = null;
  function renderUI() {
    stage.sync();
    renderOverlays();
    const battle = engine.screen === 'battle';
    hud.style.display = battle ? '' : 'none';
    worldL.style.display = battle ? '' : 'none';
    root.classList.toggle('watching', engine.inEnemySequence);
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
    const sig = engine.screen === 'shrine' ? eventScreen.signature() : engine.screen;
    if (sig !== current) {
      if (engine.screen === 'title') titleScreen.render();
      else if (engine.screen === 'shrine') eventScreen.enter();
      else renderResult(engine, screens);
    }
    current = sig;
  }

  bindKeyboard(engine, battleHud, modals);
  engine.subscribe(renderUI);

  // Debug entry points: /?battle=1, /?shrine=1 (injured party), /?boss=1.
  if (params.get('battle') === '1') {
    engine.startNewRun();
  } else if (params.get('boss') === '1') {
    engine.startNewRun();
    engine.startNode(3);
  } else if (params.get('shrine') === '1') {
    engine.startNewRun();
    engine.heroes[0].currentHP = 95;
    engine.heroes[1].sanity = 42;
    engine.startNode(2);
  } else {
    renderUI();
  }

  document.getElementById('preparing')?.remove();
  // Debug and e2e hooks.
  Object.assign(window, { __VEIL_ENGINE__: engine, __VEIL_STAGE__: stage });
}

bootstrap();
