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
  relicReward('plate', 'Graven Plate', 'graven_plate', 'Armor is no longer lost when hit.'),
  relicReward('bulwark', 'Bulwark Charm', 'bulwark_charm', 'Block no longer decays.'),
  relicReward('bell', 'Martyr’s Bell', 'martyrs_bell', 'Taking damage reduces your Ultimate’s cooldown by 1 turn.'),
  relicReward('vigil', 'Iron Vigil', 'iron_vigil', 'Block also absorbs Sanity loss.'),
  relicReward('thornwreath', 'Thornwreath', 'thornwreath', 'Block that decays becomes Thorns.'),
  relicReward('jar', 'Leech Jar', 'leech_jar', 'Bleed has a 20% chance to Leech.'),
  relicReward('nightshade', 'Nightshade', 'nightshade', 'Thorns deal Poison damage.'),
  relicReward('lantern', 'Dark Lantern', 'dark_lantern', 'Low Torch penalties fall on enemies instead.'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Every hero restores 4 Sanity.\nAfflicted heroes recover.' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Every hero restores 5 Health.\nThe fallen rise with 5 Health.' },
  { id: 'oil', title: 'Lamp Oil', detail: 'Gain 4 Torch.' }
];

/** Relics that cancel each other: with Block that never decays, nothing becomes Thorns. */
export const EXCLUSIVE_RELICS: ReadonlyArray<readonly [string, string]> = [['bulwark_charm', 'thornwreath']];

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;
