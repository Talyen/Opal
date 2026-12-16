import type { Combatant } from './types';

export const MIDLINE = 640;

// Fixed formation in the 1280 × 720 arena. No turn, target or living-count inputs.
export function stageSlot(unit: Pick<Combatant, 'isHero' | 'slotIndex' | 'baseHeight' | 'isBoss'>, aspect: number) {
  const front = unit.slotIndex === 1;
  const y = front ? 716 : 596;
  const heroScale = front ? 1.64 : 1.06;
  if (unit.isHero) return { x: [108, 299, 510][unit.slotIndex], y, scale: heroScale, front };

  // Keep the whole silhouette on its side. Reserve half the rear row for each flank.
  const longBody = aspect > 1.8;
  const minimum = 276 * heroScale * (front ? 0.75 : longBody ? 0.53 : 0.60);
  const desired = unit.baseHeight * (unit.isBoss ? 1.35 : front ? 1.63 : 1.16);
  const width = unit.isBoss ? 458 : front ? 356 : 224;
  const height = Math.max(minimum, Math.min(width / aspect, desired));
  const halfWidth = height * aspect / 2;
  const x = front ? 960 : unit.slotIndex === 0 ? MIDLINE + 14 + halfWidth : 1270 - halfWidth;
  // Long, low silhouettes need more vertical clearance behind the elite.
  const clearance = !front && longBody ? 43 : 0;
  return { x, y: y - clearance, scale: height / unit.baseHeight, front };
}
