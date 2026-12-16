// Centered Combatant Profile modal and the lightweight Battle Menu. One open at a time.
import { abilityFace } from './abilityFace';
import { pathMarks } from './screens/event';
import { KEYWORDS, extractKeywordIds } from '../keywords';
import { enemySkillCooldown } from '../engine';
import { HABIT } from '../content';
import { sound } from '../audio';
import { type IconName, iconSvg } from '../icons';
import { abilityText, cooldownOf, statuses } from './combatantInfo';
import type { UiContext } from './context';
import { el, formatLines, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';

/** Each relic carries the glyph of the offering it came from. */
const RELIC_ICONS: Record<string, IconName> = {
  whetstone: 'hammer',
  bulwark_charm: 'shieldChevron',
  ember_phial: 'fire',
  mourning_veil: 'moon',
  thornwreath: 'leaf',
  bloodletters_hook: 'knife',
  saints_knucklebone: 'bone',
  long_wick: 'sunHorizon',
  crown_gilded_thorns: 'crown'
};

export interface ModalHooks {
  /** A modal opened or closed: the battle HUD hides or restores itself. */
  onLayoutChange: () => void;
}

export type Modals = ReturnType<typeof createModals>;

export function createModals({ engine }: UiContext, layer: HTMLElement, hooks: ModalHooks) {
  let profileWrap: HTMLElement | null = null;
  let menuWrap: HTMLElement | null = null;

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dismissBackdrop = (node: HTMLElement | null) => {
    if (!node) return;
    if (reducedMotion()) { node.remove(); return; }
    node.classList.add('closing');
    node.addEventListener('animationend', () => node.remove(), { once: true });
    window.setTimeout(() => node.remove(), 180);
  };

  let profileId = '';
  function cycleProfile(step: number) {
    const living = engine.allUnits.filter((u) => u.currentHP > 0);
    if (!living.length) return;
    const index = living.findIndex((u) => u.id === profileId);
    openProfile(living[(index + step + living.length) % living.length].id, step);
  }

  function openProfile(id: string, step = 0) {
    closeMenu();
    const u = engine.unitById(id);
    if (!u) return;
    profileId = id;
    const st = statuses(u);
    const habit = u.targeting && HABIT[u.targeting];

    const abilitiesHtml = u.abilities.length
      ? `${st.length ? '<div class="sec-title">Abilities</div>' : ''}${u.abilities
          .map((a) => {
            const cd = cooldownOf(u, a.kind);
            const role = u.isHero ? '' : a.kind === 'basic' ? 'Basic' :
              `Skill, ${enemySkillCooldown(u)}-turn cooldown`;
            const cdTag =
              cd > 0
                ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: PALETTE.goldLight })}${cd}</span>`
                : '';
            const orb = a.cardArt ? `<img class="ab-orb" src="${abilityFace(a)}" alt=""/>` : '';
            return `<div class="profile-ab ${a.cardArt ? '' : 'no-art'}">
              ${orb}
              <div>
                <div class="ab-head"><b>${a.name}</b>${role ? `<span class="cd-tag">${role}</span>` : ''}${cdTag}</div>
                <div class="ab-lines">${formatLines(abilityText(u, a))}</div>
              </div>
            </div>`;
          })
          .join('')}`
      : '';

    const innerHtml = `<div class="profile-left">
        <div class="profile-browse">
          <button type="button" aria-label="Previous combatant">‹</button>
          <div class="portrait-box"><img src="${u.portraitPath}" alt="${u.name}"/></div>
          <button type="button" aria-label="Next combatant">›</button>
        </div>
        <h3>${u.name}</h3>
        <div class="sub">${u.title}</div>
        <div class="profile-hp ${u.isHero ? '' : 'foe'}"><i style="width:${pct(u)}%"></i></div>
        <div class="profile-hp-n" aria-label="Health">${u.currentHP} / ${u.maxHP}</div>
        ${habit ? `<div class="habit">${habit}</div>` : ''}
      </div>
      <div class="profile-right">
        ${
          st.length
            ? `<div class="sec-title">Statuses</div><div class="st-grid">${st
                .map(
                  (s) =>
                    `<div class="st-row">${iconSvg(s.icon, { size: ICON_SM, color: s.color })}<div><b>${s.name}${s.count ? ` ${s.count}` : ''}</b><br/><em>${s.desc}</em></div></div>`
                )
                .join('')}</div>`
            : ''
        }
        ${abilitiesHtml}
      </div>`;

    const reused = profileWrap !== null;
    // Preserve keyboard focus on the browse arrows when cycling combatants.
    const focusedBrowseIdx = reused && document.activeElement instanceof HTMLButtonElement
      ? [...profileWrap!.querySelectorAll<HTMLButtonElement>('.profile-browse button')].indexOf(document.activeElement)
      : -1;
    if (!profileWrap) {
      // Like the Battle Menu, it closes by tapping outside or Esc, so it carries no close button.
      profileWrap = el('div', 'backdrop');
      profileWrap.setAttribute('role', 'dialog');
      profileWrap.setAttribute('aria-modal', 'true');
      profileWrap.addEventListener('pointerdown', (ev) => {
        if (ev.target === profileWrap) {
          sound.playModalClose();
          closeProfile();
        }
      });
      profileWrap.appendChild(el('section', 'profile panel z'));
      layer.appendChild(profileWrap);
    }
    profileWrap.setAttribute('aria-label', u.name);
    profileWrap.querySelector('#enemy-keyword-tip')?.remove();
    const section = profileWrap.querySelector<HTMLElement>('.profile')!;
    section.classList.remove('step-next', 'step-prev');
    section.innerHTML = innerHtml;
    if (step !== 0) {
      void section.offsetWidth;
      section.classList.add(step > 0 ? 'step-next' : 'step-prev');
    }

    if (!u.isHero) bindEnemyKeywords(profileWrap);
    const browseButtons = profileWrap.querySelectorAll<HTMLButtonElement>('.profile-browse button');
    browseButtons.forEach((button, i) => {
      button.addEventListener('click', () => {
        sound.playTargetTick();
        cycleProfile(i ? 1 : -1);
      });
    });
    if (focusedBrowseIdx >= 0) browseButtons[focusedBrowseIdx]?.focus({ preventScroll: true });
    if (!reused) hooks.onLayoutChange();
  }

  function closeProfile() {
    if (!profileWrap) return;
    const closing = profileWrap;
    profileWrap = null;
    dismissBackdrop(closing);
    hooks.onLayoutChange();
  }

  function soundLabel() {
    return iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_SM }) + (sound.muted ? 'Unmute' : 'Mute');
  }

  let disarm: (() => void) | undefined;

  function toggleSound() {
    disarm?.();
    sound.unlock();
    const muted = sound.toggleMute();
    if (!muted) sound.playTargetTick();
    const button = menuWrap?.querySelector('#m-sound');
    if (button) button.innerHTML = soundLabel();
  }

  function openMenu() {
    if (menuWrap) {
      closeMenu();
      return;
    }
    closeProfile();
    const relics = engine.relics;
    menuWrap = el('div', 'backdrop');
    menuWrap.setAttribute('role', 'dialog');
    menuWrap.setAttribute('aria-modal', 'true');
    menuWrap.setAttribute('aria-label', 'Battle Menu');

    // Like a sheet: tapping outside, Esc or the gear closes it, so it needs no title, Resume or ×.
    menuWrap.innerHTML = `<section class="menu-modal panel z">
      ${pathMarks(engine)}
      ${relics.map((r) => `<div class="menu-relic">${iconSvg(RELIC_ICONS[r.id] ?? 'sparkles', { size: ICON_SM, color: PALETTE.goldLight })}<div><b>${r.name}</b><div class="relic-copy">${formatLines(r.description)}</div></div></div>`).join('')}
      <div class="menu-actions">
        <button type="button" class="btn" id="m-sound">${soundLabel()}</button>
        <button type="button" class="btn" id="m-restart">Restart Run</button>
        <button type="button" class="btn" id="m-title">Return to Title</button>
      </div>
    </section>`;

    layer.appendChild(menuWrap);
    menuWrap.addEventListener('pointerdown', (ev) => {
      if (ev.target === menuWrap) {
        sound.playModalClose();
        closeMenu();
      }
    });
    const mSound = menuWrap.querySelector<HTMLButtonElement>('#m-sound')!;
    mSound.addEventListener('click', toggleSound);
    // Ending the run asks once, in place: the first tap turns the row into the question.
    const armed = new Map<HTMLButtonElement, string>();
    disarm = () => {
      for (const [b, label] of armed) { b.textContent = label; b.classList.remove('armed'); }
      armed.clear();
    };
    const ending = (id: string, act: () => void) => {
      const b = menuWrap!.querySelector<HTMLButtonElement>(id)!;
      b.addEventListener('click', () => {
        if (!armed.has(b)) {
          sound.playDeny();
          disarm?.();
          armed.set(b, b.textContent ?? '');
          b.textContent = 'Abandon this run?';
          b.classList.add('armed');
          return;
        }
        sound.playConfirm();
        closeMenu();
        act();
      });
    };
    ending('#m-restart', () => engine.startNewRun());
    ending('#m-title', () => engine.returnToTitle());
    hooks.onLayoutChange();
  }

  function closeMenu() {
    if (!menuWrap) return;
    const closing = menuWrap;
    menuWrap = null;
    disarm = undefined;
    dismissBackdrop(closing);
    hooks.onLayoutChange();
  }

  return {
    openProfile,
    cycleProfile,
    toggleSound,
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

// Anchor outside the scrolling ability column so even the last line has room.
function bindEnemyKeywords(dialog: HTMLElement) {
  const tip = el('div', 'status-tip enemy-keyword-tip z');
  tip.id = 'enemy-keyword-tip';
  tip.setAttribute('role', 'tooltip');
  dialog.appendChild(tip);
  const hide = () => { tip.classList.remove('on'); };
  dialog.querySelector('.profile-right')?.addEventListener('scroll', hide);
  for (const word of dialog.querySelectorAll<HTMLElement>('.profile-ab .kw')) {
    const [id] = extractKeywordIds(word.textContent ?? '');
    if (!id) continue;
    word.tabIndex = 0;
    word.setAttribute('aria-describedby', tip.id);
    const show = () => {
      tip.textContent = KEYWORDS[id].description;
      const box = word.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const scale = Number(getComputedStyle(dialog).getPropertyValue('--ui')) || 1;
      const x = Math.min(innerWidth - width - 8, Math.max(8, box.left + (box.width - width) / 2));
      const below = box.top <= height + 12;
      tip.classList.toggle('below', below);
      tip.style.left = `${x / scale}px`;
      tip.style.top = `${(below ? box.bottom + 8 : box.top - height - 8) / scale}px`;
      tip.classList.add('on');
    };
    word.addEventListener('pointerenter', show);
    word.addEventListener('pointerleave', hide);
    word.addEventListener('focus', show);
    word.addEventListener('blur', hide);
    word.addEventListener('click', show);
  }
}
