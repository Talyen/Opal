// Centered Combatant Profile modal and the lightweight Battle Menu. One open at a time.
import { sound } from '../audio';
import { getEffectiveSanityTier } from '../engine';
import { iconSvg } from '../icons';
import { cooldownOf, intentLine, statuses } from './combatantInfo';
import type { UiContext } from './context';
import { cap, el, formatLines, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';

export interface ModalHooks {
  /** A modal opened or closed: the battle HUD hides or restores itself. */
  onLayoutChange: () => void;
  /** Sound was toggled from the menu: keep the HUD's sound button in step. */
  onSoundToggled: () => void;
  /** "Return to Title" was chosen. */
  onReturnToTitle: () => void;
}

export type Modals = ReturnType<typeof createModals>;

export function createModals({ engine }: UiContext, layer: HTMLElement, hooks: ModalHooks) {
  let profileWrap: HTMLElement | null = null;
  let menuWrap: HTMLElement | null = null;

  function openProfile(id: string) {
    closeMenu();
    const u = engine.unitById(id);
    if (!u) return;
    closeProfile();
    const tier = getEffectiveSanityTier(u);
    const st = statuses(engine, u);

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
                ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: PALETTE.goldLight })}${cd}</span>`
                : a.cooldownTurns
                  ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: PALETTE.textDim })}${a.cooldownTurns}</span>`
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

    const intentHtml = !u.isHero ? `<div class="sec-title">Intent</div>${intentLine(engine, u)}` : '';

    profileWrap.innerHTML = `<section class="profile panel z">
      <div class="profile-left">
        <div class="portrait-box"><img src="${u.portraitPath}" alt="${u.name}"/></div>
        <h3>${u.name}</h3>
        <div class="sub">${u.title}</div>
        <div class="profile-hp ${u.isHero ? '' : 'foe'}"><i style="width:${pct(u)}%"></i></div>
        <div class="profile-stats">
          <div class="kv-row"><span>Health</span><b>${u.currentHP} / ${u.maxHP}</b></div>
          ${u.shield > 0 ? `<div class="kv-row"><span>Block</span><b>${u.shield}</b></div>` : ''}
          <div class="kv-row"><span>Speed</span><b>${u.speed}</b></div>
          ${u.isHero ? `<div class="kv-row"><span>Sanity</span><b>${cap(tier)}</b></div>` : `<div class="kv-row"><span>Attack</span><b>${u.attack}</b></div>`}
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

    layer.appendChild(profileWrap);
    profileWrap.addEventListener('pointerdown', (ev) => { if (ev.target === profileWrap) closeProfile(); });
    profileWrap.querySelector('.close-btn')!.addEventListener('click', () => closeProfile());
    hooks.onLayoutChange();
  }

  function closeProfile() {
    if (!profileWrap) return;
    profileWrap.remove();
    profileWrap = null;
    hooks.onLayoutChange();
  }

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

    layer.appendChild(menuWrap);
    menuWrap.addEventListener('pointerdown', (ev) => { if (ev.target === menuWrap) closeMenu(); });
    menuWrap.querySelector('.close-btn')!.addEventListener('click', () => closeMenu());
    menuWrap.querySelector('#m-resume')!.addEventListener('click', () => closeMenu());
    const mSound = menuWrap.querySelector<HTMLButtonElement>('#m-sound')!;
    mSound.addEventListener('click', () => {
      sound.unlock();
      sound.toggleMute();
      hooks.onSoundToggled();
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
      hooks.onReturnToTitle();
    });
    hooks.onLayoutChange();
  }

  function closeMenu() {
    if (!menuWrap) return;
    menuWrap.remove();
    menuWrap = null;
    hooks.onLayoutChange();
  }

  return {
    openProfile,
    closeProfile,
    openMenu,
    closeMenu,
    get profileOpen() { return profileWrap !== null; },
    get menuOpen() { return menuWrap !== null; },
    get anyOpen() { return profileWrap !== null || menuWrap !== null; },
    closeAll() {
      closeProfile();
      closeMenu();
    }
  };
}
