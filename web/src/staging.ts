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
/** Peak lift of a footfall, in design pixels at background scale 1. */
export const STEP_LIFT = 5;
/** Peak lean into a sideways move, in radians (about 2.6°). */
export const STEP_LEAN = 0.045;
/** Design pixels covered per step. */
const STRIDE = 110;

/** Body offset for one frame of a depth move: lift off the ground and lean into the move. */
export interface Gait {
  lift: number;
  lean: number;
}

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
  private depth = 1;
  private steps = 0;
  private heading = 0;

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
    const dx = goal.x - this.from.x;
    this.steps = Math.max(2, Math.round(Math.hypot(dx, goal.y - this.from.y) / STRIDE));
    this.heading = Math.sign(dx) * Math.min(1, Math.abs(dx) / STRIDE);
  }

  /**
   * Footfalls follow ground covered, so steps land evenly however the move
   * eases. Each step lifts the body and lands at a footfall, and the lean
   * peaks mid-move. A settled combatant stands still.
   */
  get gait(): Gait {
    if (this.settled || this.depth <= 0) return { lift: 0, lean: 0 };
    return {
      lift: STEP_LIFT * Math.abs(Math.sin(Math.PI * this.steps * this.depth)),
      lean: STEP_LEAN * this.heading * Math.sin(Math.PI * this.depth)
    };
  }

  step(dt: number): Readonly<Placement> {
    this.elapsed += dt;
    const e = easeInOut((this.elapsed - this.delay) / STAGE_MOVE_S);
    this.depth = e;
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
