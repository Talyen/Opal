/** Where a combatant stands: feet position in design pixels and its depth scale. */
export interface Placement {
  x: number;
  y: number;
  scale: number;
}

/** Seconds for a combatant to cross between background and foreground. */
export const STAGE_MOVE_S = 0.42;
/** Combatants stepping forward wait this long, so whoever they replace is already stepping back. */
export const ADVANCE_DELAY_S = 0.09;

export function easeInOut(t: number) {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

function same(a: Placement, b: Placement) {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.scale - b.scale) < 0.0001;
}

/**
 * Moves a combatant between stage slots along one eased depth value.
 * Height and scale share that value, so feet track the ground plane while the
 * figure grows or shrinks, and the move eases in as well as out.
 */
export class StageTravel {
  private from: Placement;
  private to: Placement;
  private now: Placement;
  private elapsed = 0;
  private delay = 0;

  constructor(start: Placement) {
    this.from = { ...start };
    this.to = { ...start };
    this.now = { ...start };
    this.elapsed = STAGE_MOVE_S;
  }

  get current(): Readonly<Placement> {
    return this.now;
  }

  get settled() {
    return this.elapsed >= this.delay + STAGE_MOVE_S;
  }

  /** Head for a slot. Re-aiming mid-move starts from where the combatant stands now. */
  aim(goal: Placement) {
    if (same(goal, this.to)) return;
    this.from = { ...this.now };
    this.to = { ...goal };
    this.elapsed = 0;
    this.delay = goal.scale > this.from.scale + 0.01 ? ADVANCE_DELAY_S : 0;
  }

  step(dt: number): Readonly<Placement> {
    this.elapsed += dt;
    const e = easeInOut((this.elapsed - this.delay) / STAGE_MOVE_S);
    // Geometric scale growth reads as steady approach; height follows the same depth.
    this.now = {
      x: this.from.x + (this.to.x - this.from.x) * e,
      y: this.from.y + (this.to.y - this.from.y) * e,
      scale: this.from.scale * (this.to.scale / this.from.scale) ** e
    };
    return this.now;
  }
}

/**
 * Draw order from where a combatant stands this frame, so two combatants
 * passing each other swap at the moment they cross. The slot's own order
 * breaks ties between combatants on the same line.
 */
export function stageOrder(feetY: number, slotZ: number) {
  return Math.round(feetY * 10) * 100 + slotZ;
}
