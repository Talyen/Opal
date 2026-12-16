import { sound } from '../audio';
import { highlightKeywords } from '../keywords';
import type { Combatant } from '../types';

/** Standardized icon sizes (at 1280x720 design px, scaled with --ui; 24px strict floor). */
export const ICON_SM = 24;
export const ICON_MD = 28;

/** How long a press must last before it counts as a hold. */
export const HOLD_PEEK = 320;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pct = (u: Combatant) => Math.max(0, Math.min(100, (u.currentHP / Math.max(1, u.maxHP)) * 100));

/** Bold and color-code combat keywords (keywords.ts) across tooltips, Profile modal, and Battle Menu. */
/** A relic's trigger opens its line, such as `On Kill:`. */
const TRIGGER = /^(On Kill|Battle Start):/;

export function formatLines(desc: string): string {
  return desc
    .split('\n')
    .filter(Boolean)
    .map((line) => `<div class="tip-line">${highlightKeywords(line).replace(TRIGGER, '<span class="trigger">$1:</span>')}</div>`)
    .join('');
}

/**
 * Shared across every pressable surface: after a hold or peek ends, taps are ignored
 * until `suppressUntil` so a release never casts.
 */
export interface InputGate {
  suppressUntil: number;
}

export interface Hold {
  tap?: () => void;
  peek?: () => void;
  release?: () => void;
  sheet?: () => void;
}

/** Touch hold helper (no intermediate peek tooltip; hold goes straight to action). */
export function holdable(target: HTMLElement, h: Hold, gate: InputGate) {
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
    target.classList.add('holding');
    try { target.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
    if (h.peek) t1 = window.setTimeout(() => { state = 'peek'; h.peek?.(); }, HOLD_PEEK);
    else if (h.sheet) t1 = window.setTimeout(() => { state = 'sheet'; h.sheet?.(); }, HOLD_PEEK);
  });
  const up = (ok: boolean) => {
    clearTimeout(t1);
    target.classList.remove('holding');
    if (state === 'down' && ok) h.tap?.();
    if (state === 'peek') h.release?.();
    if (state === 'peek' || state === 'sheet') gate.suppressUntil = performance.now() + 380;
    state = 'idle';
  };
  target.addEventListener('pointerup', (ev) => { if (ev.button !== 2) up(true); });
  target.addEventListener('pointercancel', () => up(false));
}
