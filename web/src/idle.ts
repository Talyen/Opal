import { Assets, Rectangle, Texture } from 'pixi.js';
import duelist from './duelistIdle.json';
import type { Pose } from './grounding';

export interface IdleClip {
  fps: number;
  frames: Texture[];
  poses: Pose[];
}

export async function loadDuelistIdle(): Promise<IdleClip> {
  const { width, height, pad, rows, columns, fps, poses } = duelist;
  const paths = ['assets/animations/duelist_idle_0.webp', 'assets/animations/duelist_idle_1.webp'];
  const pages = await Assets.load<Texture>(paths);
  const frames: Texture[] = [];
  const strideX = width + 2 * pad;
  const strideY = height + 2 * pad;
  for (const path of paths) {
    const page = pages[path];
    if (page.width !== columns * strideX || page.height !== rows * strideY) {
      throw new Error(`Unexpected idle sheet dimensions: ${path}`);
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const frame = new Rectangle(x * strideX + pad, y * strideY + pad, width, height);
        frames.push(new Texture({ source: page.source, frame }));
      }
    }
  }
  return { frames, fps, poses };
}
