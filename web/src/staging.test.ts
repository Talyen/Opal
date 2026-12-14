import { describe, expect, it } from 'vitest';
import { ADVANCE_DELAY_S, easeInOut, STAGE_MOVE_S, STEP_LEAN, STEP_LIFT, StageTravel, stageOrder } from './staging';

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

  it('steps while moving and stands still once settled', () => {
    const t = new StageTravel(back);
    expect(t.gait).toEqual({ lift: 0, lean: 0 });
    t.aim(front);
    t.step(ADVANCE_DELAY_S / 2);
    expect(t.gait).toEqual({ lift: 0, lean: 0 });
    let peak = 0;
    let lands = 0;
    let prev = 0;
    let rising = true;
    for (let i = 0; i < 200; i++) {
      t.step(STAGE_MOVE_S / 200);
      const { lift, lean } = t.gait;
      expect(lift).toBeLessThanOrEqual(STEP_LIFT);
      expect(lean).toBeGreaterThanOrEqual(0);
      expect(lean).toBeLessThanOrEqual(STEP_LEAN);
      if (rising && lift < prev) rising = false;
      if (!rising && lift > prev) { lands++; rising = true; }
      peak = Math.max(peak, lift);
      prev = lift;
    }
    expect(peak).toBeGreaterThan(STEP_LIFT * 0.95);
    expect(lands).toBeGreaterThanOrEqual(1);
    t.step(0.1);
    expect(t.gait).toEqual({ lift: 0, lean: 0 });
  });

  it('leans toward the side it moves to', () => {
    const t = new StageTravel(front);
    t.aim({ ...back, x: front.x + 214 });
    t.step(STAGE_MOVE_S / 2);
    expect(t.gait.lean).toBeGreaterThan(STEP_LEAN * 0.9);
    const u = new StageTravel(front);
    u.aim(back);
    u.step(STAGE_MOVE_S / 2);
    expect(u.gait.lean).toBeLessThan(0);
  });

  it('orders by feet first and slot second', () => {
    expect(stageOrder(530, 13)).toBeGreaterThan(stageOrder(516, 40));
    expect(stageOrder(716, 48)).toBeGreaterThan(stageOrder(716, 44));
  });
});
