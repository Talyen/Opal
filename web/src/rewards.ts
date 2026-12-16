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

/** A spoil that is kept as a relic, worded the same on the card and in the Battle Menu. */
const relicReward = (id: RewardId, title: string, relicId: string, detail: string): RewardDef => ({
  id,
  title,
  detail,
  relic: { id: relicId, name: title, description: detail }
});

export const CROWN_DESCRIPTION = 'Battle Start: Every hero gains 1 Forge\nUltimates start 1 turn closer to ready';

// Keep the order stable for seeded replays.
export const REWARDS: readonly RewardDef[] = [
  relicReward('whetstone', 'Whetstone', 'whetstone', 'Basics deal 1 more damage'),
  relicReward('bulwark', 'Bulwark Charm', 'bulwark_charm', 'Battle Start: Every hero gains 2 Block'),
  relicReward('ember', 'Ember Phial', 'ember_phial', 'On Kill: Gain 1 Torch'),
  relicReward('veil', 'Mourning Veil', 'mourning_veil', 'On Kill: Every hero restores 1 Sanity'),
  relicReward('thornwreath', 'Thornwreath', 'thornwreath', 'Battle Start: Every hero gains 2 Thorns'),
  relicReward('hook', 'Bloodletter’s Hook', 'bloodletters_hook', 'Physical damage can cause Bleed (20%)'),
  relicReward('knucklebone', 'Saint’s Knucklebone', 'saints_knucklebone', 'Each battle, revive the first fallen hero at 1 Health'),
  relicReward('wick', 'Long Wick', 'long_wick', 'Torch dims every other round'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Every hero restores 4 Sanity\nAfflicted heroes recover' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Every hero restores 5 Health\nRevive fallen heroes at 5 Health' },
  { id: 'oil', title: 'Lamp Oil', detail: 'Gain 4 Torch' }
];

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;
