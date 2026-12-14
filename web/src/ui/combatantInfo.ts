// What the HUD says about a combatant: active statuses, revealed intent, cooldowns.
import { type CombatEngine, getEffectiveSanityTier, TORCH_FAILING, TORCH_GUTTERING } from '../engine';
import { iconSvg, type IconName } from '../icons';
import { KEYWORDS } from '../keywords';
import type { Ability, AbilityKind, Combatant } from '../types';
import { ICON_SM } from './dom';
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
export function statuses(_engine: CombatEngine, u: Combatant): Status[] {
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
    if (tier === 'afflicted') out.push({ icon: 'skull', color: PALETTE.foeBright, name: 'Frenzied', desc: 'Deals 1 more damage. Unnerves allies each turn.' });
    else if (tier === 'virtuous') out.push({ icon: 'crown', color: PALETTE.goldLight, name: 'Stalwart', desc: 'Resolve holds. Deals 1 more damage.' });
    else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: 'Nerves strained. One more blow may break them.' });
  }
  if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: PALETTE.boss, name: 'Unbound', desc: 'Sanctum wrath awakened.' });
  return out;
}

/** Enemy intent stays hidden unless `intentRevealed === true`. */
export function intentLine(engine: CombatEngine, u: Combatant): string {
  if (u.isHero) return '';
  if (!u.intentRevealed) return '<div class="st-row"><em>Intent hidden.</em></div>';
  const i = u.nextIntent;
  const dmg = i.damage + (engine.torchlight < TORCH_FAILING ? 1 : 0);
  const what =
    i.type === 'strike'
      ? `Strikes one hero (${dmg})`
      : i.type === 'dread'
        ? `Strikes one hero (${dmg}) and erodes Sanity`
        : i.type === 'aoeDread'
          ? `Strikes every hero (${dmg}) and erodes Sanity`
          : `Passes judgment on every hero (${dmg})`;
  return `<div class="st-row">${iconSvg('eye', { size: ICON_SM, color: PALETTE.goldBase })}<div><b>${what}.</b></div></div>`;
}

export const torchCopy = (t: number) =>
  t < TORCH_FAILING
    ? { name: 'Failing', desc: 'The dark deepens. Enemy blows land harder.' }
    : t < TORCH_GUTTERING
      ? { name: 'Guttering', desc: 'The flame gutters. Dread weighs heavier on the mind.' }
      : { name: 'Steady', desc: 'The lantern burns steady.' };

/** Unified cooldowns (no SP): Basics are always ready. */
export const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
  kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
export const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;
