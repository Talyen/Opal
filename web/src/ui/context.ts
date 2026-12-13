import type { BattleStage } from '../BattleStage';
import type { CombatEngine } from '../engine';
import type { InputGate } from './dom';

/** What every UI module shares. Built once in main.ts. */
export interface UiContext {
  engine: CombatEngine;
  stage: BattleStage;
  root: HTMLElement;
  gate: InputGate;
}
