import { ImageSource, Rectangle, Texture } from 'pixi.js';
import metadata from './duelistMotion.json';
import type { FrameBounds, Pose } from './grounding';

export type Motion = 'idle' | 'lunge' | 'riposte';

interface Clip {
  impact?: number;
  fps: number;
  width: number;
  height: number;
  pad: number;
  cells: number;
  paths: string[];
  bounds: FrameBounds | null;
  poses: Pose[];
}

// Let the follow-through settle before releasing the foreground lock.
function actionMs(clip: Clip) {
  return Math.ceil(1000 * clip.cells * clip.paths.length / clip.fps) + 80;
}

export const duelistActionMs = {
  rapierLunge: actionMs(metadata.lunge),
  riposte: actionMs(metadata.riposte)
};

export interface MotionSet {
  clips: Record<Motion, Clip>;
  strips: Map<string, Blob>;
  opening?: ReturnType<typeof decodeStrip>;
}

// Keep compressed WebPs shared across instances. Pixi Assets would retain
// every decoded image, even after the last frame left the stage.
export async function loadDuelistMotion(): Promise<MotionSet> {
  if (!window.createImageBitmap) throw new Error('Bitmap decoding unavailable');
  const strips = new Map<string, Blob>();
  const paths = Object.values(metadata).flatMap(clip => clip.paths);
  await Promise.all(paths.map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(path);
    strips.set(path, await response.blob());
  }));
  // Transfer ownership to the first actor, so its normal eviction frees it.
  const opening = decodeStrip(await createImageBitmap(strips.get(metadata.idle.paths[0])!), metadata.idle);
  return { clips: metadata, strips, opening };
}

function decodeStrip(bitmap: ImageBitmap, clip: Clip) {
  const { width, height, pad, cells } = clip;
  const stride = height + 2 * pad;
  if (bitmap.width !== width + 2 * pad || bitmap.height !== cells * stride) {
    bitmap.close();
    throw new Error('Unexpected strip dimensions');
  }
  const source = new ImageSource({ resource: bitmap });
  const frames = Array.from({ length: cells }, (_, i) =>
    new Texture({ source, frame: new Rectangle(pad, pad + i * stride, width, height) }));
  return {
    frames,
    destroy() {
      for (const frame of frames) frame.destroy();
      source.destroy();
      bitmap.close();
    }
  };
}

/** One displayed strip and one lookahead per actor, shared by body and shadow. */
export class MotionWindow {
  private pages = new Map<string, ReturnType<typeof decodeStrip>>();
  private current?: string;
  private pending?: string;
  private wanted?: string;
  failed = false;

  constructor(readonly set: MotionSet) {
    if (set.opening) {
      this.pages.set(set.clips.idle.paths[0], set.opening);
      delete set.opening;
    }
  }

  private request(path: string | undefined, clip: Clip) {
    this.wanted = path;
    for (const [key, page] of this.pages) {
      if (key === this.current || key === path) continue;
      this.pages.delete(key);
      page.destroy();
    }
    if (!path || this.pending || this.pages.has(path) || this.failed) return;
    this.pending = path;
    void createImageBitmap(this.set.strips.get(path)!).then(bitmap => {
      if (this.wanted !== path) bitmap.close();
      else this.pages.set(path, decodeStrip(bitmap, clip));
    }).catch(error => {
      this.failed = true;
      console.warn('Using static character art', error);
    }).finally(() => { this.pending = undefined; });
  }

  frame(name: Motion, index: number, reverse = false) {
    const clip = this.set.clips[name];
    const strip = Math.floor(index / clip.cells);
    const path = clip.paths[strip];
    const page = this.pages.get(path);
    if (!page) {
      this.request(path, clip);
      return null;
    }
    this.current = path;
    const next = clip.paths[strip + (reverse ? -1 : 1)] ?? (name === 'idle' ? clip.paths[0] : undefined);
    this.request(next, clip);
    return page.frames[index % clip.cells];
  }

  get decodedStripCount() {
    return this.pages.size;
  }

  clear() {
    this.wanted = this.current = undefined;
    for (const page of this.pages.values()) page.destroy();
    this.pages.clear();
  }
}
