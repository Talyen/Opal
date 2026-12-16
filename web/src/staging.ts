import type { Combatant } from './types';

export const MIDLINE = 640;
export const CENTRE_GAP = 12;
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

// Share the widest flank's clearance across both teams, including fallen slots.
export function formationFor<T extends StageUnit>(units: T[], aspectOf: (unit: T) => number) {
  let inset = 120;
  let rearY = 596;
  for (const unit of units) {
    if (unit.slotIndex === 1) continue;
    const aspect = aspectOf(unit);
    // Keep both rear ranks visible above the centre when a long animal spans its slot.
    if (aspect > 1.8) rearY = 536;
    inset = Math.max(inset, unit.baseHeight * stageScale(unit, aspect) * aspect / 2 + CENTRE_GAP);
  }
  return { inset, rearY };
}

export function stageSlot(unit: StageUnit, aspect: number, { inset, rearY }: ReturnType<typeof formationFor>) {
  const front = unit.slotIndex === 1;
  const centre = unit.isHero ? MIDLINE / 2 : MIDLINE * 1.5;
  const x = centre + (unit.slotIndex - 1) * (MIDLINE / 2 - inset);
  return { x, y: front ? 716 : rearY, scale: stageScale(unit, aspect), front };
}
