// On-stage health bars and status icons, pinned over each combatant's art.
// Statuses sit ABOVE bars, icons >= 24px. Bars show when previewed, just struck, or injured.
import { iconSvg } from '../icons';
import type { Combatant } from '../types';
import { statuses } from './combatantInfo';
import type { UiContext } from './context';
import { el, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';

export type WorldBars = ReturnType<typeof createWorldBars>;

export function createWorldBars({ engine, stage, root }: UiContext, layer: HTMLElement, modalOpen: () => boolean) {
  const flash = new Map<string, number>();
  let lastEventId = -1;
  /** A hovered combatant (on stage or on the turn ribbon) shows its bar while hovered. */
  let peeked: string | null = null;
  const uiScale = () => parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;

  const statusIcons = (u: Combatant) =>
    statuses(u)
      .filter((st) => st.name !== 'Block')
      .map((st) => `<span title="${st.name}">${iconSvg(st.icon, { size: ICON_SM, color: st.color })}${st.count ? `<b>${st.count}</b>` : ''}</span>`)
      .join('');

  function render() {
    const player = engine.screen === 'battle' && engine.isPlayerTurn && !modalOpen();
    const now = performance.now();
    const previews = player ? engine.targetPreviews : new Map();
    const targets = player ? engine.highlightedTargetIds : new Set<string>();
    for (const [id, until] of flash) if (until <= now) flash.delete(id);

    const keep = new Set<string>();
    const living = engine.screen === 'battle' && !modalOpen()
      ? engine.allUnits.filter((u) => u.currentHP > 0)
      : [];

    for (const u of living) {
      const id = u.id;
      const p = previews.get(id);
      // A preview earns a bar only when it changes something or marks a target:
      // the caster's own untouched bar stays hidden.
      const isPreviewed = Boolean(
        p && (p.predictedDamage || p.predictedHeal || p.selfCost || p.predictedShield || targets.has(id))
      );
      const isAnimated = flash.has(id);
      const isInjured = u.currentHP / Math.max(1, u.maxHP) < 0.5;
      const showBar = isPreviewed || isAnimated || isInjured || peeked === id;
      const stHtml = statusIcons(u);
      if (!showBar && !stHtml) continue;

      keep.add(id);
      const w = pct(u);
      let fill = w;
      let prev = '';
      const chips: string[] = [];

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - p.predictedDamage - p.blockSpent);
        fill = (after / u.maxHP) * 100;
        prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: ICON_SM, color: PALETTE.foeSoft })}</span>`);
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

      // Block needs its own edge. Overlaying it on full Health hid the damage underneath.
      const block = u.shield + (p?.predictedShield ?? 0);
      const changing = p?.predictedShield || p?.blockSpent || 0;
      const blockBar = block ? `<div class="block-edge" style="width:${Math.min(100, block / u.maxHP * 100)}%">${
        changing ? `<i class="${p?.blockSpent ? 'spent' : 'gained'}" style="width:${changing / block * 100}%"></i>` : ''
      }</div>` : '';
      let a = layer.querySelector<HTMLElement>(`.anchor[data-tube="${id}"]`);
      if (!a) {
        a = el('div', 'anchor');
        a.dataset.tube = id;
        layer.prepend(a);
      }

      const target = targets.has(id);
      const topRow = `${stHtml}${chips.join('')}`;

      a.innerHTML = `<div class="wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}">
        ${topRow ? `<div class="wbar-top">${topRow}</div>` : ''}
        ${showBar ? `<div class="track"><i class="f" style="width:${fill}%"></i>${prev}</div>${blockBar}` : ''}
      </div>`;
    }

    for (const a of layer.querySelectorAll<HTMLElement>('.anchor[data-tube]')) {
      if (!keep.has(a.dataset.tube!)) a.remove();
    }
    place();
  }

  function place() {
    const s = uiScale();
    for (const a of layer.querySelectorAll<HTMLElement>('.anchor[data-tube]')) {
      const p = stage.unitAnchor(a.dataset.tube!, 118 * s);
      if (!p) continue;
      // Keep a bar for a combatant at the frame's edge fully on screen.
      const half = 66 * s;
      a.style.left = `${Math.min(window.innerWidth - half, Math.max(half, p.x))}px`;
      a.style.top = `${Math.max(62 * s, p.artTop - 20 * s)}px`;
    }
  }

  // Bars follow actors as they move between staging positions.
  const loop = () => {
    if (engine.screen === 'battle' && layer.childElementCount) place();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  /** Briefly show bars on everyone involved in the latest animation event. */
  function trackAnimationEvent() {
    const ev = engine.latestAnimationEvent;
    if (!ev || ev.id === lastEventId) return;
    lastEventId = ev.id;
    // Only those the action touches: an attacker's untouched bar stays hidden.
    const struck = [...new Set([...ev.targetIds, ...ev.floatingTexts.map((f) => f.targetId)])];
    setTimeout(() => {
      if (engine.screen !== 'battle') return;
      const until = performance.now() + 1300;
      for (const id of struck) flash.set(id, until);
      render();
      setTimeout(() => { if (engine.screen === 'battle') render(); }, 1350);
    }, 235);
  }

  function peek(id: string | null) {
    if (peeked === id) return;
    peeked = id;
    render();
  }

  return { render, trackAnimationEvent, peek, clearFlash: () => { flash.clear(); peeked = null; } };
}
