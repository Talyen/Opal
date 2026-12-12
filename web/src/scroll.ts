/**
 * The shared parchment language: every panel in the game is a scroll.
 *
 * A scroll is two rolled edges with brass finials and a parchment leaf between
 * them. It unfurls from whichever edge it hangs from: panels anchored at their
 * top (peek cards, the turn scroll, the Journal) unroll downward; panels that
 * rise from the tray (ability cards, the folio) unroll upward. Closing rolls it
 * back up the same way. Nothing fades or slides in from nowhere.
 */

export type Hang = 'top' | 'bottom';

export function makeScroll(cls: string, inner: string, hang: Hang = 'top'): HTMLElement {
  const s = document.createElement('div');
  s.className = `scroll hang-${hang} ${cls}`;
  s.innerHTML = `<div class="rod"><i class="fl l"></i><i class="fl r"></i></div><div class="leaf"><div class="in">${inner}</div></div><div class="rod"><i class="fl l"></i><i class="fl r"></i></div>`;
  return s;
}

const leafOf = (s: HTMLElement) => s.querySelector<HTMLElement>(':scope > .leaf')!;
const furlTimers = new WeakMap<HTMLElement, number>();

function cancelFurl(s: HTMLElement) {
  const timer = furlTimers.get(s);
  if (timer !== undefined) {
    clearTimeout(timer);
    furlTimers.delete(s);
  }
  s.classList.remove('closing');
}

/** Unroll from closed (or from its current length) to fit its contents. */
export function unfurl(s: HTMLElement, from: number | null = 0) {
  cancelFurl(s);
  const leaf = leafOf(s);
  const inner = leaf.firstElementChild as HTMLElement;
  const start = from ?? leaf.offsetHeight;
  leaf.style.height = `${start}px`;
  void leaf.offsetHeight;
  leaf.style.height = `${inner.offsetHeight}px`;
  s.classList.add('open');
}

/** Replace the contents and re-roll to the new length. */
export function rewrite(s: HTMLElement, html: string) {
  const leaf = leafOf(s);
  const from = leaf.offsetHeight;
  (leaf.firstElementChild as HTMLElement).innerHTML = html;
  unfurl(s, from);
}

/** Roll back up; optionally remove once closed. */
export function furl(s: HTMLElement, remove = true, done?: () => void) {
  cancelFurl(s);
  const leaf = leafOf(s);
  leaf.style.height = `${leaf.offsetHeight}px`;
  void leaf.offsetHeight;
  leaf.style.height = '0px';
  s.classList.remove('open');
  if (remove) s.classList.add('closing');
  const timer = window.setTimeout(() => {
    furlTimers.delete(s);
    if (remove) s.remove();
    done?.();
  }, 300);
  furlTimers.set(s, timer);
}
