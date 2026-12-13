import { describe, expect, it } from 'vitest';
import { makeBossEncounter, makeNode1Enemies, makeStartingParty } from './content';
import type { Ability, Combatant } from './types';

// Resolved by Vite at transform time, so keys keep the files' exact case.
const shippedAssets = new Set(
  Object.keys(import.meta.glob('../public/assets/**/*.{png,jpg,webp}')).map((k) => k.replace('../public/', ''))
);
const sources = import.meta.glob<string>(['./**/*.ts', './*.css', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const heroes = makeStartingParty();
const enemies = [...makeNode1Enemies(), ...makeBossEncounter()];
const roster: Combatant[] = [...heroes, ...enemies];
const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;

describe('roster content', () => {
  it('gives every combatant a unique id and a Basic / Skill / Ultimate kit', () => {
    expect(new Set(roster.map((c) => c.id)).size).toBe(roster.length);
    const abilityIds = roster.flatMap((c) => c.abilities.map((a) => `${c.id}:${a.id}`));
    expect(new Set(abilityIds).size).toBe(abilityIds.length);
    for (const c of roster) {
      expect(c.abilities.map((a) => a.kind), c.id).toEqual(['basic', 'skill', 'ultimate']);
      expect(c.currentHP, c.id).toBe(c.maxHP);
    }
  });

  it('follows the cooldown rules: free Basics, ready Skills, Ultimates locked on Turn 1', () => {
    for (const c of roster) {
      const [basic, skill, ult] = c.abilities;
      expect(basic.cooldownTurns ?? 0, basic.id).toBe(0);
      expect(skill.cooldownTurns, skill.id).toBeGreaterThanOrEqual(1);
      expect(ult.cooldownTurns, ult.id).toBeGreaterThanOrEqual(3);
      expect(ult.initialCooldown, ult.id).toBeGreaterThanOrEqual(1);
      if (c.isHero) expect(skill.initialCooldown ?? 0, skill.id).toBe(0);
    }
  });

  it('keeps hero ability names to one word', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) expect(a.name, a.id).toMatch(/^\S+$/);
  });

  it('describes every effect an ability resolves', () => {
    const check = (a: Ability, needle: string) => expect(a.description, a.id).toContain(needle);
    for (const a of roster.flatMap((c) => c.abilities)) {
      for (const eff of a.effects) {
        switch (eff.type) {
          case 'damage':
            check(a, a.targetScope === 'allEnemies' ? 'Strike all Foes' : 'Strike a Foe');
            if (eff.extraCrit) check(a, `+${pct(eff.extraCrit)} Crit`);
            if (eff.lifestealRatio) check(a, `${eff.lifestealParty ? 'Party ' : ''}Lifesteal ${pct(eff.lifestealRatio)}`);
            if (eff.executeMultiplier) check(a, `+${pct(eff.executeMultiplier - 1)} damage`);
            if (eff.executeBelow === 0.5) check(a, 'below half health');
            if (eff.sanityDrain) check(a, `Drain ${eff.sanityDrain} Composure`);
            break;
          case 'applyMark':
            check(a, `Marked for ${eff.turns} turns`);
            break;
          case 'hpCost':
            check(a, `${pct(eff.ratio)} of max health`);
            break;
          case 'shield':
            check(a, `${eff.amount} Ward`);
            break;
          case 'sanity':
            check(a, `${eff.amount} Composure`);
            break;
          case 'guard':
            check(a, a.targetScope === 'allAllies' ? 'Guard all Allies' : 'Guard an Ally');
            break;
          case 'torchlight':
            check(a, `${eff.delta} Torchlight`);
            break;
          case 'heal':
            check(a, `${eff.amount}`);
            break;
          case 'atkBuff':
          case 'reduceCooldown':
            check(a, `${eff.turns}`);
            break;
        }
      }
    }
  });

  it('targets a single combatant or a whole side, matching the effects', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) {
      const hitsFoes = a.effects.some((e) => e.type === 'damage' || e.type === 'applyMark');
      expect(a.targetScope.endsWith('Enemy') || a.targetScope === 'allEnemies', a.id).toBe(hitsFoes);
    }
  });
});

describe('assets', () => {
  const assetPaths = roster.flatMap((c) => [
    c.spritePath,
    c.portraitPath,
    ...(c.ultimateArtPath ? [c.ultimateArtPath] : []),
    ...c.abilities.map((a) => a.cardArt).filter(Boolean)
  ]);

  it('uses relative assets/ paths that ship in public/ with exact filename case', () => {
    expect(shippedAssets.size).toBeGreaterThan(0);
    for (const p of new Set(assetPaths)) {
      expect(p, p).toMatch(/^assets\//);
      expect(shippedAssets.has(p), `missing public/${p}`).toBe(true);
    }
  });

  it('ships every assets/ path that UI and stage code reference', () => {
    const referenced = Object.values(sources).flatMap((text) => text.match(/\bassets\/(?:bg|cards|sprites)\/[\w-]+\.\w+/g) ?? []);
    expect(referenced.length).toBeGreaterThan(0);
    for (const p of new Set(referenced)) expect(shippedAssets.has(p), `missing public/${p}`).toBe(true);
  });

  it('ships runtime art as WebP only', () => {
    for (const p of shippedAssets) expect(p, p).toMatch(/\.webp$/);
  });

  it('gives every hero card art', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) expect(a.cardArt, a.id).not.toBe('');
  });
});

describe('copy rules', () => {
  it('uses no middle dots in source copy', () => {
    expect(Object.keys(sources)).toContain('./main.ts');
    for (const [file, text] of Object.entries(sources)) expect(text.includes('·'), file).toBe(false);
  });
});
