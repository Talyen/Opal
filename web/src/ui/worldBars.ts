// On-stage health bars and status icons, pinned over each combatant's art.
// Statuses sit ABOVE bars, icons >= 24px. Bars show when previewed, just struck, or injured.
import { iconSvg } from '../icons';
import type { Combatant } from '../types';
import { highlightKeywords } from '../keywords';
import { statuses } from './combatantInfo';
import type { UiContext } from './context';
import { el, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';

export type WorldBars = ReturnType<typeof createWorldBars>;

function statusIcons(u: Combatant, prevKeys?: Set<string>) {
  return statuses(u).map((st) => {
    const label = st.count ? `${st.name} ${st.count}` : st.name;
    const fresh = prevKeys && !prevKeys.has(st.name) ? ' status-in' : '';
    return `<button type="button" class="status-icon${fresh}" data-status="${st.name}" aria-label="${label}" aria-description="${st.desc}" style="color:${st.color}">
      ${iconSvg(st.icon, { size: ICON_SM, color: 'currentColor' })}
      <span class="status-tip" role="tooltip"><strong>${label}</strong><span>${highlightKeywords(st.desc)}</span></span>
    </button>`;
  }).join('');
}

interface BarRef {
  anchor: HTMLElement;
  bar: HTMLElement;
  top: HTMLElement;
  track: HTMLElement;
  trail: HTMLElement;
  fill: HTMLElement;
  prev: HTMLElement | null;
  lastTopHtml: string;
  lastHp: number;
  lastStatusNames: Set<string>;
  leaveTimer: number;
}

export function createWorldBars({ engine, stage, root }: UiContext, layer: HTMLElement, modalOpen: () => boolean) {
  layer.addEventListener('click', (e) => {
    if (e.target instanceof Element) e.target.closest<HTMLButtonElement>('.status-icon')?.focus({ preventScroll: true });
  });

  const bars = new Map<string, BarRef>();
  const flash = new Map<string, number>();
  let lastEventId = -1;
  /** A hovered combatant (on stage or on the turn ribbon) shows its bar while hovered. */
  let peeked: string | null = null;
  const uiScale = () => parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;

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
      // Hovering another valid target previews the selected ability on it, so targets can be
      // compared without stepping a new one forward.
      const p = previews.get(id) ?? (player && peeked === id ? engine.previewAgainst(id) ?? undefined : undefined);
      // A preview earns a bar only when it changes something or marks a target:
      // the caster's own untouched bar stays hidden.
      const isPreviewed = Boolean(
        p && (p.predictedDamage || p.predictedHeal || p.selfCost || targets.has(id))
      );
      const isAnimated = flash.has(id);
      const isInjured = u.currentHP / Math.max(1, u.maxHP) < 0.5;
      const showBar = isPreviewed || isAnimated || isInjured || peeked === id;
      const unitStatuses = statuses(u);
      const statusNames = new Set(unitStatuses.map((st) => st.name));
      const existingRef = bars.get(id);
      const stHtml = statusIcons(u, existingRef?.lastStatusNames);
      if (!showBar && !stHtml) continue;

      keep.add(id);
      const w = pct(u);
      let fill = w;
      let prevLeft = 0;
      let prevWidth = 0;
      let prevHeal = false;
      const chips: string[] = [];

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - (p.predictedDamage - p.blockSpent));
        fill = (after / u.maxHP) * 100;
        if (fill < w) { prevLeft = fill; prevWidth = w - fill; }
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: ICON_SM, color: PALETTE.foeSoft })}</span>`);
      }
      if (p?.selfCost) {
        const after = Math.max(1, u.currentHP - p.selfCost);
        fill = (after / u.maxHP) * 100;
        if (fill < w) { prevLeft = fill; prevWidth = w - fill; }
      }
      if (p?.predictedHeal) {
        const aw = Math.min(100, ((u.currentHP + p.predictedHeal) / u.maxHP) * 100);
        if (aw > w) { prevLeft = w; prevWidth = aw - w; prevHeal = true; }
      }

      const target = targets.has(id);
      const topRow = `${stHtml}${chips.join('')}`;

      let ref = bars.get(id);
      if (!ref) {
        const anchor = el('div', 'anchor');
        anchor.dataset.tube = id;
        const bar = el('div', `wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}`);
        const top = el('div', 'wbar-top');
        const track = el('div', 'track');
        const trail = el('i', 'trail');
        const fillEl = el('i', 'f');
        trail.style.width = `${w}%`;
        fillEl.style.width = `${fill}%`;
        track.append(trail, fillEl);
        bar.append(top, track);
        anchor.append(bar);
        layer.prepend(anchor);
        ref = { anchor, bar, top, track, trail, fill: fillEl, prev: null, lastTopHtml: '', lastHp: u.currentHP, lastStatusNames: statusNames, leaveTimer: 0 };
        bars.set(id, ref);
      } else if (ref.leaveTimer) {
        clearTimeout(ref.leaveTimer);
        ref.leaveTimer = 0;
        ref.bar.classList.remove('leaving');
      }

      ref.bar.classList.toggle('ally', u.isHero);
      ref.bar.classList.toggle('tgt', target);

      // Update status/chip row only when its markup changes so hover/focus stays intact.
      const topSig = `${unitStatuses.map((s) => `${s.name}:${s.count ?? ''}`).join('|')}|${chips.join('')}`;
      if (ref.lastTopHtml !== topSig) {
        ref.lastTopHtml = topSig;
        ref.top.innerHTML = topRow;
        ref.lastStatusNames = statusNames;
      }
      ref.top.hidden = !topRow;
      ref.track.classList.toggle('track-hidden', !showBar);

      if (u.currentHP > ref.lastHp) {
        ref.fill.classList.remove('healed');
        void ref.fill.offsetWidth;
        ref.fill.classList.add('healed');
      }
      ref.lastHp = u.currentHP;

      // Keep the fill and delayed damage-trail nodes persistent so HP drains animate smoothly.
      ref.trail.style.width = `${w}%`;
      ref.fill.style.width = `${fill}%`;

      if (showBar && prevWidth > 0) {
        if (!ref.prev) {
          ref.prev = el('i', 'p');
          ref.track.append(ref.prev);
        }
        ref.prev.classList.toggle('heal-p', prevHeal);
        ref.prev.style.left = `${prevLeft}%`;
        ref.prev.style.width = `${prevWidth}%`;
      } else if (ref.prev) {
        ref.prev.remove();
        ref.prev = null;
      }
    }

    for (const [id, ref] of bars) {
      if (keep.has(id) || ref.leaveTimer) continue;
      if (engine.screen !== 'battle' || modalOpen()) {
        ref.anchor.remove();
        bars.delete(id);
        continue;
      }
      ref.bar.classList.remove('tgt');
      if (ref.prev) {
        ref.prev.remove();
        ref.prev = null;
      }
      ref.bar.classList.add('leaving');
      ref.leaveTimer = window.setTimeout(() => {
        ref.anchor.remove();
        bars.delete(id);
      }, 150);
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
      const x = Math.min(window.innerWidth - half, Math.max(half, p.x));
      a.style.left = `${x}px`;
      // Center the tooltip on the row, leaving space for its full width at either edge.
      const inset = 168 * s;
      const center = Math.min(window.innerWidth - inset, Math.max(inset, x));
      a.style.setProperty('--tip-offset', `${(center - x) / s}px`);
      const y = Math.max(62 * s, p.artTop - 20 * s);
      a.style.top = `${y}px`;
      a.classList.toggle('tip-below', y < 218 * s);
    }
  }

  // Bars follow actors through attacks and recoil.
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

  return {
    render,
    trackAnimationEvent,
    peek,
    clearFlash: () => {
      flash.clear();
      peeked = null;
      for (const ref of bars.values()) {
        if (ref.leaveTimer) clearTimeout(ref.leaveTimer);
        ref.anchor.remove();
      }
      bars.clear();
    }
  };
}
