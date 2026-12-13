// What the HUD says about a combatant: active statuses, revealed intent, cooldowns.
import { type CombatEngine, getEffectiveSanityTier } from '../engine';
import { iconSvg, type IconName } from '../icons';
import type { Ability, AbilityKind, Combatant } from '../types';
import { ICON_SM } from './dom';

export type Status = { icon: IconName; color: string; name: string; desc: string; turns?: number };

/** Active statuses only. */
export function statuses(engine: CombatEngine, u: Combatant): Status[] {
  const out: Status[] = [];
  if (u.markedTurns > 0) out.push({ icon: 'crosshair', color: '#e87882', name: 'Marked', desc: 'Takes 20% more damage.', turns: u.markedTurns });
  if (u.shield > 0) out.push({ icon: 'shield', color: '#e6c373', name: `Ward ${u.shield}`, desc: 'Absorbs damage before vitality.' });
  const protector = u.guardedBy ? engine.unitById(u.guardedBy) : undefined;
  if (protector && protector.currentHP > 0) out.push({ icon: 'shield', color: '#6ec4be', name: 'Guarded', desc: `${protector.name} intercepts single-target attacks.` });
  if (u.atkBuffTurns > 0) out.push({ icon: 'arrowUp', color: '#e6c373', name: 'Heightened', desc: '25% more damage dealt.', turns: u.atkBuffTurns });
  if (u.isHero) {
    const tier = getEffectiveSanityTier(u);
    if (tier === 'afflicted') out.push({ icon: 'skull', color: '#e87882', name: 'Frenzied', desc: 'Strikes harder; unnerves allies each turn.' });
    else if (tier === 'virtuous') out.push({ icon: 'crown', color: '#e6c373', name: 'Stalwart', desc: 'Resolve holds. Strikes harder.' });
    else if (tier === 'frayed') out.push({ icon: 'brain', color: '#b490e8', name: 'Frayed', desc: 'Nerves strained. Strikes a little harder.' });
  }
  if (u.isBoss && u.bossPhaseTwo) out.push({ icon: 'zap', color: '#d082d8', name: 'Unbound', desc: 'Sanctum wrath awakened.' });
  return out;
}

/** Enemy intent stays hidden unless `intentRevealed === true`. */
export function intentLine(engine: CombatEngine, u: Combatant): string {
  if (u.isHero) return '';
  if (!u.intentRevealed) return '<div class="st-row"><em>Intent hidden.</em></div>';
  const i = u.nextIntent;
  const dmg = Math.round(i.damage * (engine.torchlight < 40 ? 1.2 : 1));
  const what =
    i.type === 'strike'
      ? `Strikes one hero (~${dmg})`
      : i.type === 'dread'
        ? `Strikes one hero (~${dmg}) and erodes composure`
        : i.type === 'aoeDread'
          ? `Strikes every hero (~${dmg}) and erodes composure`
          : `Passes judgment on every hero (~${dmg})`;
  return `<div class="st-row">${iconSvg('eye', { size: ICON_SM, color: '#c9a35e' })}<div><b>${what}.</b></div></div>`;
}

export const torchCopy = (t: number) =>
  t < 40
    ? { name: 'Failing', desc: 'The dark deepens. Blows land harder, on both sides.' }
    : t < 50
      ? { name: 'Guttering', desc: 'The flame gutters. Dread weighs heavier on the mind.' }
      : { name: 'Steady', desc: 'The lantern burns steady.' };

/** Unified cooldowns (no SP): Basics are always ready. */
export const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
  kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
export const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;
