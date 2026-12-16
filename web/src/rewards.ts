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

// Keep the order stable for seeded replays.
export const REWARDS: readonly RewardDef[] = [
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
  relicReward('ember', 'Ember Phial', 'ember_phial', 'When an enemy falls, gain 1 Torchlight.'),
  relicReward('veil', 'Mourning Veil', 'mourning_veil', 'When an enemy falls, every living hero restores 1 Sanity.'),
  relicReward('thornwreath', 'Thornwreath', 'thornwreath', 'Every hero starts each battle with 2 Thorns.'),
  relicReward('hook', 'Bloodletter’s Hook', 'bloodletters_hook', 'Every Basic that deals Physical damage deals Bleed damage instead.'),
  relicReward('knucklebone', 'Saint’s Knucklebone', 'saints_knucklebone', 'Once each battle, the first hero who would fall keeps 1 Health.'),
  relicReward('wick', 'Long Wick', 'long_wick', 'Torchlight dims only every other round.'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Every hero restores 4 Sanity.\nAfflicted heroes recover.' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Every hero restores 5 Health.\nThe fallen rise with 5 Health.' },
  { id: 'oil', title: 'Lamp Oil', detail: 'Gain 4 Torchlight.' }
];

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;
