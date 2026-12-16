import type { Combatant } from './types';

export const MIDLINE = 640;
export const CENTRE_GAP = 10;
type StageUnit = Pick<Combatant, 'isHero' | 'slotIndex' | 'baseHeight' | 'isBoss'>;

function stageScale(unit: StageUnit, aspect: number) {
  const front = unit.slotIndex === 1;
  const heroScale = front ? 1.38 : 1.0;
  if (unit.isHero) return heroScale;

  if (unit.isBoss) {
    const height = Math.min(450, 450 / aspect, unit.baseHeight * 1.28);
    return Math.max(330, height) / unit.baseHeight;
  }

  const minHeight = front ? 304 : aspect > 1.8 ? 140 : 180;
  const maxHeight = front ? 415 : 276;
  const maxWidth = front ? 384 : 246;
  const desired = unit.baseHeight * (front ? 1.48 : 1.12);
  return Math.min(maxHeight, Math.max(minHeight, Math.min(maxWidth / aspect, desired))) / unit.baseHeight;
}

// Reserve fallen slots so the rest of the formation stays planted.
export function formationFor<T extends StageUnit>(units: T[], aspectOf: (unit: T) => number) {
  const longBodies = units.some(unit => unit.slotIndex !== 1 && aspectOf(unit) > 1.8);
  return { rearY: longBodies ? 524 : 560 };
}

// Center each side at 1/4 of the viewport and spread flanks outward for clear silhouettes.
export function slotX(unit: Pick<StageUnit, 'isHero' | 'slotIndex'>, viewportWidth: number) {
  const sideCenter = (unit.isHero ? -0.25 : 0.25) * viewportWidth;
  const flankOffset = (unit.slotIndex - 1) * (23 / 160) * viewportWidth;
  return MIDLINE + sideCenter + flankOffset;
}

export function stageSlot(unit: StageUnit, aspect: number, { rearY }: ReturnType<typeof formationFor>, viewportWidth = 2 * MIDLINE) {
  const front = unit.slotIndex === 1;
  return { x: slotX(unit, viewportWidth), y: front ? 664 : rearY, scale: stageScale(unit, aspect), front };
}
