import './styles.css';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { CombatEngine, getEffectiveSanityTier } from './engine';
import { iconSvg, IconName } from './icons';
import {
  CARD_FRAME, cssUrl, dressPlate, FINIAL, GEM_OFF, GEM_ON, GEM_X, MEDAL, PARCHMENT, PIP, RING32, RING64,
  ROLL, SLOT_X, TRAY_BATTLE, trayArt
} from './materials';
import { furl, makeScroll, unfurl } from './scroll';
import { Ability, AbilityKind, Combatant } from './types';

/* =====================================================================
   BATTLE HUD — one home per question (Docs/CombatDesignPrinciples.md §2)
   Who acts and who is next   → the turn rail, top centre.
   What can I do, at what cost → the command tray, bottom centre.
   What will it do, to whom    → the brief above the tray, and health bars
                                 with predicted numbers over the targets.
   Everything else is one gesture away: tap acts, press-and-hold peeks,
   keep holding opens the Folio; the Journal button opens the Journal.
   ===================================================================== */

type ShrineChoice = 'brazier' | 'rations' | 'reliquary';
type Status = { icon: IconName; color: string; name: string; desc: string; turns?: number };

const HOLD_PEEK = 320;
const HOLD_SHEET = 1100;
const KINDS: AbilityKind[] = ['basic', 'skill', 'ultimate'];
const KIND_LABEL: Record<AbilityKind, string> = { basic: 'Basic', skill: 'Skill', ultimate: 'Ultimate' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const TITLE_KEYS = ['assets/bg/ult_crimson.jpg', 'assets/bg/ult_duelist.jpg', 'assets/bg/ult_bodyguard.jpg'];
type JTab = 'company' | 'bestiary' | 'chronicle';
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

  // One scale for every HUD object, authored at 1280×720.
  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    root.style.setProperty('--ui', Math.max(0.6, Math.min(1.6, s)).toFixed(3));
  };
  fit();
  window.addEventListener('resize', fit);
  root.style.setProperty('--roll', cssUrl(ROLL));
  root.style.setProperty('--finial', cssUrl(FINIAL));
  root.style.setProperty('--parchment', PARCHMENT);
  const uiScale = () => parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;

  // ---------- layers ----------
  const worldL = el('div', 'layer');
  const lbT = el('div', 'lb t');
  const lbB = el('div', 'lb b');
  const hud = el('div', 'layer');
  const folio = el('div', 'layer');
  const floatL = el('div', 'layer');
  const screens = el('div', 'layer');
  const overlay = el('div', 'layer pass');
  ui.append(worldL, lbT, lbB, hud, folio, floatL, screens, overlay);

  const tray = el('div', 'tray obj z', `<div class="shadow"></div><img class="art" alt="" draggable="false" src="${TRAY_BATTLE}"/>`);
  const gems = el('div', 'gems', GEM_X.map((x) => `<span class="gem" style="left:${x}px"><img class="off" src="${GEM_OFF}" alt=""/><img class="on" src="${GEM_ON}" alt=""/></span>`).join(''));
  tray.appendChild(gems);
  const gemEls = [...gems.children] as HTMLElement[];
  // The brief: the chosen ability's name and one-line effect, set above the tray.
  const brief = el('div', 'brief obj z', '<b></b><span></span>');
  // The turn rail: who acts now, who comes next.
  const rail = el('div', 'rail obj z');
  const jbtn = el('button', 'jbtn obj z', `<div class="face">${iconSvg('book', { size: 20 })}</div><img class="ring" src="${RING64}" alt="" draggable="false"/>`);
  jbtn.setAttribute('aria-label', 'Journal');
  hud.append(brief, tray, rail, jbtn);

  let suppressUntil = 0;

  // ---------- one gesture: tap acts, hold peeks, keep holding opens ----------
  interface Hold { tap?: () => void; peek?: () => void; release?: () => void; sheet?: () => void; ignore?: string }
  function holdable(target: HTMLElement, h: Hold) {
    let t1 = 0;
    let t2 = 0;
    let state: 'idle' | 'down' | 'peek' | 'sheet' = 'idle';
    target.addEventListener('contextmenu', (ev) => ev.preventDefault());
    target.addEventListener('pointerdown', (ev) => {
      if (h.ignore && (ev.target as HTMLElement).closest(h.ignore)) return;
      sound.unlock();
      if (ev.button === 2 && h.sheet) { ev.preventDefault(); h.sheet(); return; }
      ev.stopPropagation();
      state = 'down';
      try { target.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
      t1 = window.setTimeout(() => { state = 'peek'; h.peek?.(); }, HOLD_PEEK);
      if (h.sheet) t2 = window.setTimeout(() => { state = 'sheet'; h.release?.(); h.sheet!(); }, HOLD_SHEET);
    });
    const up = (ok: boolean) => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (state === 'down' && ok) h.tap?.();
      if (state === 'peek') h.release?.();
      if (state === 'peek' || state === 'sheet') suppressUntil = performance.now() + 450;
      state = 'idle';
    };
    target.addEventListener('pointerup', () => up(true));
    target.addEventListener('pointercancel', () => up(false));
  }

  // ---------- statuses (only what is active; never previews) ----------
  const statuses = (u: Combatant): Status[] => {
    const out: Status[] = [];
    if (u.markedTurns > 0) out.push({ icon: 'crosshair', color: '#8a2230', name: 'Marked', desc: 'Takes 20% more damage.', turns: u.markedTurns });
    if (u.shield > 0) out.push({ icon: 'shield', color: '#7a5a22', name: `Ward ${u.shield}`, desc: 'Absorbs damage before vitality.' });
    const protector = u.guardedBy ? engine.unitById(u.guardedBy) : undefined;
    if (protector && protector.currentHP > 0) out.push({ icon: 'shield', color: '#2f6a68', name: 'Guarded', desc: `${protector.name} takes single-target attacks in their place.` });
    if (u.atkBuffTurns > 0) out.push({ icon: 'arrowUp', color: '#7a5a22', name: 'Heightened', desc: '25% more damage dealt.', turns: u.atkBuffTurns });
    if (u.isHero) {
      const tier = getEffectiveSanityTier(u);
      if (tier === 'afflicted') out.push({ icon: 'skull', color: '#8a2230', name: 'Frenzied', desc: 'Strikes harder; unnerves allies each turn.' });
      else if (tier === 'virtuous') out.push({ icon: 'crown', color: '#7a5a22', name: 'Stalwart', desc: 'Resolve holds. Strikes harder.' });
      else if (tier === 'frayed') out.push({ icon: 'brain', color: '#5a3a80', name: 'Frayed', desc: 'Nerves strained. Strikes a little harder.' });
    }
    if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: '#7a2a70', name: 'Unbound', desc: 'Sanctum wrath awakened.' });
    return out;
  };
  const intentLine = (u: Combatant) => {
    if (u.isHero) return '';
    if (!u.intentRevealed) return '<div class="st" style="margin-top:6px"><em>Its intent is hidden.</em></div>';
    const i = u.nextIntent;
    const dmg = Math.round(i.damage * (engine.torchlight < 40 ? 1.2 : 1));
    const what = i.type === 'strike' ? `Strikes one hero (~${dmg})` : i.type === 'dread' ? `Strikes one hero (~${dmg}) and erodes composure` : i.type === 'aoeDread' ? `Strikes every hero (~${dmg}) and erodes composure` : `Passes judgment on every hero (~${dmg})`;
    return `<div class="st" style="margin-top:6px">${iconSvg('eye', { size: 14, color: '#5e4f3c' })}<div><b style="font-weight:600">Intent revealed</b><br/><em>${what}.</em></div></div>`;
  };

  // ---------- abilities ----------
  const canUse = (hero: Combatant, a: Ability) => a.kind === 'basic' || (a.kind === 'skill' && engine.skillPoints >= 1) || (a.kind === 'ultimate' && hero.ultimateCooldown === 0);
  const whyNot = (hero: Combatant, a: Ability) =>
    a.kind === 'skill' && engine.skillPoints < 1 ? 'Needs 1 SP' : a.kind === 'ultimate' && hero.ultimateCooldown > 0 ? `Ready in ${hero.ultimateCooldown} ${hero.ultimateCooldown === 1 ? 'turn' : 'turns'}` : '';
  const deny = (n: HTMLElement) => { n.classList.remove('deny'); void n.offsetWidth; n.classList.add('deny'); };

  interface Win { kind: AbilityKind; el: HTMLElement; plate: HTMLButtonElement; img: HTMLImageElement; pip: HTMLElement; charge: HTMLElement | null; medal: HTMLElement | null; lastCd: number | null; heroId: string | null }
  const ultMax = new Map<string, number>();
  let flipEl: HTMLElement | null = null;
  const tapCard = (kind: AbilityKind, w: HTMLElement) => {
    const hero = engine.activeHero;
    if (!engine.isPlayerTurn || !hero) return;
    const a = hero.abilities.find((x) => x.kind === kind);
    if (!a) return;
    if (!canUse(hero, a)) { deny(w); return; }
    sound.playCardSelect();
    if (engine.selectedAbilityKind === kind) void engine.confirmSelectedAbility();
    else engine.selectAbility(kind, false);
  };
  const wins: Win[] = KINDS.map((kind, i) => {
    // The Cast plate hangs under the raised card: the one explicit way to commit.
    const plate = el('button', 'plate castp', 'Cast') as HTMLButtonElement;
    plate.style.left = `${SLOT_X[i]}px`;
    plate.addEventListener('click', () => { if (engine.selectedAbilityKind === kind) void engine.confirmSelectedAbility(); });
    const w = el('div', 'win', `<div class="glass"><img alt="" draggable="false"/></div><img class="bezel" src="${CARD_FRAME}" alt="" draggable="false"/><div class="lift"></div><span class="key">${i + 1}</span><div class="pip"><img class="sock" src="${PIP}" alt=""/><img class="g on" src="${GEM_ON}" alt=""/><img class="g off" src="${GEM_OFF}" alt=""/><i>+</i></div>`);
    w.style.left = `${SLOT_X[i]}px`;
    w.classList.add(kind);
    tray.append(plate, w);
    let charge: HTMLElement | null = null;
    let medal: HTMLElement | null = null;
    if (kind === 'ultimate') {
      // Charging: colour rises through the art; the medallion counts the turns left.
      charge = el('div', 'charge', '<img alt="" draggable="false"/>');
      w.querySelector('.glass')!.appendChild(charge);
      medal = el('div', 'medal', `<img src="${MEDAL}" alt=""/><b></b>`);
      w.appendChild(medal);
    }
    const ref: Win = { kind, el: w, plate, img: w.querySelector('.glass img') as HTMLImageElement, pip: w.querySelector('.pip') as HTMLElement, charge, medal, lastCd: null, heroId: null };
    holdable(w, {
      tap: () => tapCard(kind, w),
      peek: () => {
        const hero = engine.activeHero;
        const a = hero?.abilities.find((x) => x.kind === kind);
        if (!hero || !a) return;
        flipEl?.remove();
        const why = whyNot(hero, a);
        flipEl = makeScroll('flip', `<div class="k">${KIND_LABEL[a.kind]}</div><h3>${a.name}</h3><p>${a.description}</p>
          <div class="meta ${why ? 'warn' : ''}">${why || a.subtitle}</div>`, 'bottom');
        flipEl.style.left = `${SLOT_X[i]}px`;
        tray.appendChild(flipEl);
        brief.classList.add('hush');
        unfurl(flipEl);
      },
      release: () => { if (flipEl) furl(flipEl); flipEl = null; brief.classList.remove('hush'); }
    });
    return ref;
  });

  // ---------- peek card beside a combatant ----------
  let peekWrap: HTMLElement | null = null;
  const unitRows = (u: Combatant) => {
    const st = statuses(u);
    return `<div class="row"><span>Vitality</span><b>${u.currentHP} / ${u.maxHP}</b></div>
      ${st.length ? '<div class="rule"></div>' + st.map((s) => `<div class="st">${iconSvg(s.icon, { size: 14, color: s.color })}<div>${s.name}${s.turns ? ` <em>· ${s.turns} turns</em>` : ''}</div></div>`).join('') : ''}`;
  };
  function showPeek(id: string) {
    const u = engine.unitById(id);
    const a = stage.unitAnchor(id);
    if (!u || !a || u.currentHP <= 0) return;
    hidePeek(true);
    const s = uiScale();
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cardW = 214 * s;
    const x = u.isHero ? Math.min(a.x + 80 * s, W / 2 - cardW / 2) : Math.max(a.x - cardW - 80 * s, W / 2 - cardW / 2);
    const y = Math.max(70 * s, Math.min(H * 0.46, (a.fg ? H * 0.34 : a.headY) - 10 * s));
    peekWrap = el('div', 'anchor');
    peekWrap.style.left = `${x}px`;
    peekWrap.style.top = `${y}px`;
    const sc = makeScroll('peek', `<h3>${u.name}</h3><div class="sub">${u.title}</div><div class="rule"></div>${unitRows(u)}`);
    peekWrap.appendChild(sc);
    worldL.appendChild(peekWrap);
    unfurl(sc);
  }
  function hidePeek(now = false) {
    if (!peekWrap) return;
    const w = peekWrap;
    peekWrap = null;
    if (now) { w.remove(); return; }
    furl(w.firstElementChild as HTMLElement, true, () => w.remove());
  }

  // ---------- full sheet: a folio drawn up where the tray sits ----------
  let sheetWrap: HTMLElement | null = null;
  function openSheet(id: string) {
    hidePeek(true);
    const u = engine.unitById(id);
    if (!u) return;
    closeSheet(true);
    const tier = getEffectiveSanityTier(u);
    const st = statuses(u);
    sheetWrap = el('div', 'sheet-wrap');
    const sc = makeScroll('folio', `
      <button class="x" aria-label="Close">${iconSvg('x', { size: 15, color: '#5e4f3c' })}</button>
      <div class="pt"><img src="${u.portraitPath}" alt=""/></div>
      <div><h3 style="font-size:29px">${u.name}</h3><div class="sub" style="font-size:16.5px">${u.title}</div><div class="rule"></div>
        <div class="cols"><div>
          <div class="row"><span>Vitality</span><b>${u.currentHP} / ${u.maxHP}</b></div>
          <div class="row"><span>Ward</span><b>${u.shield || '—'}</b></div>
          <div class="row"><span>Speed</span><b>${u.speed}</b></div>
          ${u.isHero ? `<div class="row"><span>Composure</span><b>${cap(tier)}</b></div>` : ''}
        </div><div>
          ${st.length ? st.map((s) => `<div class="st">${iconSvg(s.icon, { size: 14, color: s.color })}<div><b style="font-weight:600">${s.name}${s.turns ? ` · ${s.turns}` : ''}</b><br/><em>${s.desc}</em></div></div>`).join('') : '<div class="st"><em>No afflictions or wards.</em></div>'}
          ${intentLine(u)}
        </div></div></div>`, 'bottom');
    sheetWrap.appendChild(sc);
    folio.appendChild(sheetWrap);
    unfurl(sc);
    sheetWrap.addEventListener('pointerdown', (ev) => { if (ev.target === sheetWrap) closeSheet(); });
    sc.querySelector('.x')!.addEventListener('click', () => closeSheet());
    renderBattle();
  }
  function closeSheet(now = false) {
    if (!sheetWrap) return;
    const w = sheetWrap;
    sheetWrap = null;
    if (engine.screen === 'battle') renderBattle();
    if (now) { w.remove(); return; }
    w.style.pointerEvents = 'none';
    furl(w.firstElementChild as HTMLElement, true, () => w.remove());
  }

  // Combatants on the Pixi stage use the same gesture.
  let unitSheetTimer = 0;
  stage.onHoldUnit = (id) => {
    showPeek(id);
    unitSheetTimer = window.setTimeout(() => openSheet(id), HOLD_SHEET - HOLD_PEEK);
  };
  stage.onHoldEndUnit = () => {
    clearTimeout(unitSheetTimer);
    hidePeek();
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
    // Tapping your current target again casts — same rule as tapping the raised window.
    if (hl.has(id) && (all || engine.selectedTargetId === id)) { void engine.confirmSelectedAbility(); return; }
    const enemyScope = scope === 'singleEnemy' || scope === 'blastEnemy' || scope === 'allEnemies';
    if (!u.isHero && !enemyScope) {
      // Holding an ally ability but tapped a foe: switch to the basic attack on that foe.
      sound.playCardSelect();
      engine.selectAbility('basic', false);
      if (engine.selectedTargetId !== id && engine.selectedAbility?.targetScope !== 'allEnemies') engine.tapUnit(id);
      return;
    }
    if (u.isHero !== !enemyScope || all) return;
    engine.tapUnit(id);
  };

  // ---------- the turn rail: the acting unit (named), then the next five; a tick marks the next round ----------
  function renderRail() {
    if (engine.screen !== 'battle') return;
    const order = engine.turnOrderPreview;
    const alive = (id: string) => (engine.unitById(id)?.currentHP ?? 0) > 0;
    const thisRound = (engine.activeUnitId && alive(engine.activeUnitId) ? 1 : 0) + engine.turnQueue.filter(alive).length;
    const key = `${order.join()}|${thisRound}`;
    if (rail.dataset.key === key) return;
    rail.dataset.key = key;
    rail.innerHTML = order.map((id, i) => {
      const u = engine.unitById(id)!;
      const tick = i === thisRound && i > 0 ? '<i class="rd" aria-hidden="true"></i>' : '';
      const name = i === 0 ? `<span class="nm">${u.name}</span>` : '';
      return `${tick}<span class="coin ${u.isHero ? '' : 'foe'} ${i === 0 ? 'now' : ''}" data-id="${id}"><img class="p" src="${u.portraitPath}" alt="${u.name}"/><img class="r" src="${RING32}" alt=""/>${name}</span>`;
    }).join('');
    rail.querySelectorAll<HTMLElement>('.coin').forEach((c) => {
      const id = c.dataset.id!;
      holdable(c, { tap: () => openSheet(id), peek: () => showPeek(id), release: () => hidePeek(), sheet: () => openSheet(id) });
    });
  }

  // ---------- the Journal: company, bestiary, chronicle ----------
  type Entry = { where: string; text: string; bad?: boolean };
  const chronicle: Entry[] = [];
  const bestiary = new Map<string, Combatant>();
  const fallen = new Set<string>();
  const note = (text: string, bad = false) => {
    const where = engine.screen === 'battle' ? `${PLACE[engine.currentNodeIndex] ?? ''} · ${ROMAN[engine.roundNumber] ?? engine.roundNumber}` : PLACE[engine.currentNodeIndex] ?? '';
    chronicle.unshift({ where, text, bad });
  };
  const torchCopy = (t: number) =>
    t < 40 ? { name: 'Failing', desc: 'The dark deepens. Blows land harder, on both sides.' }
      : t < 50 ? { name: 'Guttering', desc: 'The flame gutters. Dread weighs heavier on the mind.' }
        : { name: 'Steady', desc: 'The lantern burns steady.' };
  let jTab: JTab = 'company';
  let journalWrap: HTMLElement | null = null;
  const portrait = (u: Combatant) => `<div class="pt"><img src="${u.portraitPath}" alt=""/></div>`;
  function journalPage(): string {
    if (jTab === 'company') {
      return engine.heroes.map((h) => {
        const ult = h.abilities.find((a) => a.kind === 'ultimate');
        return `<div class="ent">${portrait(h)}<div><h4>${h.name}<small>${h.title}</small></h4>
          <div class="kv"><span>Vitality <b>${h.currentHP} / ${h.maxHP}</b></span><span>Composure <b>${cap(getEffectiveSanityTier(h))}</b></span><span>Speed <b>${h.speed}</b></span>
          ${ult ? `<span>${ult.name} <b>${h.ultimateCooldown > 0 ? `in ${h.ultimateCooldown} ${h.ultimateCooldown === 1 ? 'turn' : 'turns'}` : 'ready'}</b></span>` : ''}</div>
          <div class="abg">${h.abilities.map((a) => `<div><div class="k">${KIND_LABEL[a.kind]}</div><b>${a.name}</b><p>${a.description}</p></div>`).join('')}</div></div></div>`;
      }).join('');
    }
    if (jTab === 'bestiary') {
      if (!bestiary.size) return '<div class="empty">No foes recorded yet.</div>';
      return [...bestiary.values()].map((u) => `<div class="ent">${portrait(u)}<div><h4>${u.name}<small>${u.title}</small></h4>
        <div class="kv"><span>Vitality <b>${u.maxHP}</b></span><span>Speed <b>${u.speed}</b></span>${u.isBoss ? '<span><b>Sovereign of the Sanctum</b></span>' : ''}<span><b>${fallen.has(u.id) ? 'Slain' : 'Still stands'}</b></span></div>
        <div class="ab"><i>${u.intentRevealed ? 'Its intent has been seen.' : 'Its intent is hidden until revealed.'}</i></div></div></div>`).join('');
    }
    if (!chronicle.length) return '<div class="empty">Nothing has been written yet.</div>';
    return `<ul class="log">${chronicle.map((e) => `<li class="${e.bad ? 'bad' : ''}"><span>${e.where}</span><b style="font-weight:500">${e.text}</b></li>`).join('')}</ul>`;
  }
  function journalHTML() {
    const tc = torchCopy(engine.torchlight);
    const r = engine.activeRelic;
    const tabs: [JTab, string][] = [['company', 'Company'], ['bestiary', 'Bestiary'], ['chronicle', 'Chronicle']];
    return `<button class="x" aria-label="Close">${iconSvg('x', { size: 15, color: '#5e4f3c' })}</button>
      <nav>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === jTab ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="page">${journalPage()}</div>
      <div class="foot"><div>${iconSvg('flame', { size: 15, color: '#8a4b14' })}<span><b style="color:var(--paper-ink)">Torchlight · ${tc.name}.</b> ${tc.desc}${r ? ` &nbsp;${iconSvg('crown', { size: 14, color: '#8a6a24' })} <b style="color:var(--paper-ink)">${r.name}</b>` : ''}</span></div>
      <button id="j-sound">${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 15, color: '#5e4f3c' })}Sound ${sound.muted ? 'off' : 'on'}</button></div>`;
  }
  function wireJournal(sc: HTMLElement) {
    sc.querySelector('.x')!.addEventListener('click', () => closeJournal());
    sc.querySelectorAll<HTMLElement>('nav button').forEach((b) => b.addEventListener('click', () => {
      jTab = b.dataset.tab as JTab;
      sc.querySelectorAll('nav button').forEach((n) => n.classList.toggle('on', n === b));
      sc.querySelector('.page')!.innerHTML = journalPage();
    }));
    sc.querySelector('#j-sound')!.addEventListener('click', () => {
      sound.unlock();
      sound.toggleMute();
      sc.querySelector('#j-sound')!.innerHTML = `${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 15, color: '#5e4f3c' })}Sound ${sound.muted ? 'off' : 'on'}`;
    });
  }
  function openJournal() {
    if (journalWrap) { closeJournal(); return; }
    closeSheet(true);
    hidePeek(true);
    journalWrap = el('div', 'sheet-wrap');
    const sc = makeScroll('journal', journalHTML());
    journalWrap.appendChild(sc);
    folio.appendChild(journalWrap);
    wireJournal(sc);
    unfurl(sc);
    journalWrap.addEventListener('pointerdown', (ev) => { if (ev.target === journalWrap) closeJournal(); });
    if (engine.screen === 'battle') renderBattle();
  }
  function closeJournal(now = false) {
    if (!journalWrap) return;
    const w = journalWrap;
    journalWrap = null;
    if (engine.screen === 'battle') renderBattle();
    if (now) { w.remove(); return; }
    w.style.pointerEvents = 'none';
    furl(w.firstElementChild as HTMLElement, true, () => w.remove());
  }
  jbtn.addEventListener('click', () => { sound.unlock(); sound.playCardSelect(); openJournal(); });

  // Keep the Chronicle and Bestiary as things happen.
  let lastScreen = '';
  let lastUlt: unknown = null;
  let lastRes: unknown = null;
  let lastPhase: unknown = null;
  let lastShrine: string | null = null;
  function chronicleTick() {
    const scr = engine.screen;
    if (scr === 'battle') {
      if (lastScreen !== 'battle') {
        if (engine.currentNodeIndex === 1) { chronicle.length = 0; bestiary.clear(); fallen.clear(); }
        note(engine.currentNodeIndex === 3 ? 'Entered the Sanctum. Its keeper wakes.' : 'Descended into the Nave.');
      }
      for (const e of engine.enemies) if (!bestiary.has(e.id)) bestiary.set(e.id, e);
      for (const u of engine.allUnits) {
        if (u.currentHP <= 0 && !fallen.has(u.id)) { fallen.add(u.id); note(`${u.name} ${u.isHero ? 'fell' : 'was slain'}.`, u.isHero); }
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
    if ((scr === 'victory' || scr === 'defeat') && lastScreen !== scr) note(scr === 'victory' ? 'The Sanctum falls silent. Victory.' : 'The lantern goes out.', scr === 'defeat');
    lastScreen = scr;
  }

  // ---------- health bars: over everyone on the player's turn, briefly over struck units otherwise ----------
  // Targets also carry the predicted outcome as a number, with the matching segment marked on the bar.
  const flash = new Map<string, number>();
  const statusIcons = (u: Combatant) => statuses(u).filter((st) => !st.name.startsWith('Ward'))
    .map((st) => `<span title="${st.name}">${iconSvg(st.icon, { size: 11, color: '#f0e2c4' })}${st.turns ? `<b>${st.turns}</b>` : ''}</span>`).join('');
  function renderWorld() {
    const player = engine.screen === 'battle' && engine.isPlayerTurn && !sheetWrap && !journalWrap;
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
        chips.push(`<span class="dmg">${after === 0 ? iconSvg('skull', { size: 15, color: '#ffb3a8' }) : ''}${p.predictedDamage}</span>`);
      }
      if (p?.selfCost) {
        const after = Math.max(1, u.currentHP - p.selfCost);
        fill = (after / u.maxHP) * 100;
        prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
        chips.push(`<span class="cost">−${p.selfCost}</span>`);
      }
      if (p?.predictedHeal) {
        const aw = Math.min(100, ((u.currentHP + p.predictedHeal) / u.maxHP) * 100);
        prev = `<i class="p" style="left:${w}%;width:${aw - w}%"></i>`;
        chips.push(`<span class="heal">+${p.predictedHeal}</span>`);
      }
      if (p?.predictedShield) chips.push(`<span class="ward">${iconSvg('shield', { size: 12, color: '#f2cf7f' })}+${p.predictedShield}</span>`);
      if (p?.guards) chips.push(`<span class="ward">${iconSvg('shield', { size: 12, color: '#9fe0dc' })}Guard</span>`);
      const ward = u.shield + (p?.predictedShield ?? 0);
      let a = worldL.querySelector<HTMLElement>(`.anchor[data-tube="${id}"]`);
      if (!a) {
        a = el('div', 'anchor');
        a.dataset.tube = id;
        worldL.prepend(a);
      }
      const target = player && engine.highlightedTargetIds.has(id);
      a.innerHTML = `<div class="wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}">${chips.length ? `<div class="wn">${chips.join('')}</div>` : ''}<div class="t"><i class="f" style="width:${fill}%"></i>${prev}${ward ? `<i class="w" style="width:${Math.min(35, (ward / u.maxHP) * 100)}%"></i>` : ''}</div><div class="ws">${statusIcons(u)}</div></div>`;
    }
    worldL.querySelectorAll<HTMLElement>('.anchor[data-tube]').forEach((a) => { if (!keep.has(a.dataset.tube!)) a.remove(); });
    placeTubes();
  }
  // Tubes follow their combatants as the camera and actors move.
  function placeTubes() {
    const s = uiScale();
    worldL.querySelectorAll<HTMLElement>('.anchor[data-tube]').forEach((a) => {
      // Sit just above the highest painted pixel under the bar's own width: never across a face.
      const p = stage.unitAnchor(a.dataset.tube!, 92 * s);
      if (!p) return;
      a.style.left = `${p.x}px`;
      a.style.top = `${Math.max(10 * s, p.artTop - 20 * s)}px`;
    });
  }
  const loop = () => {
    if (engine.screen === 'battle' && worldL.childElementCount) placeTubes();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---------- battle render ----------
  let lastSp: number | null = null;
  let lastActive: string | null = null;
  let lastEventId = -1;
  function renderBattle() {
    const hero = engine.activeHero;
    const player = engine.isPlayerTurn;
    const watching = !!engine.activeUnitId && !engine.activeUnitId.startsWith('hero_');
    root.style.setProperty('--lb', watching ? '58px' : '0px');
    root.style.setProperty('--lamp', (0.72 + (engine.torchlight / 100) * 0.36).toFixed(2));
    const away = !player || !!sheetWrap || !!journalWrap;
    tray.classList.toggle('away', away);
    brief.classList.toggle('away', away);
    renderRail();

    if (hero) {
      for (const w of wins) {
        const a = hero.abilities.find((x) => x.kind === w.kind);
        if (!a) continue;
        if (w.heroId !== hero.id) { w.img.src = a.cardArt; w.heroId = hero.id; w.lastCd = null; }
        if (!w.plate.style.backgroundImage) dressPlate(w.plate);
        const sel = player && engine.selectedAbilityKind === w.kind;
        const usable = canUse(hero, a);
        w.el.classList.toggle('sel', sel);
        w.plate.classList.toggle('on', sel);
        w.el.classList.toggle('dark', !usable);
        // Cost in the card's foot: basic gains a gem (empty socket, +), skill spends one (lit, or dark when unaffordable).
        w.pip.dataset.cost = a.kind === 'basic' ? 'gain' : a.kind === 'skill' ? (usable ? 'spend' : 'short') : 'none';
        w.el.classList.toggle('ready', w.kind === 'ultimate' && canUse(hero, a));
        if (w.kind === 'ultimate' && w.charge && w.medal) {
          const cd = hero.ultimateCooldown;
          const max = Math.max(ultMax.get(hero.id) ?? 0, cd, a.cooldownTurns ?? 4);
          ultMax.set(hero.id, max);
          const sameHero = w.lastCd !== null;
          (w.charge.firstElementChild as HTMLImageElement).src = a.cardArt;
          w.charge.style.height = `${cd > 0 ? (1 - cd / max) * 100 : 100}%`;
          w.el.classList.toggle('cooling', cd > 0);
          const b = w.medal.querySelector('b')!;
          if (b.textContent !== String(cd) && cd > 0) {
            b.textContent = String(cd);
            if (sameHero) { w.medal.classList.remove('tick'); void w.medal.offsetWidth; w.medal.classList.add('tick'); }
          }
          // Charged in front of you: a flare through the glass.
          if (sameHero && w.lastCd! > 0 && cd === 0) { w.el.classList.remove('charged'); void w.el.offsetWidth; w.el.classList.add('charged'); }
          w.lastCd = cd;
        }
      }
    }

    const sel = engine.selectedAbility;
    if (player && hero && sel) {
      (brief.firstElementChild as HTMLElement).textContent = sel.name;
      // Costs live on the cards and gems; the brief carries only the effect.
      (brief.lastElementChild as HTMLElement).textContent = sel.subtitle.split(' · ').filter((t) => !/\bSP\b|Cooldown/.test(t)).join(' · ');
    }
    const d = player && hero && sel && canUse(hero, sel) ? sel.spDelta : 0;
    const sp = engine.skillPoints;
    gemEls.forEach((g, i) => {
      const on = i < sp;
      g.classList.toggle('lit', on);
      g.classList.toggle('spend', d < 0 && on && i >= sp + d);
      g.classList.toggle('gain', d > 0 && !on && i < sp + d);
      if (lastSp !== null && on && i >= lastSp) { g.classList.remove('flare'); void g.offsetWidth; g.classList.add('flare'); }
    });
    lastSp = sp;

    if (engine.activeUnitId !== lastActive) {
      lastActive = engine.activeUnitId;
      hidePeek(true);
      flipEl?.remove();
      flipEl = null;
      brief.classList.remove('hush');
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

  // ---------- cinematic moments ----------
  let ultShown = false;
  let slipFor: unknown = null;
  let phaseFor: unknown = null;
  function renderOverlays() {
    const ult = engine.activeUltimateBanner;
    if (ult && !ultShown) {
      ultShown = true;
      overlay.querySelector('.ult')?.remove();
      overlay.appendChild(el('div', 'ult', `<div class="art" style="background-image:url(${ult.artPath})"></div><div class="bt"></div><div class="bb"></div><div class="nm">${ult.abilityName}</div>`));
    } else if (!ult && ultShown) {
      ultShown = false;
      overlay.querySelector('.ult')?.remove();
    }
    const res = engine.activeResolveEvent;
    if (res !== slipFor) {
      slipFor = res;
      overlay.querySelectorAll<HTMLElement>('.slip:not(.closing)').forEach((n) => furl(n));
      if (res) {
        const sc = makeScroll(`slip ${res.isVirtuous ? '' : 'is-bad'}`, `<img src="${res.portraitPath}" alt=""/><div><div class="k">${res.heroName}</div><h3>${res.title}</h3><p>${res.subtitle}</p></div>`);
        overlay.appendChild(sc);
        unfurl(sc);
      }
    }
    const ph = engine.activePhaseBanner;
    if (ph !== phaseFor) {
      phaseFor = ph;
      overlay.querySelectorAll('.phase').forEach((n) => n.remove());
      if (ph) overlay.appendChild(el('div', 'phase z', `<div class="k">${ph.bossName}</div><h2>${cap(ph.title.toLowerCase())}</h2><p>${ph.subtitle}</p>`));
    }
  }

  // ---------- title / shrine / result: the same tray, the same light ----------
  let keyIdx = 0;
  let keyTimer = 0;
  let shrinePick: ShrineChoice = 'brazier';
  const trayHTML = (w: number, inner: string) =>
    `<div class="tray obj z" style="width:${w}px;margin-left:${-w / 2}px"><div class="shadow"></div><img class="art" alt="" src="${trayArt(w, 96)}"/>${inner}</div>`;
  const dressPlates = () => screens.querySelectorAll<HTMLElement>('.plate').forEach((b) => dressPlate(b, b.classList.contains('iron')));

  function renderTitle() {
    screens.innerHTML = `<div class="screen title"><div class="key"></div><div class="veil"></div>
      <h1 class="logo z">Veil<br/><em>of Embers</em></h1>
      ${trayHTML(300, '<div class="row"><button class="plate" id="t-go">Begin</button></div>')}</div>`;
    dressPlates();
    const k = screens.querySelector<HTMLElement>('.key')!;
    const draw = () => (k.style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`);
    draw();
    clearInterval(keyTimer);
    keyTimer = window.setInterval(() => { keyIdx = (keyIdx + 1) % TITLE_KEYS.length; draw(); }, 5000);
    screens.querySelector('#t-go')!.addEventListener('click', () => { sound.unlock(); sound.playCardSelect(); engine.startNewRun(); });
  }

  const OFFER_X = [70, 150, 230];
  function renderShrine() {
    const fallen = engine.heroes.some((h) => h.currentHP <= 0);
    const OFFERS: Record<ShrineChoice, { ic: IconName; t: string; cta: string; hx: string; hy: string }> = {
      brazier: { ic: 'campfire', t: 'Kindle the Brazier', cta: 'Kindle', hx: '17%', hy: '58%' },
      rations: { ic: 'bowlFood', t: 'Share Rations', cta: fallen ? 'Revive' : 'Rest', hx: '44%', hy: '55%' },
      reliquary: { ic: 'crown', t: 'Shatter the Reliquary', cta: 'Claim', hx: '75%', hy: '46%' }
    };
    const DETAIL: Record<ShrineChoice, string> = {
      brazier: 'Restores most of the torchlight and steadies every hero’s composure.',
      rations: fallen ? 'Fallen heroes return at under half vitality. The living recover 40%.' : 'Each hero recovers 40% of their vitality.',
      reliquary: 'Claim the Crown of Gilded Thorns: +20% party damage, faster ultimates. Every hero loses composure.'
    };
    if (engine.shrineResultText) {
      screens.innerHTML = `<div class="screen shrine"><div class="key" style="background-image:url(assets/bg/bg_shrine.jpg)"></div><div class="dark" style="--hx:50%;--hy:50%"></div>
        <div class="cap z"><div class="t">Oath sealed</div><div class="s">${engine.shrineResultText}</div></div>
        ${trayHTML(300, '<div class="row"><button class="plate" id="s-go">Ascend</button></div>')}</div>`;
      dressPlates();
      screens.querySelector('#s-go')!.addEventListener('click', () => { sound.playCardSelect(); engine.continueFromShrine(); });
      return;
    }
    const o = OFFERS[shrinePick];
    const ids = Object.keys(OFFERS) as ShrineChoice[];
    screens.innerHTML = `<div class="screen shrine"><div class="key" style="background-image:url(assets/bg/bg_shrine.jpg)"></div><div class="dark" style="--hx:${o.hx};--hy:${o.hy}"></div>
      <div class="cap z"><div class="t">${o.t}</div><div class="s">${DETAIL[shrinePick]}</div></div>
      ${trayHTML(300, ids.map((id, i) => `${id === shrinePick ? `<button class="plate castp on verb" style="left:${OFFER_X[i]}px">${OFFERS[id].cta}</button>` : ''}<div class="offer ${id === shrinePick ? 'sel' : ''}" data-id="${id}" style="left:${OFFER_X[i]}px" role="button" aria-label="${OFFERS[id].t}"><div class="face">${iconSvg(OFFERS[id].ic, { size: 24 })}</div><img class="ring" src="${RING64}" alt=""/></div>`).join(''))}
    </div>`;
    dressPlates();
    screens.querySelector('.verb')!.addEventListener('click', () => { sound.playCardSelect(); engine.chooseShrine(shrinePick); });
    screens.querySelectorAll<HTMLElement>('.offer').forEach((b) => {
      const id = b.dataset.id as ShrineChoice;
      holdable(b, {
        tap: () => {
          sound.playCardSelect();
          if (shrinePick === id) engine.chooseShrine(id);
          else { shrinePick = id; renderShrine(); }
        }
      });
    });
  }

  function renderResult() {
    const win = engine.screen === 'victory';
    const s = engine.stats;
    screens.innerHTML = `<div class="screen result"><div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.jpg' : 'assets/bg/bg_nave_stage.jpg'})"></div>
      <div class="word z"><div><b>${win ? 'Victory' : 'Defeat'}</b><span>${s.totalRounds} rounds · ${s.totalDamageDealt} damage dealt</span></div></div>
      ${trayHTML(320, '<div class="row"><button class="plate" id="r-go">Descend again</button></div>')}</div>`;
    dressPlates();
    screens.querySelector('#r-go')!.addEventListener('click', () => { sound.playCardSelect(); engine.startNewRun(); });
  }

  // ---------- frame ----------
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
      closeSheet(true);
      closeJournal(true);
      hidePeek(true);
      const sig = engine.screen === 'shrine' ? `shrine:${engine.shrineResultText ?? ''}` : engine.screen;
      if (sig !== current) {
        if (engine.screen === 'title') renderTitle();
        else if (engine.screen === 'shrine') { shrinePick = 'brazier'; renderShrine(); }
        else renderResult();
      }
      current = sig;
      return;
    }
    current = 'battle';
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      sound.unlock();
      sound.toggleMute();
      const btn = journalWrap?.querySelector('#j-sound');
      if (btn) btn.innerHTML = `${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: 15, color: '#5e4f3c' })}Sound ${sound.muted ? 'off' : 'on'}`;
      return;
    }
    if (e.key === 'Escape') { closeSheet(); closeJournal(); return; }
    if (engine.screen !== 'battle') return;
    if (e.key === 'j' || e.key === 'J') { openJournal(); return; }
    if (sheetWrap || journalWrap) return;
    if (!engine.isPlayerTurn) return;
    const kind = ({ '1': 'basic', '2': 'skill', '3': 'ultimate' } as Record<string, AbilityKind>)[e.key];
    if (kind) {
      const hero = engine.activeHero;
      const a = hero?.abilities.find((x) => x.kind === kind);
      const w = wins.find((x) => x.kind === kind)!;
      if (hero && a && !canUse(hero, a)) { deny(w.el); return; }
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
