// On-stage health bars and status icons, pinned over each combatant's art.
// Statuses sit ABOVE bars, icons >= 24px. Bars show when previewed, just struck, or injured.
import { iconSvg } from '../icons';
import type { Combatant, TargetPreview } from '../types';
import { statuses } from './combatantInfo';
import type { UiContext } from './context';
import { el, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';

export type WorldBars = ReturnType<typeof createWorldBars>;

function blockIcon(current: number, preview?: TargetPreview) {
  const gained = preview?.predictedShield ?? 0;
  const spent = preview?.blockSpent ?? 0;
  if (!current && !gained) return '';
  const next = current + gained - spent;
  const label = next === current ? `Block ${current}` : `Block ${current} → ${next}`;
  return `<button type="button" class="block-icon${current !== next ? ' changing' : ''}" aria-label="${label}">
    ${iconSvg('shield', { size: ICON_SM, color: 'currentColor' })}<b>${current || `+${gained}`}</b>
    <span class="block-tip" role="tooltip">${label}</span>
  </button>`;
}

export function createWorldBars({ engine, stage, root }: UiContext, layer: HTMLElement, modalOpen: () => boolean) {
  layer.addEventListener('click', (e) => {
    if (e.target instanceof Element) e.target.closest<HTMLButtonElement>('.block-icon')?.focus({ preventScroll: true });
  });

  const views = new WeakMap<HTMLElement, string>();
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
      const stHtml = blockIcon(u.shield, p) + statusIcons(u);
      if (!showBar && !stHtml) continue;

      keep.add(id);
      const w = pct(u);
      let fill = w;
      let prev = '';
      const chips: string[] = [];

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - (p.predictedDamage - p.blockSpent));
        fill = (after / u.maxHP) * 100;
        if (fill < w) prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: ICON_SM, color: PALETTE.foeSoft })}</span>`);
      }
      if (p?.selfCost) {
        const after = Math.max(1, u.currentHP - p.selfCost);
        fill = (after / u.maxHP) * 100;
        if (fill < w) prev = `<i class="p" style="left:${fill}%;width:${w - fill}%"></i>`;
      }
      if (p?.predictedHeal) {
        const aw = Math.min(100, ((u.currentHP + p.predictedHeal) / u.maxHP) * 100);
        prev = `<i class="p heal-p" style="left:${w}%;width:${aw - w}%"></i>`;
      }

      let a = layer.querySelector<HTMLElement>(`.anchor[data-tube="${id}"]`);
      if (!a) {
        a = el('div', 'anchor');
        a.dataset.tube = id;
        layer.prepend(a);
      }

      const target = targets.has(id);
      const topRow = `${stHtml}${chips.join('')}`;

      const html = `<div class="wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}">
        ${topRow ? `<div class="wbar-top">${topRow}</div>` : ''}
        ${showBar ? `<div class="track"><i class="f" style="width:${fill}%"></i>${prev}</div>` : ''}
      </div>`;
      // Keep focus and hover intact across unrelated HUD refreshes.
      if (views.get(a) !== html) {
        views.set(a, html);
        a.innerHTML = html;
      }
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
      const half = 76 * s;
      a.style.left = `${Math.min(window.innerWidth - half, Math.max(half, p.x))}px`;
      const y = Math.max(62 * s, p.artTop - 20 * s);
      a.style.top = `${y}px`;
      a.classList.toggle('tip-below', y < 90 * s);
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
