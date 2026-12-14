import { describe, expect, it } from 'vitest';
import { ADVANCE_DELAY_S, easeInOut, STAGE_MOVE_S, StageTravel, stageOrder } from './staging';

const back = { x: 120, y: 530, scale: 0.9 };
const front = { x: 256, y: 716, scale: 1.64 };

describe('stage travel', () => {
  it('eases in and out', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(0.9)).toBeGreaterThan(0.9);
  });

  it('holds an advance until the replaced combatant has started back', () => {
    const t = new StageTravel(back);
    t.aim(front);
    expect(t.step(ADVANCE_DELAY_S * 0.9)).toEqual(back);
    const receding = new StageTravel(front);
    receding.aim(back);
    expect(receding.step(ADVANCE_DELAY_S * 0.9).y).toBeLessThan(front.y);
  });

  it('keeps height and scale on one depth', () => {
    const t = new StageTravel(back);
    t.aim(front);
    t.step(ADVANCE_DELAY_S);
    for (let i = 0; i < 8; i++) {
      const p = t.step(STAGE_MOVE_S / 8);
      const depth = (p.y - back.y) / (front.y - back.y);
      expect(Math.log(p.scale / back.scale) / Math.log(front.scale / back.scale)).toBeCloseTo(depth, 6);
    }
    expect(t.settled).toBe(true);
    expect(t.current).toEqual(front);
  });

  it('turns from where it stands when re-aimed mid-move', () => {
    const t = new StageTravel(front);
    t.aim(back);
    const mid = { ...t.step(STAGE_MOVE_S / 2) };
    t.aim(front);
    expect(t.step(0)).toEqual(mid);
  });

  it('orders by feet first and slot second', () => {
    expect(stageOrder(530, 13)).toBeGreaterThan(stageOrder(516, 40));
    expect(stageOrder(716, 48)).toBeGreaterThan(stageOrder(716, 44));
  });
});
