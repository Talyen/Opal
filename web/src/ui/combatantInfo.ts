// What the HUD says about a combatant: active statuses and cooldowns.
import { afflictionById } from '../afflictions';
import { getEffectiveSanityTier, hpCostOf, outgoingDamage, TORCH_FAILING, TORCH_GUTTERING } from '../engine';
import type { IconName } from '../icons';
import { KEYWORDS } from '../keywords';
import type { Ability, AbilityKind, Combatant } from '../types';
import { PALETTE } from '../palette';

/** `count` is a stack size or remaining turns, revealed on inspection. */
export type Status = { icon: IconName; color: string; name: string; desc: string; count?: number };

const STACKS: Array<{ key: 'armor' | 'forge' | 'thorns' | 'bleed' | 'burn' | 'poison'; icon: IconName }> = [
  { key: 'armor', icon: 'shieldChevron' },
  { key: 'forge', icon: 'hammer' },
  { key: 'thorns', icon: 'cactus' },
  { key: 'bleed', icon: 'drop' },
  { key: 'burn', icon: 'flame' },
  { key: 'poison', icon: 'flask' }
];

/** Active statuses only. */
export function statuses(u: Combatant): Status[] {
  const out: Status[] = [];
  if (u.riposte) out.push({ icon: 'swords', color: PALETTE.goldLight, name: 'Riposte', desc: 'Counters the next enemy attack as Bleed. The attack deals no damage.' });
  if (u.shield > 0) out.push({ icon: 'shield', color: KEYWORDS.block.color, name: 'Block', desc: 'Absorbs damage. Halves each turn.', count: u.shield });
  for (const { key, icon } of STACKS) {
    const n = u.status[key];
    if (n > 0) out.push({ icon, color: KEYWORDS[key].color, name: KEYWORDS[key].label, desc: key === 'bleed' ? `Lose ${n} Health next turn, then clear.` : KEYWORDS[key].description, count: n });
  }
  if (u.status.skipTurns > 0) {
    out.push({ icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stunned', desc: 'Skips the next turn.' });
  } else {
    if (u.status.stunBuildup > 0) out.push({ icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stun', desc: KEYWORDS.stun.description, count: u.status.stunBuildup });
    if (u.status.freezeBuildup > 0) out.push({ icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Freeze', desc: KEYWORDS.freeze.description, count: u.status.freezeBuildup });
  }
  if (u.isHero) {
    const tier = getEffectiveSanityTier(u);
    if (tier === 'afflicted' && u.affliction) {
      const a = afflictionById(u.affliction);
      out.push({ icon: 'skull', color: PALETTE.foeBright, name: a.name, desc: a.desc });
    }
    else if (tier === 'virtuous') out.push({ icon: 'crown', color: PALETTE.goldLight, name: 'Stalwart', desc: 'Resolve holds. Deals 1 more damage.' });
    else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: `${u.sanity} Sanity left. At 0, test Resolve.` });
  }
  if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: PALETTE.boss, name: 'Unbound', desc: 'Passes Judgment a turn sooner.' });
  return out;
}

/** The flame's state and penalties. `longWick`: the Long Wick halves how often it dims. */
export const torchCopy = (t: number, longWick = false) =>
  t < TORCH_FAILING
    ? { name: 'Failing', desc: 'Enemy hits deal 1 more damage.\nSanity drain increases by 1.' }
    : t < TORCH_GUTTERING
      ? { name: 'Guttering', desc: 'Sanity drain increases by 1.\nBelow 4, enemy hits deal 1 more damage.' }
      : { name: 'Steady', desc: `Lose 1 light ${longWick ? 'every other' : 'each'} round.\nBelow 5, Sanity drain increases by 1.` };

/** Unified cooldowns (no SP): Basics are always ready. */
export const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
  kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
export const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;

/** Print the hero's current amounts before target defenses, using the same rules as the cast. */
export function abilityText(unit: Combatant, ability: Ability): string {
  let text = ability.description;
  if (!unit.isHero) return text;
  for (const effect of ability.effects) {
    if (effect.type === 'damage') {
      const damage = outgoingDamage(unit, effect.amount, effect.damageType);
      text = text.replace(`Deal ${effect.amount} `, `Deal ${damage} `);
    } else if (effect.type === 'hpCost') {
      const cost = hpCostOf(unit, effect.amount);
      text = text.replace(`Pay ${effect.amount} Health.`, cost ? `Pay ${cost} Health.` : 'No Health cost at 1 Health.');
    }
  }
  return text;
}
