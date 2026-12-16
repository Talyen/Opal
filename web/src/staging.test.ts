import { describe, expect, it } from 'vitest';
import { makeBossEncounter, makeEncounter, makeStartingParty } from './content';
import { stageSlot } from './staging';

describe('fixed battle formation', () => {
  it('keeps each centre up front, including the boss with one attendant', () => {
    for (const team of [makeStartingParty(), makeEncounter('vigil', 0.5), makeBossEncounter()]) {
      const slots = team.map(unit => stageSlot(unit, 1));
      const fronts = slots.filter(slot => slot.front);
      expect(fronts).toHaveLength(1);
      expect(team[slots.indexOf(fronts[0])].slotIndex).toBe(1);
      for (const slot of slots.filter(slot => !slot.front)) expect(slot.y).toBeLessThan(fronts[0].y);
    }
    expect(stageSlot(makeBossEncounter()[0], 1).front).toBe(true);
  });

  it('keeps broad enemies proportional to the heroes and inside the arena', () => {
    for (const unit of makeEncounter('vigil', 0.5)) {
      const aspect = unit.slotIndex === 1 ? 1.32 : 1.92;
      const slot = stageSlot(unit, aspect);
      const height = slot.scale * unit.baseHeight;
      expect(height).toBeGreaterThanOrEqual(276 * (slot.front ? 1.64 * 0.75 : 1.06 * 0.53) - 0.01);
      expect(slot.x - height * aspect / 2).toBeGreaterThan(640);
      expect(slot.x + height * aspect / 2).toBeLessThan(1280);
    }
  });
});
