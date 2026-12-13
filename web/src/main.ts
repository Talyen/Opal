import './styles.css';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { CombatEngine, getEffectiveSanityTier } from './engine';
import { iconSvg, IconName } from './icons';
import { Ability, AbilityKind, Combatant } from './types';

/* =====================================================================
   BATTLE HUD — Visual-First ("Show, Don't Tell")
   - Zero overlays on ability artwork.
   - Zero redundant labels or pill badges ("3/5", "SP", "SINGLE FOE", "ACTING").
   - Action & reaction teach mechanics: hovering/selecting cards previews
     SP diamonds and on-stage damage directly; hovering turn portraits
     spotlights units on stage.
   - Details stay one deliberate gesture away (lingering hover, right-click,
     turn-portrait click, or Journal).
   ===================================================================== */

type ShrineChoice = 'brazier' | 'rations' | 'reliquary';
type Status = { icon: IconName; color: string; name: string; desc: string; turns?: number };
type JTab = 'company' | 'bestiary' | 'chronicle';

const HOLD_PEEK = 320;
const HOLD_SHEET = 1000;
const CARD_TIP_DELAY = 260;
const KINDS: AbilityKind[] = ['basic', 'skill', 'ultimate'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const TITLE_KEYS = ['assets/bg/ult_crimson.jpg', 'assets/bg/ult_duelist.jpg', 'assets/bg/ult_bodyguard.jpg'];
const PLACE: Record<number, string> = { 1: 'The Nave', 2: 'The Shrine', 3: 'The Sanctum' };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (u: Combatant) => Math.max(0, Math.min(100, (u.currentHP / Math.max(1, u.maxHP)) * 100));

async function bootstrap() {
  const engine = new CombatEngine();
  const stage = new BattleStage(engine);
  const stageHost = document.getElementById('stage-host')!;
  const ui = document.getElementById('ui-layer')!;
  const root = document.documentElement;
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

  // ---------- Top-center: Floating Turn Ribbon (no box wrapper) ----------
  const rail = el('div', 'rail obj z');
  rail.setAttribute('aria-label', 'Turn Order');

  // ---------- Top-right: Two Quiet Floating Icons ----------
  const util = el('div', 'util obj z');
  const jbtn = el('button', 'ubtn', iconSvg('book', { size: 16 }));
  jbtn.setAttribute('aria-label', 'Journal');
  const muteBtn = el('button', 'ubtn', iconSvg('volume2', { size: 16 }));
  muteBtn.setAttribute('aria-label', 'Toggle sound');
  util.append(jbtn, muteBtn);

  // ---------- Bottom-center: Clean Action Bar (zero card overlays, zero box chrome) ----------
  const actionBar = el('div', 'action-bar obj z');
  const cardTip = el('div', 'card-tip panel');
  cardTip.setAttribute('role', 'tooltip');
  const actionTitle = el('div', 'action-title');
  const cardRow = el('div', 'card-row');
  const gemsEl = el('div', 'gems', Array.from({ length: 5 }, () => '<span class="gem"></span>').join(''));
  const gemEls = [...gemsEl.children] as HTMLElement[];
  actionBar.append(cardTip, actionTitle, cardRow, gemsEl);

  hud.append(rail, util, actionBar);

  let suppressUntil = 0;
  let hoveredUnitId: string | null = null;
  let hoveredCardKind: AbilityKind | null = null;
  let cardTipTimer = 0;

  // ---------- touch hold helper (desktop uses hover + click + right-click) ----------
  interface Hold {
    tap?: () => void;
    peek?: () => void;
    release?: () => void;
    sheet?: () => void;
  }
  function holdable(target: HTMLElement, h: Hold) {
    let t1 = 0;
    let t2 = 0;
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
      if (h.sheet) t2 = window.setTimeout(() => { state = 'sheet'; h.release?.(); h.sheet?.(); }, HOLD_SHEET);
    });
    const up = (ok: boolean) => {
      clearTimeout(t1);
      clearTimeout(t2);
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
    return `<div class="st-row">${iconSvg('eye', { size: 14, color: '#c9a35e' })}<div><b>${what}.</b></div></div>`;
  };

  const torchCopy = (t: number) =>
    t < 40
      ? { name: 'Failing', desc: 'The dark deepens. Blows land harder, on both sides.' }
      : t < 50
        ? { name: 'Guttering', desc: 'The flame gutters. Dread weighs heavier on the mind.' }
        : { name: 'Steady', desc: 'The lantern burns steady.' };

  // ---------- abilities ----------
  const canUse = (hero: Combatant, a: Ability) =>
    a.kind === 'basic' || (a.kind === 'skill' && engine.skillPoints >= 1) || (a.kind === 'ultimate' && hero.ultimateCooldown === 0);

  const deny = (cardEl: HTMLElement, spShort = false) => {
    cardEl.classList.remove('deny');
    void cardEl.offsetWidth;
    cardEl.classList.add('deny');
    if (spShort) {
      gemsEl.classList.remove('deny');
      void gemsEl.offsetWidth;
      gemsEl.classList.add('deny');
    }
  };

  function showCardTip(kind: AbilityKind | null, immediate = false) {
    clearTimeout(cardTipTimer);
    hoveredCardKind = kind;
    updateSpPreview();
    if (!kind || !engine.isPlayerTurn || !engine.activeHero) {
      cardTip.classList.remove('on');
      actionTitle.classList.remove('hush');
      return;
    }
    const reveal = () => {
      const hero = engine.activeHero;
      const a = hero?.abilities.find((x) => x.kind === kind);
      if (!hero || !a || !engine.isPlayerTurn || hoveredCardKind !== kind) return;
      cardTip.innerHTML = `<h4>${a.name}</h4><p>${a.description}</p>`;
      cardTip.classList.add('on');
      actionTitle.classList.add('hush');
    };
    if (immediate) reveal();
    else cardTipTimer = window.setTimeout(reveal, CARD_TIP_DELAY);
  }

  interface CardRef {
    kind: AbilityKind;
    el: HTMLElement;
    img: HTMLImageElement;
    castLink: HTMLButtonElement;
    cdNum: HTMLElement | null;
    charge: HTMLElement | null;
    lastCd: number | null;
    heroId: string | null;
  }
  const ultMax = new Map<string, number>();

  const tapCard = (kind: AbilityKind, cardEl: HTMLElement) => {
    const hero = engine.activeHero;
    if (!engine.isPlayerTurn || !hero) return;
    const a = hero.abilities.find((x) => x.kind === kind);
    if (!a) return;
    if (!canUse(hero, a)) {
      deny(cardEl, a.kind === 'skill' && engine.skillPoints < 1);
      return;
    }
    sound.playCardSelect();
    if (engine.selectedAbilityKind === kind) void engine.confirmSelectedAbility();
    else engine.selectAbility(kind, false);
  };

  const cards: CardRef[] = KINDS.map((kind) => {
    const slot = el('div', 'card-slot');
    // Card itself contains ONLY the clean 3:4 artwork (plus visual charge fill for ultimate). Zero overlaid text or badges.
    const c = el(
      'button',
      `card ${kind}`,
      `<img class="art" alt="" draggable="false"/>${kind === 'ultimate' ? '<div class="charge"><img alt="" draggable="false"/></div>' : ''}`
    );
    c.type = 'button';

    const foot = el('div', 'slot-foot');
    const castLink = el('button', 'cast-link', 'Cast') as HTMLButtonElement;
    castLink.type = 'button';
    castLink.addEventListener('click', (ev) => {
      ev.stopPropagation();
      sound.unlock();
      if (engine.selectedAbilityKind === kind) void engine.confirmSelectedAbility();
    });
    foot.appendChild(castLink);

    let cdNum: HTMLElement | null = null;
    if (kind === 'ultimate') {
      cdNum = el('span', 'cd-num');
      foot.appendChild(cdNum);
    }

    slot.append(c, foot);
    cardRow.appendChild(slot);

    const ref: CardRef = {
      kind,
      el: c,
      img: c.querySelector('.art') as HTMLImageElement,
      castLink,
      cdNum,
      charge: c.querySelector('.charge') as HTMLElement | null,
      lastCd: null,
      heroId: null
    };

    c.addEventListener('pointerenter', () => showCardTip(kind, false));
    c.addEventListener('pointerleave', () => { if (hoveredCardKind === kind) showCardTip(null); });
    c.addEventListener('focus', () => showCardTip(kind, false));
    c.addEventListener('blur', () => { if (hoveredCardKind === kind) showCardTip(null); });

    holdable(c, {
      tap: () => tapCard(kind, c),
      peek: () => showCardTip(kind, true),
      release: () => showCardTip(null)
    });
    return ref;
  });

  // ---------- SP preview (purely visual reaction on the 5 diamonds) ----------
  let lastSp: number | null = null;
  function updateSpPreview() {
    const hero = engine.activeHero;
    const player = engine.isPlayerTurn;
    const previewKind = hoveredCardKind ?? engine.selectedAbilityKind;
    const previewAb = hero?.abilities.find((x) => x.kind === previewKind);
    const d = player && hero && previewAb && canUse(hero, previewAb) ? previewAb.spDelta : 0;
    const sp = engine.skillPoints;
    gemEls.forEach((g, i) => {
      const on = i < sp;
      g.classList.toggle('lit', on);
      g.classList.toggle('spend', d < 0 && on && i >= sp + d);
      g.classList.toggle('gain', d > 0 && !on && i < sp + d);
      if (lastSp !== null && on && i >= lastSp) {
        g.classList.remove('flare');
        void g.offsetWidth;
        g.classList.add('flare');
      }
    });
    lastSp = sp;
  }

  // ---------- compact unit peek (touch-hold only) ----------
  let unitTipWrap: HTMLElement | null = null;
  function showUnitTip(id: string) {
    if (drawerWrap || journalWrap) return;
    const u = engine.unitById(id);
    const a = stage.unitAnchor(id);
    if (!u || !a || u.currentHP <= 0) return;
    hideUnitTip();
    const s = uiScale();
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cardW = 218 * s;
    const x = u.isHero
      ? Math.min(a.x + 84 * s, W - cardW - 16 * s)
      : Math.max(a.x - cardW - 84 * s, 16 * s);
    const y = Math.max(76 * s, Math.min(H * 0.44, (a.fg ? H * 0.3 : a.headY) - 10 * s));

    const st = statuses(u);
    unitTipWrap = el('div', 'anchor');
    unitTipWrap.style.left = `${x}px`;
    unitTipWrap.style.top = `${y}px`;
    unitTipWrap.innerHTML = `<div class="unit-tip panel" role="tooltip">
      <h3>${u.name}</h3>
      <div class="sub">${u.title}</div>
      <div class="rule"></div>
      <div class="kv-row"><span>Vitality</span><b>${u.currentHP} / ${u.maxHP}</b></div>
      ${u.shield > 0 ? `<div class="kv-row"><span>Ward</span><b>${u.shield}</b></div>` : ''}
      ${st.length ? '<div class="rule"></div>' + st.map((x) => `<div class="st-row">${iconSvg(x.icon, { size: 13, color: x.color })}<div><b>${x.name}</b>${x.turns ? ` <em>· ${x.turns}</em>` : ''}</div></div>`).join('') : ''}
      ${!u.isHero ? `<div class="rule"></div>${intentLine(u)}` : ''}
    </div>`;
    worldL.appendChild(unitTipWrap);
  }
  function hideUnitTip() {
    if (unitTipWrap) {
      unitTipWrap.remove();
      unitTipWrap = null;
    }
  }

  // ---------- Inspect Drawer (click turn portrait / right-click / long-press) ----------
  let drawerWrap: HTMLElement | null = null;
  function openDrawer(id: string) {
    hideUnitTip();
    closeJournal();
    const u = engine.unitById(id);
    if (!u) return;
    closeDrawer();
    const tier = getEffectiveSanityTier(u);
    const st = statuses(u);

    drawerWrap = el('div', 'backdrop');
    drawerWrap.setAttribute('role', 'dialog');
    drawerWrap.setAttribute('aria-modal', 'true');
    drawerWrap.setAttribute('aria-label', u.name);

    const abilitiesHtml = u.isHero
      ? `<div class="sec-title">Abilities</div>${u.abilities
          .map((a) => `<div class="ab-item"><b>${a.name}</b><p>${a.description}</p></div>`)
          .join('')}`
      : `<div class="sec-title">Intent</div>${intentLine(u)}`;

    drawerWrap.innerHTML = `<aside class="drawer panel z">
      <div class="drawer-hd">
        <div class="portrait-box"><img src="${u.portraitPath}" alt="${u.name}"/></div>
        <div>
          <h3>${u.name}</h3>
          <div class="sub">${u.title}</div>
        </div>
        <button type="button" class="close-btn" aria-label="Close">${iconSvg('x', { size: 15 })}</button>
      </div>
      <div class="drawer-body">
        <div class="kv-row"><span>Vitality</span><b>${u.currentHP} / ${u.maxHP}</b></div>
        ${u.shield > 0 ? `<div class="kv-row"><span>Ward</span><b>${u.shield}</b></div>` : ''}
        <div class="kv-row"><span>Speed</span><b>${u.speed}</b></div>
        ${u.isHero ? `<div class="kv-row"><span>Composure</span><b>${cap(tier)}</b></div>` : ''}
        ${
          st.length
            ? `<div class="sec-title">Statuses</div>${st
                .map(
                  (s) =>
                    `<div class="st-row">${iconSvg(s.icon, { size: 14, color: s.color })}<div><b>${s.name}${s.turns ? ` · ${s.turns}` : ''}</b><br/><em>${s.desc}</em></div></div>`
                )
                .join('')}`
            : ''
        }
        ${abilitiesHtml}
      </div>
    </aside>`;

    modalL.appendChild(drawerWrap);
    drawerWrap.addEventListener('pointerdown', (ev) => { if (ev.target === drawerWrap) closeDrawer(); });
    drawerWrap.querySelector('.close-btn')!.addEventListener('click', () => closeDrawer());
    if (engine.screen === 'battle') renderBattle();
  }
  function closeDrawer() {
    if (!drawerWrap) return;
    drawerWrap.remove();
    drawerWrap = null;
    if (engine.screen === 'battle') renderBattle();
  }

  // ---------- Pixi stage combatant hooks ----------
  let unitSheetTimer = 0;
  stage.onHoverUnit = (id, hovered) => {
    if (hovered) {
      hoveredUnitId = id;
      renderWorld();
    } else if (hoveredUnitId === id) {
      hoveredUnitId = null;
      renderWorld();
    }
  };
  stage.onRightClickUnit = (id) => {
    sound.unlock();
    sound.playCardSelect();
    openDrawer(id);
  };
  stage.onHoldUnit = (id) => {
    showUnitTip(id);
    unitSheetTimer = window.setTimeout(() => openDrawer(id), HOLD_SHEET - HOLD_PEEK);
  };
  stage.onHoldEndUnit = () => {
    clearTimeout(unitSheetTimer);
    hideUnitTip();
    suppressUntil = performance.now() + 300;
  };
  stage.onTapUnit = (id) => {
    if (performance.now() < suppressUntil) return;
    const u = engine.unitById(id);
    const a = engine.selectedAbility;
    if (!u || u.currentHP <= 0 || !engine.isPlayerTurn || !a) return;
    const scope = a.targetScope;
    const hl = engine.highlightedTargetIds;
    const all = scope === 'allEnemies' || scope === 'allAllies';
    if (hl.has(id) && (all || engine.selectedTargetId === id)) {
      void engine.confirmSelectedAbility();
      return;
    }
    const enemyScope = scope === 'singleEnemy' || scope === 'blastEnemy' || scope === 'allEnemies';
    if (!u.isHero && !enemyScope) {
      sound.playCardSelect();
      engine.selectAbility('basic', false);
      if (engine.selectedTargetId !== id && engine.selectedAbility?.targetScope !== 'allEnemies') engine.tapUnit(id);
      return;
    }
    if (u.isHero !== !enemyScope || all) return;
    engine.tapUnit(id);
  };

  // ---------- Floating Turn Ribbon ----------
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
        const name = i === 0 ? `<span class="nm">${u.name}</span>` : '';
        return `${tick}<button type="button" class="coin ${u.isHero ? '' : 'foe'} ${i === 0 ? 'now' : ''}" data-id="${id}" aria-label="${u.name}"><img class="p" src="${u.portraitPath}" alt=""/>${name}</button>`;
      })
      .join('');

    rail.querySelectorAll<HTMLElement>('.coin').forEach((c) => {
      const id = c.dataset.id!;
      c.addEventListener('pointerenter', () => {
        hoveredUnitId = id;
        stage.setHoveredUnit(id);
        renderWorld();
      });
      c.addEventListener('pointerleave', () => {
        if (hoveredUnitId === id) {
          hoveredUnitId = null;
          stage.setHoveredUnit(null);
          renderWorld();
        }
      });
      holdable(c, {
        tap: () => { sound.playCardSelect(); openDrawer(id); },
        peek: () => showUnitTip(id),
        release: () => hideUnitTip(),
        sheet: () => openDrawer(id)
      });
    });
  }

  // ---------- Utility icon wiring ----------
  function syncMuteUI() {
    muteBtn.innerHTML = iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 16 });
    muteBtn.setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound');
  }
  syncMuteUI();
  muteBtn.addEventListener('click', () => {
    sound.unlock();
    sound.toggleMute();
    syncMuteUI();
  });

  // ---------- Journal / Grimoire Modal ----------
  type Entry = { where: string; text: string; bad?: boolean };
  const chronicle: Entry[] = [];
  const bestiary = new Map<string, Combatant>();
  const fallen = new Set<string>();
  const note = (text: string, bad = false) => {
    const where =
      engine.screen === 'battle'
        ? `${PLACE[engine.currentNodeIndex] ?? ''} · ${ROMAN[engine.roundNumber] ?? engine.roundNumber}`
        : PLACE[engine.currentNodeIndex] ?? '';
    chronicle.unshift({ where, text, bad });
  };
  let jTab: JTab = 'company';
  let journalWrap: HTMLElement | null = null;

  const portrait = (u: Combatant) => `<div class="portrait-box"><img src="${u.portraitPath}" alt="${u.name}"/></div>`;

  function journalPage(): string {
    if (jTab === 'company') {
      return engine.heroes
        .map((h) => {
          const ult = h.abilities.find((a) => a.kind === 'ultimate');
          return `<div class="ent">${portrait(h)}<div><h4>${h.name}<small>${h.title}</small></h4>
            <div class="kv"><span>Vitality <b>${h.currentHP} / ${h.maxHP}</b></span><span>Composure <b>${cap(getEffectiveSanityTier(h))}</b></span><span>Speed <b>${h.speed}</b></span>
            ${ult ? `<span>${ult.name} <b>${h.ultimateCooldown > 0 ? `in ${h.ultimateCooldown}` : 'ready'}</b></span>` : ''}</div>
            <div class="abg">${h.abilities.map((a) => `<div><b>${a.name}</b><p>${a.description}</p></div>`).join('')}</div></div></div>`;
        })
        .join('');
    }
    if (jTab === 'bestiary') {
      if (!bestiary.size) return '<div class="empty">No foes recorded yet.</div>';
      return [...bestiary.values()]
        .map(
          (u) => `<div class="ent">${portrait(u)}<div><h4>${u.name}<small>${u.title}</small></h4>
          <div class="kv"><span>Vitality <b>${u.maxHP}</b></span><span>Speed <b>${u.speed}</b></span><span><b>${fallen.has(u.id) ? 'Slain' : 'Standing'}</b></span></div>
          <div class="ab">${u.intentRevealed ? 'Intent revealed.' : 'Intent hidden.'}</div></div></div>`
        )
        .join('');
    }
    if (!chronicle.length) return '<div class="empty">Nothing written yet.</div>';
    return `<ul class="log">${chronicle.map((e) => `<li class="${e.bad ? 'bad' : ''}"><span>${e.where}</span><b>${e.text}</b></li>`).join('')}</ul>`;
  }

  function openJournal() {
    if (journalWrap) {
      closeJournal();
      return;
    }
    closeDrawer();
    hideUnitTip();
    const tc = torchCopy(engine.torchlight);
    const r = engine.activeRelic;
    const tabs: [JTab, string][] = [
      ['company', 'Company'],
      ['bestiary', 'Bestiary'],
      ['chronicle', 'Chronicle']
    ];
    journalWrap = el('div', 'backdrop');
    journalWrap.setAttribute('role', 'dialog');
    journalWrap.setAttribute('aria-modal', 'true');
    journalWrap.setAttribute('aria-label', 'Journal');

    journalWrap.innerHTML = `<section class="journal panel z">
      <div class="journal-hd">
        <nav>${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === jTab ? 'on' : ''}">${l}</button>`).join('')}</nav>
        <button type="button" class="close-btn" aria-label="Close Journal">${iconSvg('x', { size: 15 })}</button>
      </div>
      <div class="page">${journalPage()}</div>
      <div class="foot">
        ${iconSvg('flame', { size: 15, color: '#e6b868' })}
        <span><b style="color:var(--text)">Torchlight · ${tc.name}.</b> ${tc.desc}${r ? ` &nbsp;·&nbsp; <b style="color:var(--gold-bright)">${r.name}</b>` : ''}</span>
      </div>
    </section>`;

    modalL.appendChild(journalWrap);
    journalWrap.addEventListener('pointerdown', (ev) => { if (ev.target === journalWrap) closeJournal(); });
    journalWrap.querySelector('.close-btn')!.addEventListener('click', () => closeJournal());
    journalWrap.querySelectorAll<HTMLElement>('nav button').forEach((b) =>
      b.addEventListener('click', () => {
        jTab = b.dataset.tab as JTab;
        journalWrap!.querySelectorAll('nav button').forEach((n) => n.classList.toggle('on', n === b));
        journalWrap!.querySelector('.page')!.innerHTML = journalPage();
      })
    );
    if (engine.screen === 'battle') renderBattle();
  }
  function closeJournal() {
    if (!journalWrap) return;
    journalWrap.remove();
    journalWrap = null;
    if (engine.screen === 'battle') renderBattle();
  }
  jbtn.addEventListener('click', () => {
    sound.unlock();
    sound.playCardSelect();
    openJournal();
  });

  // ---------- Chronicle & Bestiary tracker ----------
  let lastScreen = '';
  let lastUlt: unknown = null;
  let lastRes: unknown = null;
  let lastPhase: unknown = null;
  let lastShrine: string | null = null;
  function chronicleTick() {
    const scr = engine.screen;
    if (scr === 'battle') {
      if (lastScreen !== 'battle') {
        if (engine.currentNodeIndex === 1) {
          chronicle.length = 0;
          bestiary.clear();
          fallen.clear();
        }
        note(engine.currentNodeIndex === 3 ? 'Entered the Sanctum. Its keeper wakes.' : 'Descended into the Nave.');
      }
      for (const e of engine.enemies) if (!bestiary.has(e.id)) bestiary.set(e.id, e);
      for (const u of engine.allUnits) {
        if (u.currentHP <= 0 && !fallen.has(u.id)) {
          fallen.add(u.id);
          note(`${u.name} ${u.isHero ? 'fell' : 'was slain'}.`, u.isHero);
        }
        if (u.currentHP > 0 && fallen.has(u.id) && u.isHero) fallen.delete(u.id);
      }
      const ult = engine.activeUltimateBanner;
      if (ult && ult !== lastUlt) note(`${ult.heroName} unleashed ${ult.abilityName}.`);
      lastUlt = ult;
      const res = engine.activeResolveEvent;
      if (res && res !== lastRes) note(`${res.heroName}: ${res.title}.`, !res.isVirtuous);
      lastRes = res;
      const ph = engine.activePhaseBanner;
      if (ph && ph !== lastPhase) note(`${ph.bossName}: ${cap(ph.title.toLowerCase())}.`, true);
      lastPhase = ph;
    }
    if (scr === 'shrine' && engine.shrineResultText && engine.shrineResultText !== lastShrine) note(engine.shrineResultText);
    lastShrine = engine.shrineResultText;
    if ((scr === 'victory' || scr === 'defeat') && lastScreen !== scr) {
      note(scr === 'victory' ? 'The Sanctum falls silent. Victory.' : 'The lantern goes out.', scr === 'defeat');
    }
    lastScreen = scr;
  }

  // ---------- on-stage health bars & predicted numbers ----------
  const flash = new Map<string, number>();
  const statusIcons = (u: Combatant) =>
    statuses(u)
      .filter((st) => !st.name.startsWith('Ward'))
      .map((st) => `<span title="${st.name}">${iconSvg(st.icon, { size: 11, color: st.color })}${st.turns ? `<b>${st.turns}</b>` : ''}</span>`)
      .join('');

  function renderWorld() {
    const player = engine.screen === 'battle' && engine.isPlayerTurn && !drawerWrap && !journalWrap;
    const now = performance.now();
    const previews = player ? engine.targetPreviews : new Map();
    const ids = new Set<string>(player ? engine.allUnits.filter((u) => u.currentHP > 0).map((u) => u.id) : []);
    for (const [id, until] of flash) if (until > now) ids.add(id); else flash.delete(id);
    const keep = new Set<string>();

    for (const id of ids) {
      const u = engine.unitById(id);
      if (!u || u.currentHP <= 0) continue;
      keep.add(id);
      const p = previews.get(id);
      const w = pct(u);
      let fill = w;
      let prev = '';
      const chips: string[] = [];

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - Math.max(0, p.predictedDamage - u.shield));
        fill = (after / u.maxHP) * 100;
        prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: 14, color: '#ffb3a8' })}</span>`);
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
      if (p?.guards) chips.push(`<span class="ward">${iconSvg('shield', { size: 12, color: '#6ec4be' })}</span>`);

      const ward = u.shield + (p?.predictedShield ?? 0);
      let a = worldL.querySelector<HTMLElement>(`.anchor[data-tube="${id}"]`);
      if (!a) {
        a = el('div', 'anchor');
        a.dataset.tube = id;
        worldL.prepend(a);
      }

      const target = player && engine.highlightedTargetIds.has(id);
      const hovered = hoveredUnitId === id;

      a.innerHTML = `<div class="wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''} ${hovered ? 'hov' : ''}">
        ${chips.length ? `<div class="wn">${chips.join('')}</div>` : ''}
        <div class="track"><i class="f" style="width:${fill}%"></i>${prev}${ward ? `<i class="w ${p?.predictedShield ? 'p-ward' : ''}" style="width:${Math.min(38, (ward / u.maxHP) * 100)}%"></i>` : ''}</div>
        <div class="ws">${statusIcons(u)}</div>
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
      const p = stage.unitAnchor(a.dataset.tube!, 92 * s);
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
    const away = !player || !!drawerWrap || !!journalWrap;
    actionBar.classList.toggle('away', away);
    renderRail();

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
        c.castLink.classList.toggle('on', sel && usable);

        if (c.kind === 'ultimate' && c.charge) {
          const cd = hero.ultimateCooldown;
          const max = Math.max(ultMax.get(hero.id) ?? 0, cd, a.cooldownTurns ?? 4);
          ultMax.set(hero.id, max);
          const sameHero = c.lastCd !== null;
          (c.charge.firstElementChild as HTMLImageElement).src = a.cardArt;
          c.charge.style.height = `${cd > 0 ? (1 - cd / max) * 100 : 100}%`;
          c.el.classList.toggle('cooling', cd > 0);
          if (c.cdNum) {
            c.cdNum.textContent = cd > 0 ? String(cd) : '';
            c.cdNum.style.display = cd > 0 ? '' : 'none';
          }
          if (sameHero && c.lastCd! > 0 && cd === 0) {
            c.el.classList.remove('charged');
            void c.el.offsetWidth;
            c.el.classList.add('charged');
          }
          c.lastCd = cd;
        }
      }
    }

    const sel = engine.selectedAbility;
    if (player && hero && sel) {
      actionTitle.textContent = sel.name;
    }

    updateSpPreview();

    if (engine.activeUnitId !== lastActive) {
      lastActive = engine.activeUnitId;
      hideUnitTip();
      showCardTip(null);
    }

    const ev = engine.latestAnimationEvent;
    if (ev && ev.id !== lastEventId) {
      lastEventId = ev.id;
      const struck = [...new Set([...ev.targetIds, ...ev.floatingTexts.map((f) => f.targetId)])];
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
      overlay.querySelectorAll('.slip').forEach((n) => n.remove());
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
      overlay.querySelectorAll('.phase').forEach((n) => n.remove());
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
      <div class="util obj z"><button type="button" class="ubtn" id="t-sound" aria-label="Toggle sound">${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 16 })}</button></div>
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
      tSound.innerHTML = iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 16 });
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
      <div class="shrine-flame" title="Torchlight">${iconSvg('flame', { size: 18, color: torchColor })}</div>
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
                ${iconSvg(OFFERS[id].ic, { size: 22 })}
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
        <div class="stats">${s.totalRounds} rounds · ${s.totalDamageDealt} damage dealt</div>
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
    chronicleTick();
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
      closeDrawer();
      closeJournal();
      hideUnitTip();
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
      closeDrawer();
      closeJournal();
      hideUnitTip();
      showCardTip(null);
      return;
    }
    if (engine.screen !== 'battle') return;
    if (e.key === 'j' || e.key === 'J') {
      openJournal();
      return;
    }
    if (drawerWrap || journalWrap) return;
    if (!engine.isPlayerTurn) return;

    const kind = ({ '1': 'basic', '2': 'skill', '3': 'ultimate' } as Record<string, AbilityKind>)[e.key];
    if (kind) {
      const hero = engine.activeHero;
      const a = hero?.abilities.find((x) => x.kind === kind);
      const c = cards.find((x) => x.kind === kind)!;
      if (hero && a && !canUse(hero, a)) {
        deny(c.el, a.kind === 'skill' && engine.skillPoints < 1);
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

  (window as unknown as { __VEIL_ENGINE__: CombatEngine }).__VEIL_ENGINE__ = engine;
}

bootstrap();
