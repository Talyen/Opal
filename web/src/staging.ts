import type { Combatant } from './types';

export const MIDLINE = 640;
export const CENTRE_GAP = 10;
type StageUnit = Pick<Combatant, 'isHero' | 'slotIndex' | 'baseHeight' | 'isBoss'>;

function stageScale(unit: StageUnit, aspect: number) {
  const front = unit.slotIndex === 1;
  const heroScale = front ? 1.64 : 1.06;
  if (unit.isHero) return heroScale;

  const minimum = 276 * heroScale * (front ? 0.75 : aspect > 1.8 ? 0.53 : 0.60);
  const desired = unit.baseHeight * (unit.isBoss ? 1.35 : front ? 1.63 : 1.16);
  const width = unit.isBoss ? 458 : front ? 356 : 224;
  return Math.max(minimum, Math.min(width / aspect, desired)) / unit.baseHeight;
}

// Reserve fallen slots so the rest of the formation stays planted.
export function formationFor<T extends StageUnit>(units: T[], aspectOf: (unit: T) => number) {
  const longBodies = units.some(unit => unit.slotIndex !== 1 && aspectOf(unit) > 1.8);
  return { rearY: longBodies ? 532 : 592 };
}

// Quarter each half of the full viewport, including the extra space on wide screens.
export function slotX(unit: Pick<StageUnit, 'isHero' | 'slotIndex'>, viewportWidth: number) {
  const stepsFromMiddle = unit.slotIndex + (unit.isHero ? -3 : 1);
  return MIDLINE + stepsFromMiddle * viewportWidth / 8;
}

export function stageSlot(unit: StageUnit, aspect: number, { rearY }: ReturnType<typeof formationFor>, viewportWidth = 2 * MIDLINE) {
  const front = unit.slotIndex === 1;
  return { x: slotX(unit, viewportWidth), y: front ? 688 : rearY, scale: stageScale(unit, aspect), front };
}
