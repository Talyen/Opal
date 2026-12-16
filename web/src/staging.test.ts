import { describe, expect, it } from 'vitest';
import { makeBossEncounter, makeEncounter, makeStartingParty } from './content';
import { formationFor, stageSlot } from './staging';

describe('fixed battle formation', () => {
  it('keeps each centre up front, including the boss with one attendant', () => {
    for (const team of [makeStartingParty(), makeEncounter('vigil', 0.5), makeBossEncounter()]) {
      const formation = formationFor(team, () => 1);
      const slots = team.map(unit => stageSlot(unit, 1, formation));
      const fronts = slots.filter(slot => slot.front);
      expect(fronts).toHaveLength(1);
      expect(team[slots.indexOf(fronts[0])].slotIndex).toBe(1);
      for (const slot of slots.filter(slot => !slot.front)) expect(slot.y).toBeLessThan(fronts[0].y);
    }
    expect(makeBossEncounter()[0].slotIndex).toBe(1);
  });

  for (const flankAspect of [0.59, 1.38, 1.92]) {
    it(`mirrors both rows and keeps flanks inside their half at aspect ${flankAspect}`, () => {
      const heroes = makeStartingParty();
      const foes = makeEncounter('vigil', 0.5);
      const formation = formationFor([...heroes, ...foes], unit =>
        unit.isHero ? 0.6 : unit.slotIndex === 1 ? 1.32 : flankAspect);
      for (const unit of foes) {
        const aspect = unit.slotIndex === 1 ? 1.32 : flankAspect;
        const slot = stageSlot(unit, aspect, formation);
        const hero = stageSlot(heroes[2 - unit.slotIndex], 0.6, formation);
        expect(hero.x + slot.x).toBeCloseTo(1280);
        expect(hero.y).toBe(slot.y);
        expect(slot.y).toBe(slot.front ? 688 : flankAspect > 1.8 ? 532 : 592);
        expect(slot.x).toBe([800, 960, 1120][unit.slotIndex]);
        const height = slot.scale * unit.baseHeight;
        const floor = slot.front ? 0.75 : aspect > 1.8 ? 0.53 : 0.6;
        expect(height).toBeGreaterThanOrEqual(276 * hero.scale * floor - 0.01);
        expect(slot.x - height * aspect / 2).toBeGreaterThan(640);
        expect(slot.x + height * aspect / 2).toBeLessThan(1280);
      }
    });
  }
});
