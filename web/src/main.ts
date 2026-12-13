import '@fontsource-variable/eb-garamond/wght.css';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import '@fontsource-variable/inter/wght.css';
import './styles.css';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { CombatEngine, getEffectiveSanityTier } from './engine';
import { iconSvg, type IconName } from './icons';
import type { Ability, AbilityKind, Combatant } from './types';

/* =====================================================================
   BATTLE HUD — Visual-First ("Show, Don't Tell")
   - Zero overlays on ability artwork.
   - Zero redundant labels or pill badges ("3/5", "SINGLE FOE", "ACTING").
   - Action & reaction teach mechanics: hovering/selecting medallions previews
     cooldowns and on-stage damage directly; hovering turn portraits
     spotlights units on stage.
   - Details stay one deliberate gesture away (hover tooltip, tapping a hero,
     holding or right-clicking an enemy, or a turn-portrait click).
   ===================================================================== */

type ShrineChoice = 'brazier' | 'rations' | 'reliquary';
type Status = { icon: IconName; color: string; name: string; desc: string; turns?: number };

const HOLD_PEEK = 320;
const KINDS: AbilityKind[] = ['basic', 'skill', 'ultimate'];
const TITLE_KEYS = ['assets/bg/ult_crimson.jpg', 'assets/bg/ult_duelist.jpg', 'assets/bg/ult_bodyguard.jpg'];

/** Standardized icon sizes (at 1280x720 design px, scaled with --ui; 24px strict floor). */
const ICON_SM = 24;
const ICON_MD = 28;
const ICON_LG = 34;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (u: Combatant) => Math.max(0, Math.min(100, (u.currentHP / Math.max(1, u.maxHP)) * 100));

/** Bold and color-code combat keywords consistently across tooltips, Profile modal, and Battle Menu. */
const KEYWORD_RULES: Array<[RegExp, string]> = [
  [/\b(Party Lifesteal|Lifesteal)\b/g, 'kw-heal'],
  [/\b(Guard)\b/g, 'kw-guard'],
  [/\b(Ward)\b/g, 'kw-ward'],
  [/\b(Composure)\b/g, 'kw-comp'],
  [/\b(Torchlight)\b/g, 'kw-torch'],
  [/(\bMarked\b|10% of max health)/g, 'kw-mark'],
  [/\b(Allies|Ally)\b/g, 'kw-ally'],
  [/\b(Strike|Execute|Crit|Foes|Foe)\b/g, 'kw-dmg']
];
function formatKeywords(text: string): string {
  let out = text;
  for (const [re, cls] of KEYWORD_RULES) {
    out = out.replace(re, `<strong class="kw ${cls}">$1</strong>`);
  }
  return out;
}
function formatLines(desc: string): string {
  return desc
    .split('\n')
    .filter(Boolean)
    .map((line) => `<div class="tip-line">${formatKeywords(line)}</div>`)
    .join('');
}

async function bootstrap() {
  const engine = new CombatEngine();
  const stage = new BattleStage(engine);
  const stageHost = document.getElementById('stage-host')!;
  const ui = document.getElementById('ui-layer')!;
  const root = document.documentElement;
  // Pixi draws floating numbers in the serif face, so make sure it is ready first.
  await document.fonts.load('700 28px "EB Garamond Variable"').catch(() => undefined);
  await stage.mount(stageHost);

  stageHost.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    root.style.setProperty('--ui', Math.max(0.62, Math.min(1.5, s)).toFixed(3));
  };
  fit();
  window.addEventListener('resize', fit);
  const uiScale = () => parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;

  // ---------- layers ----------
  const worldL = el('div', 'layer');
  const lbT = el('div', 'lb t');
  const lbB = el('div', 'lb b');
  const hud = el('div', 'layer');
  const modalL = el('div', 'layer');
  const screens = el('div', 'layer');
  const overlay = el('div', 'layer pass');
  ui.append(worldL, lbT, lbB, hud, modalL, screens, overlay);

  // ---------- Top-center: Floating Turn Ribbon + Subtle Horizontal Torchlight Bar ----------
  const rail = el('div', 'rail obj z');
  rail.setAttribute('aria-label', 'Turn Order');

  const torchWrap = el(
    'div',
    'torch-wrap obj z',
    `<span class="flame-ic">${iconSvg('flame', { size: ICON_SM, color: '#f2c874' })}</span>
     <div class="torch-track"><div class="torch-fill"></div></div>
     <div class="torch-tip" role="tooltip"></div>`
  );
  const torchFill = torchWrap.querySelector<HTMLElement>('.torch-fill')!;
  const torchTip = torchWrap.querySelector<HTMLElement>('.torch-tip')!;

  // ---------- Top-Right: Menu & Sound Icon Buttons (56x56px, 28px icons) ----------
  const util = el('div', 'util obj z');
  const menuBtn = el('button', 'ubtn', iconSvg('gear', { size: ICON_MD }));
  menuBtn.setAttribute('aria-label', 'Battle Menu');
  const muteBtn = el('button', 'ubtn', iconSvg('volume2', { size: ICON_MD }));
  muteBtn.setAttribute('aria-label', 'Toggle sound');
  util.append(menuBtn, muteBtn);

  // ---------- Bottom-Center: Circular Cooldown Action Bar (No SP) ----------
  const actionBar = el('div', 'action-bar obj z');
  const cardTip = el('div', 'card-tip panel');
  cardTip.setAttribute('role', 'tooltip');
  const cardRow = el('div', 'card-row');
  actionBar.append(cardTip, cardRow);

  hud.append(rail, torchWrap, util, actionBar);

  let suppressUntil = 0;
  let hoveredCardKind: AbilityKind | null = null;

  // ---------- touch hold helper (no intermediate peek tooltip; hold goes straight to action) ----------
  interface Hold {
    tap?: () => void;
    peek?: () => void;
    release?: () => void;
    sheet?: () => void;
  }
  function holdable(target: HTMLElement, h: Hold) {
    let t1 = 0;
    let state: 'idle' | 'down' | 'peek' | 'sheet' = 'idle';
    target.addEventListener('contextmenu', (ev) => {
      if (h.sheet) {
        ev.preventDefault();
        h.sheet();
      }
    });
    target.addEventListener('pointerdown', (ev) => {
      sound.unlock();
      if (ev.button === 2) {
        if (h.sheet) {
          ev.preventDefault();
          h.sheet();
        }
        return;
      }
      ev.stopPropagation();
      state = 'down';
      try { target.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
      if (h.peek) t1 = window.setTimeout(() => { state = 'peek'; h.peek?.(); }, HOLD_PEEK);
      else if (h.sheet) t1 = window.setTimeout(() => { state = 'sheet'; h.sheet?.(); }, HOLD_PEEK);
    });
    const up = (ok: boolean) => {
      clearTimeout(t1);
      if (state === 'down' && ok) h.tap?.();
      if (state === 'peek') h.release?.();
      if (state === 'peek' || state === 'sheet') suppressUntil = performance.now() + 380;
      state = 'idle';
    };
    target.addEventListener('pointerup', (ev) => { if (ev.button !== 2) up(true); });
    target.addEventListener('pointercancel', () => up(false));
  }

  // ---------- statuses & intent (active only; intent hidden unless revealed) ----------
  const statuses = (u: Combatant): Status[] => {
    const out: Status[] = [];
    if (u.markedTurns > 0) out.push({ icon: 'crosshair', color: '#e87882', name: 'Marked', desc: 'Takes 20% more damage.', turns: u.markedTurns });
    if (u.shield > 0) out.push({ icon: 'shield', color: '#e6c373', name: `Ward ${u.shield}`, desc: 'Absorbs damage before vitality.' });
    const protector = u.guardedBy ? engine.unitById(u.guardedBy) : undefined;
    if (protector && protector.currentHP > 0) out.push({ icon: 'shield', color: '#6ec4be', name: 'Guarded', desc: `${protector.name} intercepts single-target attacks.` });
    if (u.atkBuffTurns > 0) out.push({ icon: 'arrowUp', color: '#e6c373', name: 'Heightened', desc: '25% more damage dealt.', turns: u.atkBuffTurns });
    if (u.isHero) {
      const tier = getEffectiveSanityTier(u);
      if (tier === 'afflicted') out.push({ icon: 'skull', color: '#e87882', name: 'Frenzied', desc: 'Strikes harder; unnerves allies each turn.' });
      else if (tier === 'virtuous') out.push({ icon: 'crown', color: '#e6c373', name: 'Stalwart', desc: 'Resolve holds. Strikes harder.' });
      else if (tier === 'frayed') out.push({ icon: 'brain', color: '#b490e8', name: 'Frayed', desc: 'Nerves strained. Strikes a little harder.' });
    }
    if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: '#d082d8', name: 'Unbound', desc: 'Sanctum wrath awakened.' });
    return out;
  };

  const intentLine = (u: Combatant) => {
    if (u.isHero) return '';
    if (!u.intentRevealed) return '<div class="st-row"><em>Intent hidden.</em></div>';
    const i = u.nextIntent;
    const dmg = Math.round(i.damage * (engine.torchlight < 40 ? 1.2 : 1));
    const what =
      i.type === 'strike'
        ? `Strikes one hero (~${dmg})`
        : i.type === 'dread'
          ? `Strikes one hero (~${dmg}) and erodes composure`
          : i.type === 'aoeDread'
            ? `Strikes every hero (~${dmg}) and erodes composure`
            : `Passes judgment on every hero (~${dmg})`;
    return `<div class="st-row">${iconSvg('eye', { size: ICON_SM, color: '#c9a35e' })}<div><b>${what}.</b></div></div>`;
  };

  const torchCopy = (t: number) =>
    t < 40
      ? { name: 'Failing', desc: 'The dark deepens. Blows land harder, on both sides.' }
      : t < 50
        ? { name: 'Guttering', desc: 'The flame gutters. Dread weighs heavier on the mind.' }
        : { name: 'Steady', desc: 'The lantern burns steady.' };

  // ---------- abilities (unified cooldowns, zero SP) ----------
  const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
    kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
  const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;

  const deny = (cardEl: HTMLElement) => {
    cardEl.classList.remove('deny');
    void cardEl.offsetWidth;
    cardEl.classList.add('deny');
  };

  function showCardTip(kind: AbilityKind | null) {
    hoveredCardKind = kind;
    if (!kind || !engine.isPlayerTurn || !engine.activeHero) {
      cardTip.classList.remove('on');
      return;
    }
    const hero = engine.activeHero;
    const a = hero.abilities.find((x) => x.kind === kind);
    const cardRef = cards.find((x) => x.kind === kind);
    if (!a || !cardRef) {
      cardTip.classList.remove('on');
      return;
    }
    const cd = cooldownOf(hero, a.kind);
    const cdHtml =
      cd > 0
        ? `<span class="cd-pill">${iconSvg('hourglass', { size: ICON_SM, color: '#f2d59a' })}${cd}</span>`
        : '';
    // Center tooltip directly above the hovered medallion, instantly (zero delay / zero glide)
    const slot = cardRef.el.parentElement!;
    const centerX = slot.offsetLeft + slot.offsetWidth / 2;
    cardTip.style.left = `${centerX}px`;
    cardTip.innerHTML = `<div class="tip-hd"><h4>${a.name}</h4>${cdHtml}</div><div class="tip-body">${formatLines(a.description)}</div>`;
    cardTip.classList.add('on');
  }

  interface CardRef {
    kind: AbilityKind;
    el: HTMLElement;
    img: HTMLImageElement;
    charge: HTMLElement | null;
    lastCd: number | null;
    heroId: string | null;
  }
  const cdMax = new Map<string, number>();

  const tapCard = (kind: AbilityKind, cardEl: HTMLElement) => {
    const hero = engine.activeHero;
    if (!engine.isPlayerTurn || !hero) return;
    const a = hero.abilities.find((x) => x.kind === kind);
    if (!a) return;
    if (!canUse(hero, a)) {
      deny(cardEl);
      return;
    }
    sound.playCardSelect();
    if (engine.selectedAbilityKind === kind) void engine.confirmSelectedAbility();
    else engine.selectAbility(kind, false);
  };

  const cards: CardRef[] = KINDS.map((kind) => {
    const slot = el('div', 'card-slot');
    // Circular medallion containing ONLY clean artwork (plus visual charge fill for skill & ultimate).
    const hasCharge = kind === 'skill' || kind === 'ultimate';
    const c = el(
      'button',
      `card ${kind}`,
      `<div class="clip"><img class="art" alt="" draggable="false"/>${hasCharge ? '<div class="charge"><img alt="" draggable="false"/></div>' : ''}</div>`
    );
    c.type = 'button';

    slot.append(c);
    cardRow.appendChild(slot);

    const ref: CardRef = {
      kind,
      el: c,
      img: c.querySelector('.art') as HTMLImageElement,
      charge: c.querySelector('.charge') as HTMLElement | null,
      lastCd: null,
      heroId: null
    };

    c.addEventListener('pointerenter', () => showCardTip(kind));
    c.addEventListener('pointerleave', () => { if (hoveredCardKind === kind) showCardTip(null); });
    c.addEventListener('focus', () => showCardTip(kind));
    c.addEventListener('blur', () => { if (hoveredCardKind === kind) showCardTip(null); });

    holdable(c, {
      tap: () => tapCard(kind, c),
      peek: () => showCardTip(kind),
      release: () => showCardTip(null)
    });
    return ref;
  });

  // ---------- Centered Combatant Profile Modal ----------
  let profileWrap: HTMLElement | null = null;
  function openProfile(id: string) {
    closeMenu();
    const u = engine.unitById(id);
    if (!u) return;
    closeProfile();
    const tier = getEffectiveSanityTier(u);
    const st = statuses(u);

    profileWrap = el('div', 'backdrop');
    profileWrap.setAttribute('role', 'dialog');
    profileWrap.setAttribute('aria-modal', 'true');
    profileWrap.setAttribute('aria-label', u.name);

    const abilitiesHtml = u.abilities.length
      ? `<div class="sec-title">Abilities</div>${u.abilities
          .map((a) => {
            const cd = cooldownOf(u, a.kind);
            const cdTag =
              cd > 0
                ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: '#f2d59a' })}${cd}</span>`
                : a.cooldownTurns
                  ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: '#8f8270' })}${a.cooldownTurns}</span>`
                  : '';
            const orb = a.cardArt ? `<img class="ab-orb" src="${a.cardArt}" alt=""/>` : '';
            return `<div class="profile-ab ${a.cardArt ? '' : 'no-art'}">
              ${orb}
              <div>
                <div class="ab-head"><b>${a.name}</b>${cdTag}</div>
                <div class="ab-lines">${formatLines(a.description)}</div>
              </div>
            </div>`;
          })
          .join('')}`
      : '';

    const intentHtml = !u.isHero ? `<div class="sec-title">Intent</div>${intentLine(u)}` : '';

    profileWrap.innerHTML = `<section class="profile panel z">
      <div class="profile-left">
        <div class="portrait-box"><img src="${u.portraitPath}" alt="${u.name}"/></div>
        <h3>${u.name}</h3>
        <div class="sub">${u.title}</div>
        <div class="profile-hp ${u.isHero ? '' : 'foe'}"><i style="width:${pct(u)}%"></i></div>
        <div class="profile-stats">
          <div class="kv-row"><span>Vitality</span><b>${u.currentHP} / ${u.maxHP}</b></div>
          ${u.shield > 0 ? `<div class="kv-row"><span>Ward</span><b>${u.shield}</b></div>` : ''}
          <div class="kv-row"><span>Speed</span><b>${u.speed}</b></div>
          ${u.isHero ? `<div class="kv-row"><span>Composure</span><b>${cap(tier)}</b></div>` : `<div class="kv-row"><span>Attack</span><b>${u.attack}</b></div>`}
        </div>
      </div>
      <div class="profile-right">
        <button type="button" class="close-btn" aria-label="Close">${iconSvg('x', { size: ICON_SM })}</button>
        ${
          st.length
            ? `<div class="sec-title">Statuses</div>${st
                .map(
                  (s) =>
                    `<div class="st-row">${iconSvg(s.icon, { size: ICON_SM, color: s.color })}<div><b>${s.name}${s.turns ? ` (${s.turns}t)` : ''}</b><br/><em>${s.desc}</em></div></div>`
                )
                .join('')}`
            : ''
        }
        ${intentHtml}
        ${abilitiesHtml}
      </div>
    </section>`;

    modalL.appendChild(profileWrap);
    profileWrap.addEventListener('pointerdown', (ev) => { if (ev.target === profileWrap) closeProfile(); });
    profileWrap.querySelector('.close-btn')!.addEventListener('click', () => closeProfile());
    if (engine.screen === 'battle') renderBattle();
  }
  function closeProfile() {
    if (!profileWrap) return;
    profileWrap.remove();
    profileWrap = null;
    if (engine.screen === 'battle') renderBattle();
  }

  // ---------- Pixi stage combatant hooks (tap heroes to inspect; hold or right-click enemies to inspect directly) ----------
  stage.onRightClickUnit = (id) => {
    sound.unlock();
    sound.playCardSelect();
    openProfile(id);
  };
  stage.onHoldUnit = (id) => {
    sound.unlock();
    sound.playCardSelect();
    openProfile(id);
  };
  stage.onHoldEndUnit = () => {
    suppressUntil = performance.now() + 300;
  };
  stage.onTapUnit = (id) => {
    if (performance.now() < suppressUntil) return;
    const u = engine.unitById(id);
    if (!u || u.currentHP <= 0) return;
    const a = engine.selectedAbility;
    if (!engine.isPlayerTurn || !a) {
      if (u.isHero) { sound.playCardSelect(); openProfile(id); }
      return;
    }
    const scope = a.targetScope;
    const enemyScope = scope === 'singleEnemy' || scope === 'allEnemies';
    // Tapping a hero when not targeting allies immediately opens their Profile modal!
    if (u.isHero && enemyScope) {
      sound.playCardSelect();
      openProfile(id);
      return;
    }
    const hl = engine.highlightedTargetIds;
    const all = scope === 'allEnemies' || scope === 'allAllies';
    if (hl.has(id) && (all || engine.selectedTargetId === id)) {
      void engine.confirmSelectedAbility();
      return;
    }
    if (!u.isHero && !enemyScope) {
      sound.playCardSelect();
      engine.selectAbility('basic', false);
      if (engine.selectedTargetId !== id && engine.selectedAbility?.targetScope !== 'allEnemies') engine.tapUnit(id);
      return;
    }
    if (u.isHero !== !enemyScope || all) return;
    engine.tapUnit(id);
  };

  // ---------- Floating Turn Ribbon (zero labels underneath) ----------
  function renderRail() {
    if (engine.screen !== 'battle') return;
    const order = engine.turnOrderPreview;
    const alive = (id: string) => (engine.unitById(id)?.currentHP ?? 0) > 0;
    const thisRound = (engine.activeUnitId && alive(engine.activeUnitId) ? 1 : 0) + engine.turnQueue.filter(alive).length;
    const key = `${order.join()}|${thisRound}`;
    if (rail.dataset.key === key) return;
    rail.dataset.key = key;

    rail.innerHTML = order
      .map((id, i) => {
        const u = engine.unitById(id)!;
        const tick = i === thisRound && i > 0 ? '<i class="rd" aria-hidden="true"></i>' : '';
        return `${tick}<button type="button" class="coin ${u.isHero ? '' : 'foe'} ${i === 0 ? 'now' : ''}" data-id="${id}" aria-label="${u.name}"><img class="p" src="${u.portraitPath}" alt=""/></button>`;
      })
      .join('');

    rail.querySelectorAll<HTMLElement>('.coin').forEach((c) => {
      const id = c.dataset.id!;
      c.addEventListener('pointerenter', () => {
        stage.setHoveredUnit(id);
      });
      c.addEventListener('pointerleave', () => {
        stage.setHoveredUnit(null);
      });
      holdable(c, {
        tap: () => { sound.playCardSelect(); openProfile(id); },
        sheet: () => openProfile(id)
      });
    });
  }

  // ---------- Utility icon wiring ----------
  function syncMuteUI() {
    muteBtn.innerHTML = iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_MD });
    muteBtn.setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound');
  }
  syncMuteUI();
  muteBtn.addEventListener('click', () => {
    sound.unlock();
    sound.toggleMute();
    syncMuteUI();
  });

  // ---------- Lightweight Battle Menu Modal ----------
  let menuWrap: HTMLElement | null = null;
  function openMenu() {
    if (menuWrap) {
      closeMenu();
      return;
    }
    closeProfile();
    const r = engine.activeRelic;
    menuWrap = el('div', 'backdrop');
    menuWrap.setAttribute('role', 'dialog');
    menuWrap.setAttribute('aria-modal', 'true');
    menuWrap.setAttribute('aria-label', 'Battle Menu');

    menuWrap.innerHTML = `<section class="menu-modal panel z">
      <div class="menu-hd">
        <h3>Menu</h3>
        <button type="button" class="close-btn" aria-label="Close Menu">${iconSvg('x', { size: ICON_SM })}</button>
      </div>
      ${r ? `<div class="menu-relic"><b>${r.name}</b><p>${r.description}</p></div>` : ''}
      <div class="menu-actions">
        <button type="button" class="btn" id="m-resume">Resume</button>
        <button type="button" class="btn" id="m-sound">${sound.muted ? 'Sound Off' : 'Sound On'}</button>
        <button type="button" class="btn" id="m-restart">Restart Run</button>
        <button type="button" class="btn" id="m-title">Return to Title</button>
      </div>
    </section>`;

    modalL.appendChild(menuWrap);
    menuWrap.addEventListener('pointerdown', (ev) => { if (ev.target === menuWrap) closeMenu(); });
    menuWrap.querySelector('.close-btn')!.addEventListener('click', () => closeMenu());
    menuWrap.querySelector('#m-resume')!.addEventListener('click', () => closeMenu());
    const mSound = menuWrap.querySelector<HTMLButtonElement>('#m-sound')!;
    mSound.addEventListener('click', () => {
      sound.unlock();
      sound.toggleMute();
      syncMuteUI();
      mSound.textContent = sound.muted ? 'Sound Off' : 'Sound On';
    });
    menuWrap.querySelector('#m-restart')!.addEventListener('click', () => {
      sound.playCardSelect();
      closeMenu();
      engine.startNewRun();
    });
    menuWrap.querySelector('#m-title')!.addEventListener('click', () => {
      sound.playCardSelect();
      closeMenu();
      engine.screen = 'title';
      renderUI();
    });
    if (engine.screen === 'battle') renderBattle();
  }
  function closeMenu() {
    if (!menuWrap) return;
    menuWrap.remove();
    menuWrap = null;
    if (engine.screen === 'battle') renderBattle();
  }
  menuBtn.addEventListener('click', () => {
    sound.unlock();
    sound.playCardSelect();
    openMenu();
  });

  function syncTorchBar() {
    const t = engine.torchlight;
    const tc = torchCopy(t);
    const r = engine.activeRelic;
    torchFill.style.width = `${t}%`;
    torchWrap.classList.toggle('low', t >= 40 && t < 50);
    torchWrap.classList.toggle('fail', t < 40);
    torchTip.innerHTML = `<h4>Torchlight: ${tc.name}</h4><p>${tc.desc}</p>${
      r ? `<div class="relic-note">${r.name}</div>` : ''
    }`;
  }

  // ---------- on-stage health bars & status icons (statuses sit ABOVE bars, >= 24px icons) ----------
  const flash = new Map<string, number>();
  const statusIcons = (u: Combatant) =>
    statuses(u)
      .filter((st) => !st.name.startsWith('Ward'))
      .map((st) => `<span title="${st.name}">${iconSvg(st.icon, { size: ICON_SM, color: st.color })}${st.turns ? `<b>${st.turns}</b>` : ''}</span>`)
      .join('');

  function renderWorld() {
    const player = engine.screen === 'battle' && engine.isPlayerTurn && !profileWrap && !menuWrap;
    const now = performance.now();
    const previews = player ? engine.targetPreviews : new Map();
    for (const [id, until] of flash) if (until <= now) flash.delete(id);

    const keep = new Set<string>();
    const living = engine.screen === 'battle' && !profileWrap && !menuWrap
      ? engine.allUnits.filter((u) => u.currentHP > 0)
      : [];

    for (const u of living) {
      const id = u.id;
      const p = previews.get(id);
      const isPreviewed = Boolean(p);
      const isAnimated = flash.has(id);
      const isInjured = u.currentHP / Math.max(1, u.maxHP) < 0.5;
      const showBar = isPreviewed || isAnimated || isInjured;
      const stHtml = statusIcons(u);
      if (!showBar && !stHtml) continue;

      keep.add(id);
      const w = pct(u);
      let fill = w;
      let prev = '';
      const chips: string[] = [];

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - Math.max(0, p.predictedDamage - u.shield));
        fill = (after / u.maxHP) * 100;
        prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: ICON_SM, color: '#ffb3a8' })}</span>`);
      }
      if (p?.selfCost) {
        const after = Math.max(1, u.currentHP - p.selfCost);
        fill = (after / u.maxHP) * 100;
        prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
      }
      if (p?.predictedHeal) {
        const aw = Math.min(100, ((u.currentHP + p.predictedHeal) / u.maxHP) * 100);
        prev = `<i class="p heal-p" style="left:${w}%;width:${aw - w}%"></i>`;
      }
      if (p?.guards) chips.push(`<span class="ward">${iconSvg('shield', { size: ICON_SM, color: '#6ec4be' })}</span>`);

      const ward = u.shield + (p?.predictedShield ?? 0);
      let a = worldL.querySelector<HTMLElement>(`.anchor[data-tube="${id}"]`);
      if (!a) {
        a = el('div', 'anchor');
        a.dataset.tube = id;
        worldL.prepend(a);
      }

      const target = player && engine.highlightedTargetIds.has(id);
      const topRow = `${stHtml}${chips.join('')}`;

      a.innerHTML = `<div class="wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}">
        ${topRow ? `<div class="wbar-top">${topRow}</div>` : ''}
        ${showBar ? `<div class="track"><i class="f" style="width:${fill}%"></i>${prev}${ward ? `<i class="w ${p?.predictedShield ? 'p-ward' : ''}" style="width:${Math.min(38, (ward / u.maxHP) * 100)}%"></i>` : ''}</div>` : ''}
      </div>`;
    }

    worldL.querySelectorAll<HTMLElement>('.anchor[data-tube]').forEach((a) => {
      if (!keep.has(a.dataset.tube!)) a.remove();
    });
    placeTubes();
  }

  function placeTubes() {
    const s = uiScale();
    worldL.querySelectorAll<HTMLElement>('.anchor[data-tube]').forEach((a) => {
      const p = stage.unitAnchor(a.dataset.tube!, 118 * s);
      if (!p) return;
      a.style.left = `${p.x}px`;
      a.style.top = `${Math.max(62 * s, p.artTop - 20 * s)}px`;
    });
  }
  const loop = () => {
    if (engine.screen === 'battle' && worldL.childElementCount) placeTubes();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---------- Battle render ----------
  let lastActive: string | null = null;
  let lastEventId = -1;
  function renderBattle() {
    const hero = engine.activeHero;
    const player = engine.isPlayerTurn;
    const watching = !!engine.activeUnitId && !engine.activeUnitId.startsWith('hero_');
    root.style.setProperty('--lb', watching ? '48px' : '0px');
    root.style.setProperty('--lamp', (0.76 + (engine.torchlight / 100) * 0.32).toFixed(2));
    const away = !player || !!profileWrap || !!menuWrap;
    actionBar.classList.toggle('away', away);
    renderRail();
    syncTorchBar();

    if (hero) {
      for (const c of cards) {
        const a = hero.abilities.find((x) => x.kind === c.kind);
        if (!a) continue;
        if (c.heroId !== hero.id) {
          c.img.src = a.cardArt;
          c.heroId = hero.id;
          c.lastCd = null;
        }
        const sel = player && engine.selectedAbilityKind === c.kind;
        const usable = canUse(hero, a);
        c.el.classList.toggle('sel', sel);
        c.el.classList.toggle('dark', !usable);
        c.el.setAttribute('aria-label', a.name);

        if ((c.kind === 'skill' || c.kind === 'ultimate') && c.charge) {
          const cd = cooldownOf(hero, c.kind);
          const cdKey = `${hero.id}:${c.kind}`;
          const max = Math.max(cdMax.get(cdKey) ?? 0, cd, a.cooldownTurns ?? (c.kind === 'skill' ? 2 : 4));
          cdMax.set(cdKey, max);
          const sameHero = c.lastCd !== null;
          (c.charge.firstElementChild as HTMLImageElement).src = a.cardArt;
          c.charge.style.height = `${cd > 0 ? (1 - cd / max) * 100 : 100}%`;
          c.el.classList.toggle('cooling', cd > 0);
          if (sameHero && c.lastCd! > 0 && cd === 0) {
            c.el.classList.remove('charged');
            void c.el.offsetWidth;
            c.el.classList.add('charged');
          }
          c.lastCd = cd;
        }
      }
    }

    if (engine.activeUnitId !== lastActive) {
      lastActive = engine.activeUnitId;
      showCardTip(null);
    }

    const ev = engine.latestAnimationEvent;
    if (ev && ev.id !== lastEventId) {
      lastEventId = ev.id;
      const struck = [...new Set([ev.actorId, ...ev.targetIds, ...ev.floatingTexts.map((f) => f.targetId)])];
      setTimeout(() => {
        if (engine.screen !== 'battle') return;
        const until = performance.now() + 1300;
        for (const id of struck) flash.set(id, until);
        renderWorld();
        setTimeout(() => { if (engine.screen === 'battle') renderWorld(); }, 1350);
      }, 235);
    }

    renderWorld();
  }

  // ---------- Cinematic overlays ----------
  let ultShown = false;
  let slipFor: unknown = null;
  let phaseFor: unknown = null;
  function renderOverlays() {
    const ult = engine.activeUltimateBanner;
    if (ult && !ultShown) {
      ultShown = true;
      overlay.querySelector('.ult')?.remove();
      overlay.appendChild(
        el(
          'div',
          'ult',
          `<div class="art" style="background-image:url(${ult.artPath})"></div><div class="bt"></div><div class="bb"></div><div class="nm">${ult.abilityName}</div>`
        )
      );
    } else if (!ult && ultShown) {
      ultShown = false;
      overlay.querySelector('.ult')?.remove();
    }
    const res = engine.activeResolveEvent;
    if (res !== slipFor) {
      slipFor = res;
      for (const n of overlay.querySelectorAll('.slip')) n.remove();
      if (res) {
        overlay.appendChild(
          el(
            'div',
            `slip panel obj z ${res.isVirtuous ? '' : 'is-bad'}`,
            `<img src="${res.portraitPath}" alt=""/><div><h3>${res.title}</h3><p>${res.subtitle}</p></div>`
          )
        );
      }
    }
    const ph = engine.activePhaseBanner;
    if (ph !== phaseFor) {
      phaseFor = ph;
      for (const n of overlay.querySelectorAll('.phase')) n.remove();
      if (ph) {
        overlay.appendChild(el('div', 'phase z', `<div class="k">${ph.bossName}</div><h2>${cap(ph.title.toLowerCase())}</h2><p>${ph.subtitle}</p>`));
      }
    }
  }

  // ---------- Title Screen (pure art + title + Begin) ----------
  let keyIdx = 0;
  let keyTimer = 0;
  let shrinePick: ShrineChoice = 'brazier';

  function renderTitle() {
    screens.innerHTML = `<div class="screen title">
      <div class="key"></div>
      <div class="veil"></div>
      <div class="util obj z"><button type="button" class="ubtn" id="t-sound" aria-label="Toggle sound">${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_MD })}</button></div>
      <div class="title-lockup z">
        <h1>Veil<br/><em>of Embers</em></h1>
        <div class="actions"><button type="button" class="btn" id="t-go">Begin</button></div>
      </div>
    </div>`;
    const k = screens.querySelector<HTMLElement>('.key')!;
    const draw = () => (k.style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`);
    draw();
    clearInterval(keyTimer);
    keyTimer = window.setInterval(() => {
      keyIdx = (keyIdx + 1) % TITLE_KEYS.length;
      draw();
    }, 5200);
    screens.querySelector('#t-go')!.addEventListener('click', () => {
      sound.unlock();
      sound.playCardSelect();
      engine.startNewRun();
    });
    const tSound = screens.querySelector<HTMLButtonElement>('#t-sound')!;
    tSound.addEventListener('click', () => {
      sound.unlock();
      sound.toggleMute();
      syncMuteUI();
      tSound.innerHTML = iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_MD });
    });
  }

  // ---------- Shrine Screen (Visual-only Party Strip + Dynamic Spotlight + Minimal Emblems) ----------
  function shrinePartyStrip(): string {
    const torchColor = engine.torchlight < 40 ? '#e87882' : engine.torchlight < 50 ? '#e69852' : '#f0c878';
    return `<div class="shrine-party obj z">
      ${engine.heroes
        .map((h) => {
          const dead = h.currentHP <= 0;
          const tier = getEffectiveSanityTier(h);
          return `<div class="shrine-hero ${dead ? 'fallen' : tier}">
            <img src="${h.portraitPath}" alt="${h.name}"/>
            <div class="bar"><i style="width:${pct(h)}%"></i></div>
          </div>`;
        })
        .join('')}
      <div class="shrine-flame" title="Torchlight">${iconSvg('flame', { size: ICON_MD, color: torchColor })}</div>
    </div>`;
  }

  function renderShrine() {
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    const OFFERS: Record<ShrineChoice, { ic: IconName; t: string; cta: string; hx: string; hy: string; detail: string }> = {
      brazier: {
        ic: 'campfire',
        t: 'Kindle the Brazier',
        cta: 'Kindle',
        hx: '17%',
        hy: '58%',
        detail: 'Restores the flame and steadies every hero.'
      },
      rations: {
        ic: 'bowlFood',
        t: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        hx: '44%',
        hy: '55%',
        detail: fallenHero ? 'Raises the fallen and mends the living.' : 'Mends every hero’s wounds.'
      },
      reliquary: {
        ic: 'crown',
        t: 'Shatter the Reliquary',
        cta: 'Claim',
        hx: '75%',
        hy: '46%',
        detail: 'Claim the Crown of Gilded Thorns. Every hero loses composure.'
      }
    };

    if (engine.shrineResultText) {
      screens.innerHTML = `<div class="screen shrine">
        <div class="key" style="background-image:url(assets/bg/bg_shrine.jpg)"></div>
        <div class="dark" style="--hx:50%;--hy:50%"></div>
        ${shrinePartyStrip()}
        <div class="shrine-dock obj z">
          <div class="shrine-cap"><h2>Oath Sealed</h2><p>${engine.shrineResultText}</p></div>
          <button type="button" class="btn" id="s-go">Ascend</button>
        </div>
      </div>`;
      screens.querySelector('#s-go')!.addEventListener('click', () => {
        sound.playCardSelect();
        engine.continueFromShrine();
      });
      return;
    }

    const o = OFFERS[shrinePick];
    const ids = Object.keys(OFFERS) as ShrineChoice[];
    screens.innerHTML = `<div class="screen shrine">
      <div class="key" style="background-image:url(assets/bg/bg_shrine.jpg)"></div>
      <div class="dark" style="--hx:${o.hx};--hy:${o.hy}"></div>
      ${shrinePartyStrip()}
      <div class="shrine-dock obj z">
        <div class="shrine-cap"><h2>${o.t}</h2><p>${o.detail}</p></div>
        <div class="shrine-emblems">
          ${ids
            .map(
              (id) => `<button type="button" class="offer ${id === shrinePick ? 'sel' : ''}" data-id="${id}" aria-label="${OFFERS[id].t}">
                ${iconSvg(OFFERS[id].ic, { size: ICON_LG })}
              </button>`
            )
            .join('')}
        </div>
        <button type="button" class="btn" id="s-confirm">${o.cta}</button>
      </div>
    </div>`;

    const darkEl = screens.querySelector<HTMLElement>('.dark')!;
    const capH = screens.querySelector<HTMLElement>('.shrine-cap h2')!;
    const capP = screens.querySelector<HTMLElement>('.shrine-cap p')!;
    screens.querySelector('#s-confirm')!.addEventListener('click', () => {
      sound.playCardSelect();
      engine.chooseShrine(shrinePick);
    });
    screens.querySelectorAll<HTMLElement>('.offer').forEach((btn) => {
      const id = btn.dataset.id as ShrineChoice;
      btn.addEventListener('pointerenter', () => {
        darkEl.style.setProperty('--hx', OFFERS[id].hx);
        darkEl.style.setProperty('--hy', OFFERS[id].hy);
        capH.textContent = OFFERS[id].t;
        capP.textContent = OFFERS[id].detail;
      });
      btn.addEventListener('pointerleave', () => {
        darkEl.style.setProperty('--hx', OFFERS[shrinePick].hx);
        darkEl.style.setProperty('--hy', OFFERS[shrinePick].hy);
        capH.textContent = OFFERS[shrinePick].t;
        capP.textContent = OFFERS[shrinePick].detail;
      });
      btn.addEventListener('click', () => {
        sound.playCardSelect();
        if (shrinePick === id) engine.chooseShrine(id);
        else {
          shrinePick = id;
          renderShrine();
        }
      });
    });
  }

  // ---------- Result Screen ----------
  function renderResult() {
    const win = engine.screen === 'victory';
    const s = engine.stats;
    screens.innerHTML = `<div class="screen result">
      <div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.jpg' : 'assets/bg/bg_nave_stage.jpg'})"></div>
      <div class="result-center z">
        <b>${win ? 'Victory' : 'Defeat'}</b>
        <div class="stats">${s.totalRounds} rounds, ${s.totalDamageDealt} damage dealt</div>
        <button type="button" class="btn" id="r-go">Descend Again</button>
      </div>
    </div>`;
    screens.querySelector('#r-go')!.addEventListener('click', () => {
      sound.playCardSelect();
      engine.startNewRun();
    });
  }

  // ---------- Frame sync ----------
  let current: string | null = null;
  function renderUI() {
    stage.sync();
    renderOverlays();
    const battle = engine.screen === 'battle';
    hud.style.display = battle ? '' : 'none';
    worldL.style.display = battle ? '' : 'none';
    if (!battle) root.style.setProperty('--lb', '0px');
    if (battle) {
      if (current !== 'battle') {
        clearInterval(keyTimer);
        screens.innerHTML = '';
        lastActive = null;
      }
      renderBattle();
    } else {
      flash.clear();
      closeProfile();
      closeMenu();
      const sig = engine.screen === 'shrine' ? `shrine:${engine.shrineResultText ?? ''}` : engine.screen;
      if (sig !== current) {
        if (engine.screen === 'title') renderTitle();
        else if (engine.screen === 'shrine') {
          shrinePick = 'brazier';
          renderShrine();
        } else renderResult();
      }
      current = sig;
      return;
    }
    current = 'battle';
  }

  // ---------- Keyboard controls ----------
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      sound.unlock();
      sound.toggleMute();
      syncMuteUI();
      return;
    }
    if (e.key === 'Escape') {
      if (profileWrap) { closeProfile(); return; }
      if (menuWrap) { closeMenu(); return; }
      showCardTip(null);
      if (engine.screen === 'battle') openMenu();
      return;
    }
    if (engine.screen !== 'battle') return;
    if (profileWrap || menuWrap) return;
    if (!engine.isPlayerTurn) return;

    const kind = ({ '1': 'basic', '2': 'skill', '3': 'ultimate' } as Record<string, AbilityKind>)[e.key];
    if (kind) {
      const hero = engine.activeHero;
      const a = hero?.abilities.find((x) => x.kind === kind);
      const c = cards.find((x) => x.kind === kind)!;
      if (hero && a && !canUse(hero, a)) {
        deny(c.el);
        return;
      }
      sound.playCardSelect();
      engine.selectAbility(kind, true);
    } else if (e.key === 'd' || e.key === 'D' || e.key === 'Tab' || e.key === 'ArrowRight') {
      e.preventDefault();
      engine.cycleTarget(1);
    } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
      e.preventDefault();
      engine.cycleTarget(-1);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      void engine.confirmSelectedAbility();
    }
  });

  engine.subscribe(renderUI);

  const params = new URLSearchParams(window.location.search);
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

  // Debug and e2e hooks.
  Object.assign(window, { __VEIL_ENGINE__: engine, __VEIL_STAGE__: stage });
}

bootstrap();
