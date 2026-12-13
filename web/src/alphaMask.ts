import type { Texture } from 'pixi.js';

/**
 * A coarse opacity map of a sprite's artwork.
 *
 * Used for two things:
 *  - hit-testing (`contains`): uses a hole-filled, outward-dilated silhouette
 *    so interior transparent gaps never miss and outer edges have a generous
 *    hover/tap cushion while still letting background units be picked cleanly;
 *  - placement (`topBetween`): uses the exact painted pixels so health bars
 *    sit just above the real artwork.
 *
 * Coordinates are in the sprite's local texture space with anchor (0.5, 1):
 * x ∈ [-w/2, w/2], y ∈ [-h, 0].
 */
const HIT_PAD = 4; // mask cells (~16 texture px) of outward hover/tap cushion

export class AlphaMask {
  readonly w: number;
  readonly h: number;
  private readonly mw: number;
  private readonly mh: number;
  private readonly hitW: number;
  private readonly hitH: number;
  private readonly hitBits: Uint8Array;
  /** Top-most opaque row per mask column (mh when the column is empty). */
  private readonly colTop: Uint16Array;

  constructor(w: number, h: number, mw: number, mh: number, bits: Uint8Array) {
    this.w = w;
    this.h = h;
    this.mw = mw;
    this.mh = mh;
    this.colTop = new Uint16Array(mw).fill(mh);
    for (let x = 0; x < mw; x++) {
      for (let y = 0; y < mh; y++) {
        if (bits[y * mw + x]) {
          this.colTop[x] = y;
          break;
        }
      }
    }

    // 1. Fill interior transparent holes via flood-fill from exterior border
    const ext = new Uint8Array(mw * mh);
    const queue = new Int32Array(mw * mh);
    let qh = 0;
    let qt = 0;
    const pushIfOpen = (x: number, y: number) => {
      const idx = y * mw + x;
      if (!bits[idx] && !ext[idx]) {
        ext[idx] = 1;
        queue[qt++] = idx;
      }
    };
    for (let x = 0; x < mw; x++) {
      pushIfOpen(x, 0);
      pushIfOpen(x, mh - 1);
    }
    for (let y = 0; y < mh; y++) {
      pushIfOpen(0, y);
      pushIfOpen(mw - 1, y);
    }
    while (qh < qt) {
      const idx = queue[qh++];
      const x = idx % mw;
      const y = (idx - x) / mw;
      if (x > 0) pushIfOpen(x - 1, y);
      if (x + 1 < mw) pushIfOpen(x + 1, y);
      if (y > 0) pushIfOpen(x, y - 1);
      if (y + 1 < mh) pushIfOpen(x, y + 1);
    }

    const filled = new Uint8Array(mw * mh);
    for (let i = 0; i < filled.length; i++) {
      filled[i] = bits[i] || !ext[i] ? 1 : 0;
    }

    // 2. Dilate outward by HIT_PAD cells (circular kernel) onto a padded grid
    this.hitW = mw + HIT_PAD * 2;
    this.hitH = mh + HIT_PAD * 2;
    this.hitBits = new Uint8Array(this.hitW * this.hitH);
    const r2 = HIT_PAD * HIT_PAD + 1;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        if (!filled[y * mw + x]) continue;
        const cx = x + HIT_PAD;
        const cy = y + HIT_PAD;
        for (let dy = -HIT_PAD; dy <= HIT_PAD; dy++) {
          const rowOff = (cy + dy) * this.hitW;
          for (let dx = -HIT_PAD; dx <= HIT_PAD; dx++) {
            if (dx * dx + dy * dy <= r2) {
              this.hitBits[rowOff + (cx + dx)] = 1;
            }
          }
        }
      }
    }
  }

  contains(x: number, y: number): boolean {
    const hx = Math.floor(((x + this.w / 2) / this.w) * this.mw) + HIT_PAD;
    const hy = Math.floor(((y + this.h) / this.h) * this.mh) + HIT_PAD;
    if (hx < 0 || hy < 0 || hx >= this.hitW || hy >= this.hitH) return false;
    return this.hitBits[hy * this.hitW + hx] === 1;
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

const cache = new WeakMap<Texture, AlphaMask | null>();
const STEP = 4; // one mask cell per 4×4 texture pixels
const SOLID = 96; // alpha above which a pixel counts as "art" (ignores faint haze and glow)

export function alphaMaskFor(tex: Texture): AlphaMask | null {
  // Atlas frames share a source, but each has its own silhouette.
  if (cache.has(tex)) return cache.get(tex)!;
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
  cache.set(tex, mask);
  return mask;
}
