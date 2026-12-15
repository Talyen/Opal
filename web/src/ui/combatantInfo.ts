// What the HUD says about a combatant: active statuses, revealed intent, cooldowns.
import { afflictionById } from '../afflictions';
import { type CombatEngine, getEffectiveSanityTier, TORCH_FAILING, TORCH_GUTTERING } from '../engine';
import { iconSvg, type IconName } from '../icons';
import { KEYWORDS } from '../keywords';
import type { Ability, AbilityKind, Combatant } from '../types';
import { formatLines, ICON_SM } from './dom';
import { PALETTE } from '../palette';

/** `count` is a stack size or remaining turns, shown as a small number beside the icon. */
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
  if (u.shield > 0) out.push({ icon: 'shield', color: KEYWORDS.block.color, name: 'Block', desc: KEYWORDS.block.description, count: u.shield });
  for (const { key, icon } of STACKS) {
    const n = u.status[key];
    if (n > 0) out.push({ icon, color: KEYWORDS[key].color, name: KEYWORDS[key].label, desc: KEYWORDS[key].description, count: n });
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
    else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: 'Nerves strained. One more blow may break them.' });
  }
  if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: PALETTE.boss, name: 'Unbound', desc: 'Passes Judgment a turn sooner.' });
  return out;
}

/** The ability a revealed enemy will use next. */
export function intendedAbility(u: Combatant): Ability | null {
  if (u.isHero || !u.intentRevealed) return null;
  const kind: AbilityKind = u.nextIntent.type === 'seraphJudgment' ? 'ultimate' : (u.nextIntent.kind ?? 'basic');
  return u.abilities.find((a) => a.kind === kind) ?? null;
}

/** A revealed intent shows on stage as an eye with the damage it will deal. */
export function revealedIntent(u: Combatant, torchlight: number): Status | null {
  const a = intendedAbility(u);
  if (!a) return null;
  const dmg = a.effects.find((e) => e.type === 'damage');
  return {
    icon: 'eye',
    color: PALETTE.goldLight,
    name: `Next: ${a.name}`,
    desc: a.description,
    count: dmg?.type === 'damage' ? dmg.amount + Number(torchlight < TORCH_FAILING) : undefined
  };
}

/** Enemy intent stays hidden unless `intentRevealed === true`; hidden intent yields ''. */
export function intentLine(engine: CombatEngine, u: Combatant): string {
  if (u.isHero) return '';
  const a = intendedAbility(u);
  if (!a) return '';
  const torch = engine.torchlight < TORCH_FAILING ? 'The failing light adds 1 damage.' : '';
  return `<div class="st-row">${iconSvg('eye', { size: ICON_SM, color: PALETTE.goldBase })}<div><b>${a.name}</b>${formatLines(torch)}</div></div>`;
}

export const torchCopy = (t: number) =>
  t < TORCH_FAILING
    ? { name: 'Failing', desc: 'Enemy hits deal 1 extra damage. Attacks that drain Sanity take 1 more.' }
    : t < TORCH_GUTTERING
      ? { name: 'Guttering', desc: 'Attacks that drain Sanity take 1 more. Below 4, hits also deal 1 extra damage.' }
      : { name: 'Steady', desc: 'Lose 1 light each round. Below 5, attacks that drain Sanity take 1 more.' };

/** Unified cooldowns (no SP): Basics are always ready. */
export const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
  kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
export const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;
