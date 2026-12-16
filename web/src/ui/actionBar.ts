// Bottom-center circular cooldown action bar (no SP): one medallion per ability kind.
import { abilityFace } from './abilityFace';
import { sound } from '../audio';
import { iconSvg } from '../icons';
import type { AbilityKind, Combatant } from '../types';
import { abilityText, canUse, cooldownOf } from './combatantInfo';
import type { UiContext } from './context';
import { el, formatLines, holdable, ICON_SM } from './dom';
import { PALETTE } from '../palette';

const KINDS: AbilityKind[] = ['basic', 'skill', 'ultimate'];

interface CardRef {
  kind: AbilityKind;
  el: HTMLElement;
  img: HTMLImageElement;
  charge: HTMLElement | null;
  lastCd: number | null;
  heroId: string | null;
}

export type ActionBar = ReturnType<typeof createActionBar>;

export function createActionBar({ engine, gate }: UiContext) {
  const actionBar = el('div', 'action-bar obj z');
  const cardTip = el('div', 'card-tip panel');
  cardTip.setAttribute('role', 'tooltip');
  const cardRow = el('div', 'card-row');
  actionBar.append(cardTip, cardRow);

  let hoveredCardKind: AbilityKind | null = null;
  let tipCloseTimer = 0;
  let lastActive: string | null = null;
  const cdMax = new Map<string, number>();

  const deny = (cardEl: HTMLElement) => {
    sound.playDeny();
    cardEl.classList.remove('deny');
    void cardEl.offsetWidth;
    cardEl.classList.add('deny');
  };

  const castPulse = (cardEl: HTMLElement) => {
    cardEl.classList.remove('casting');
    void cardEl.offsetWidth;
    cardEl.classList.add('casting');
  };

  const pulseSelected = () => {
    const kind = engine.selectedAbilityKind;
    const cardRef = kind ? cards.find((x) => x.kind === kind) : null;
    if (cardRef) castPulse(cardRef.el);
  };

  function showCardTip(kind: AbilityKind | null, immediate = false) {
    clearTimeout(tipCloseTimer);
    tipCloseTimer = 0;
    hoveredCardKind = kind;
    if (!kind || !engine.isPlayerTurn || !engine.activeHero) {
      if (immediate || !cardTip.classList.contains('on')) {
        cardTip.classList.remove('on');
      } else {
        // Brief bridge across the 12px gap between medallions so the tooltip glides instead of snapping.
        tipCloseTimer = window.setTimeout(() => {
          tipCloseTimer = 0;
          if (!hoveredCardKind) cardTip.classList.remove('on');
        }, 90);
      }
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
        ? `<span class="cd-pill">${iconSvg('hourglass', { size: ICON_SM, color: PALETTE.goldLight })}${cd}</span>`
        : '';
    // Snap horizontal placement when opening fresh; glide gently when scrubbing between medallions.
    const slot = cardRef.el.parentElement!;
    const centerX = slot.offsetLeft + slot.offsetWidth / 2;
    const wasOn = cardTip.classList.contains('on');
    if (!wasOn) cardTip.classList.add('snap');
    cardTip.style.setProperty('--anchor', `${centerX}px`);
    cardTip.innerHTML = `<div class="tip-hd"><h4>${a.name}</h4>${cdHtml}</div><div class="tip-body">${formatLines(abilityText(hero, a))}</div>`;
    if (!wasOn) {
      void cardTip.offsetWidth;
      cardTip.classList.remove('snap');
    }
    cardTip.classList.add('on');
  }

  const tapCard = (kind: AbilityKind, cardEl: HTMLElement) => {
    const hero = engine.activeHero;
    if (!engine.isPlayerTurn || !hero) return;
    const a = hero.abilities.find((x) => x.kind === kind);
    if (!a) return;
    if (!canUse(hero, a)) {
      deny(cardEl);
      return;
    }
    if (engine.selectedAbilityKind === kind) {
      sound.playConfirm();
      castPulse(cardEl);
      void engine.confirmSelectedAbility();
    } else {
      sound.playCardSelect();
      engine.selectAbility(kind, false);
    }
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
    c.addEventListener('blur', () => { if (hoveredCardKind === kind) showCardTip(null, true); });

    holdable(
      c,
      {
        tap: () => tapCard(kind, c),
        peek: () => showCardTip(kind),
        release: () => showCardTip(null, true)
      },
      gate
    );
    return ref;
  });

  function render(hero: Combatant | null, player: boolean, away: boolean) {
    actionBar.classList.toggle('away', away);
    if (hero) {
      for (const c of cards) {
        const a = hero.abilities.find((x) => x.kind === c.kind);
        if (!a) continue;
        const swappedHero = c.heroId !== hero.id;
        if (swappedHero) {
          c.img.src = abilityFace(a);
          if (c.charge) (c.charge.firstElementChild as HTMLImageElement).src = c.img.src;
          c.heroId = hero.id;
          c.lastCd = null;
        }
        const sel = player && engine.selectedAbilityKind === c.kind;
        const usable = canUse(hero, a);
        c.el.classList.toggle('sel', sel);
        c.el.classList.toggle('dark', !usable);
        c.el.setAttribute('aria-label', a.name);
        c.el.setAttribute('aria-pressed', String(sel));
        c.el.setAttribute('aria-disabled', String(!usable));

        if ((c.kind === 'skill' || c.kind === 'ultimate') && c.charge) {
          const cd = cooldownOf(hero, c.kind);
          const cdKey = `${hero.id}:${c.kind}`;
          const max = Math.max(cdMax.get(cdKey) ?? 0, cd, a.cooldownTurns ?? (c.kind === 'skill' ? 2 : 4));
          cdMax.set(cdKey, max);
          const sameHero = c.lastCd !== null;
          if (swappedHero) c.charge.classList.add('snap');
          c.charge.style.height = `${cd > 0 ? (1 - cd / max) * 100 : 100}%`;
          c.el.classList.toggle('cooling', cd > 0);
          if (swappedHero) {
            void c.charge.offsetWidth;
            c.charge.classList.remove('snap');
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

    if (engine.activeUnitId !== lastActive) {
      lastActive = engine.activeUnitId;
      showCardTip(null, true);
    }
  }

  /** Keys 1-3: deny a cooling ability, otherwise select it (pressing again confirms). */
  function pressKey(kind: AbilityKind) {
    const hero = engine.activeHero;
    const a = hero?.abilities.find((x) => x.kind === kind);
    const c = cards.find((x) => x.kind === kind)!;
    if (hero && a && !canUse(hero, a)) {
      deny(c.el);
      showCardTip(kind);
      return;
    }
    if (engine.selectedAbilityKind === kind) {
      sound.playConfirm();
      castPulse(c.el);
    } else {
      sound.playCardSelect();
    }
    engine.selectAbility(kind, true);
    // Keyboard players have no hover, so the tooltip follows the key-selected medallion.
    // A confirming press ends the turn, which hides it again.
    showCardTip(kind);
  }

  return {
    el: actionBar,
    /** The pointer rests on a current target, so tapping it would cast the selection. */
    arm: (on: boolean) => actionBar.classList.toggle('arming', on),
    pulseSelected,
    render,
    pressKey,
    hideTip: () => showCardTip(null, true),
    /** Forget the last active hero so the tooltip resets when battle starts again. */
    reset: () => { lastActive = null; }
  };
}
