// Afflictions: what a hero becomes when a Resolve check fails at 0 Sanity.
// Each one is a single readable flaw whose rule matches its name.
import type { AfflictionId } from './types';

export interface AfflictionDef {
  id: AfflictionId;
  /** One word, shown on the Resolve banner and the status icon. */
  name: string;
  /** Banner line: how the break looks. */
  subtitle: string;
  /** Status description: what it does, in keyword wording. */
  desc: string;
}

// Keep the order stable for seeded replays.
export const AFFLICTIONS: readonly AfflictionDef[] = [
  {
    id: 'terrified',
    name: 'Terrified',
    subtitle: 'Nerve gone, they shrink from every shadow.',
    desc: 'Cowers 1 turn in 3'
  },
  {
    id: 'wrathful',
    name: 'Wrathful',
    subtitle: 'Rage spills out at friend and foe alike.',
    desc: 'Deals 1 more damage\nOther heroes lose 1 Sanity each turn'
  },
  {
    id: 'despairing',
    name: 'Despairing',
    subtitle: 'Why fight? The dark has already won.',
    desc: 'Ultimate stops charging'
  },
  {
    id: 'paranoid',
    name: 'Paranoid',
    subtitle: 'Every hand reaching out hides a knife.',
    desc: 'Refuses Health, Block, Armor, Thorns and Sanity from other heroes'
  },
  {
    id: 'reckless',
    name: 'Reckless',
    subtitle: 'Guard dropped, blade swinging wild.',
    desc: 'Single-target attacks hit a random enemy\nEnemy hits deal 1 more damage'
  }
];

export const afflictionById = (id: AfflictionId) => AFFLICTIONS.find((a) => a.id === id)!;

/** Chance a Terrified hero cowers instead of acting. */
export const COWER_CHANCE = 1 / 3;
