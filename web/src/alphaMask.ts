import { Texture } from 'pixi.js';

/**
 * A coarse opacity map of a sprite's artwork.
 *
 * Used for two things:
 *  - hit-testing: only the painted parts of a combatant are tappable, so a tap
 *    on the empty space around one falls through to whoever stands behind;
 *  - placement: where the top of the artwork is over any span of columns,
 *    so health bars sit just above the art instead of across a face.
 *
 * Coordinates are in the sprite's local texture space with anchor (0.5, 1):
 * x ∈ [-w/2, w/2], y ∈ [-h, 0].
 */
export class AlphaMask {
  readonly w: number;
  readonly h: number;
  private readonly mw: number;
  private readonly mh: number;
  private readonly bits: Uint8Array;
  /** Top-most opaque row per mask column (mh when the column is empty). */
  private readonly colTop: Uint16Array;

  constructor(w: number, h: number, mw: number, mh: number, bits: Uint8Array) {
    this.w = w;
    this.h = h;
    this.mw = mw;
    this.mh = mh;
    this.bits = bits;
    this.colTop = new Uint16Array(mw).fill(mh);
    for (let x = 0; x < mw; x++) {
      for (let y = 0; y < mh; y++) {
        if (bits[y * mw + x]) {
          this.colTop[x] = y;
          break;
        }
      }
    }
  }

  contains(x: number, y: number): boolean {
    const mx = Math.floor(((x + this.w / 2) / this.w) * this.mw);
    const my = Math.floor(((y + this.h) / this.h) * this.mh);
    if (mx < 0 || my < 0 || mx >= this.mw || my >= this.mh) return false;
    return this.bits[my * this.mw + mx] === 1;
  }

  /** Local y of the highest opaque pixel between local x0 and x1 (or 0 if none). */
  topBetween(x0: number, x1: number): number {
    const a = Math.max(0, Math.floor(((Math.min(x0, x1) + this.w / 2) / this.w) * this.mw));
    const b = Math.min(this.mw - 1, Math.ceil(((Math.max(x0, x1) + this.w / 2) / this.w) * this.mw));
    let top = this.mh;
    for (let x = a; x <= b; x++) top = Math.min(top, this.colTop[x]);
    return (top / this.mh) * this.h - this.h;
  }
}

const cache = new Map<string, AlphaMask | null>();
const STEP = 4; // one mask cell per 4×4 texture pixels
const SOLID = 96; // alpha above which a pixel counts as "art" (ignores faint haze and glow)

export function alphaMaskFor(tex: Texture): AlphaMask | null {
  const key = String(tex.source.uid);
  if (cache.has(key)) return cache.get(key)!;
  let mask: AlphaMask | null = null;
  try {
    const res = tex.source.resource as CanvasImageSource | undefined;
    const w = tex.width;
    const h = tex.height;
    if (res && w && h) {
      const mw = Math.max(1, Math.round(w / STEP));
      const mh = Math.max(1, Math.round(h / STEP));
      const canvas = document.createElement('canvas');
      canvas.width = mw;
      canvas.height = mh;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(res, tex.frame.x, tex.frame.y, w, h, 0, 0, mw, mh);
      const data = ctx.getImageData(0, 0, mw, mh).data;
      const bits = new Uint8Array(mw * mh);
      for (let i = 0; i < bits.length; i++) bits[i] = data[i * 4 + 3] > SOLID ? 1 : 0;
      mask = new AlphaMask(w, h, mw, mh, bits);
    }
  } catch {
    mask = null; // fall back to rectangular hit areas
  }
  cache.set(key, mask);
  return mask;
}
