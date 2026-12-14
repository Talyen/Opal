// Spoils offered after a won battle (the Wish keyword: choose one of three).
// The engine applies them; the event screen shows them with icons of its own.
import type { Relic, RewardId } from './types';

export interface RewardDef {
  id: RewardId;
  title: string;
  /** What the offer does, in keyword wording. */
  detail: string;
  /** Kept for the rest of the run and listed in the Battle Menu. */
  relic?: Relic;
}

// Keep the order stable for seeded replays.
export const REWARDS: readonly RewardDef[] = [
  {
    id: 'oracle',
    title: 'Oracle Lens',
    detail: 'Reveal every enemy’s intent for the rest of the run.',
    relic: { id: 'oracle_lens', name: 'Oracle Lens', description: 'Enemy intents are revealed.' }
  },
  {
    id: 'whetstone',
    title: 'Whetstone',
    detail: 'Every hero’s Basic deals 1 more damage.',
    relic: { id: 'whetstone', name: 'Whetstone', description: 'Every hero’s Basic deals 1 more damage.' }
  },
  {
    id: 'bulwark',
    title: 'Bulwark Charm',
    detail: 'Every hero starts each battle with 2 Block.',
    relic: { id: 'bulwark_charm', name: 'Bulwark Charm', description: 'Every hero starts each battle with 2 Block.' }
  },
  { id: 'salts', title: 'Smelling Salts', detail: 'Every hero restores 4 Sanity.\nAfflicted heroes recover.' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Every hero restores 5 Health.\nThe fallen rise with 5 Health.' },
  { id: 'oil', title: 'Lamp Oil', detail: 'Gain 4 Torchlight.' }
];

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;
