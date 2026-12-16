/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeBossEncounter, makeEnemy, makeEncounter, makeStartingParty } from './content';
import { ENEMIES, PACKS, type EnemyKey } from './enemies';
import { AFFLICTIONS } from './afflictions';
import { CROWN_DESCRIPTION, REWARDS } from './rewards';
import { abilityText, statuses, torchCopy } from './ui/combatantInfo';
import { KEYWORDS } from './keywords';
import { cssVar, PALETTE, type PaletteToken } from './palette';
import type { Ability, Combatant } from './types';

// Resolved by Vite at transform time, so keys keep the files' exact case.
const shippedAssets = new Set(
  Object.keys(import.meta.glob('../public/assets/**/*.{png,jpg,webp}')).map((k) => k.replace('../public/', ''))
);
const sources = import.meta.glob<string>(['./**/*.ts', './*.css', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
// Vitest stubs CSS modules (even ?raw) as empty, so read the stylesheet from disk.
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
sources['./styles.css'] = css;
const heroes = makeStartingParty();
const enemies = (Object.keys(ENEMIES) as EnemyKey[]).map(key => makeEnemy(key, 0));
const roster: Combatant[] = [...heroes, ...enemies];

describe('roster content', () => {
  it('fields every enemy with independent copies of the same minion around each elite', () => {
    const seen = new Set(makeBossEncounter().map(e => e.spritePath));
    for (const stop of Object.keys(PACKS) as (keyof typeof PACKS)[]) {
      PACKS[stop].forEach(([leader, follower], i) => {
        const pack = makeEncounter(stop, (i + 0.5) / PACKS[stop].length);
        expect(new Set(pack.map(e => e.id)).size).toBe(3);
        const [left, elite, right] = pack;
        expect(elite.name).toBe(ENEMIES[leader].name);
        expect(left.name).toBe(ENEMIES[follower].name);
        expect(left.spritePath).toBe(right.spritePath);
        expect(left.baseHeight).toBeLessThan(elite.baseHeight);
        expect(left.abilities).toEqual(right.abilities);
        expect(left.abilities[1].effects).not.toBe(right.abilities[1].effects);
        expect(left.status).not.toBe(right.status);
        for (const e of pack) seen.add(e.spritePath);
      });
    }
    expect(seen).toEqual(new Set(enemies.map(e => e.spritePath)));
    expect(new Set(enemies.flatMap(e => e.abilities.map(a => a.name))).size).toBe(2 * enemies.length);
  });

  it('gives only heroes an Ultimate and keeps combatant IDs unique', () => {
    expect(new Set(roster.map((c) => c.id)).size).toBe(roster.length);
    const abilityIds = roster.flatMap((c) => c.abilities.map((a) => `${c.id}:${a.id}`));
    expect(new Set(abilityIds).size).toBe(abilityIds.length);
    for (const c of roster) {
      expect(c.abilities.map((a) => a.kind), c.id).toEqual(c.isHero ? ['basic', 'skill', 'ultimate'] : ['basic', 'skill']);
      expect(c.currentHP, c.id).toBe(c.maxHP);
    }
  });

  it('follows the cooldown rules: free Basics, ready Skills, Ultimates locked on Turn 1', () => {
    for (const c of roster) {
      const [basic, skill, ult] = c.abilities;
      expect(basic.cooldownTurns ?? 0, basic.id).toBe(0);
      expect(skill.cooldownTurns, skill.id).toBeGreaterThanOrEqual(1);
      if (!c.isHero) continue;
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
    for (const c of roster) {
      for (const a of c.abilities) {
        for (const eff of a.effects) {
          switch (eff.type) {
            case 'damage': {
              const side = a.targetScope === 'allEnemies' ? (c.isHero ? ' to all enemies' : ' to every hero') : '';
              check(a, `Deal ${eff.amount} ${KEYWORDS[eff.damageType].label} damage${side}`);
              if (eff.leech) check(a, 'Leech');
              if (eff.partyLeech) check(a, 'Every hero Leeches');
              if (eff.sanityDrain) check(a, `Drain ${eff.sanityDrain} Sanity`);
              break;
            }
            case 'detonate':
              check(a, `Detonate all enemy ${KEYWORDS[eff.status].label}`);
              break;
            case 'hpCost':
              check(a, `Pay ${eff.amount} Health`);
              break;
            case 'riposte':
              check(a, 'Counter the next enemy attack as Bleed');
              break;
            case 'shield':
              check(a, `${eff.amount} Block`);
              break;
            case 'armor':
              check(a, `${eff.amount} Armor`);
              break;
            case 'thorns':
              check(a, `${eff.amount} Thorns`);
              break;
            case 'sanity':
              check(a, `${eff.amount} Sanity`);
              break;
            case 'torchlight':
              check(a, `${Math.abs(eff.delta)} Torch`);
              break;
            case 'heal':
              check(a, `${eff.amount}`);
              break;
          }
        }
      }
    }
  });

  it('starts every number low', () => {
    for (const c of roster) {
      expect(c.maxHP, c.id).toBeLessThanOrEqual(c.isBoss ? 40 : 20);
      expect(c.sanity, c.id).toBeLessThanOrEqual(10);
      for (const eff of c.abilities.flatMap((a) => a.effects)) {
        if ('amount' in eff) expect(eff.amount, c.id).toBeLessThanOrEqual(4);
      }
    }
  });

  it('describes abilities without the retired Opalescent keywords', () => {
    for (const a of roster.flatMap((c) => c.abilities)) {
      expect(a.description, a.id).not.toMatch(/\b(Strike|Foes?|All(y|ies)|Guard|Marked?|Crit|Execute|Ward|Lifesteal|Composure)\b/);
    }
  });

  it('targets a single combatant or a whole side, matching the effects', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) {
      const hitsFoes = a.effects.some((e) => e.type === 'damage');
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
    const referenced = Object.values(sources).flatMap((text) => text.match(/\bassets\/(?:animations|bg|cards|sprites)\/[\w-]+\.\w+/g) ?? []);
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
  it('keeps tooltip effects on separate lines without periods', () => {
    const descriptions = [
      ...roster.flatMap(unit => unit.abilities.map(ability => ability.description)),
      ...Object.values(KEYWORDS).map(keyword => keyword.description),
      ...AFFLICTIONS.map(affliction => affliction.desc),
      ...REWARDS.map(reward => reward.detail),
      CROWN_DESCRIPTION,
      ...[3, 4, 5].map(light => torchCopy(light).desc),
      torchCopy(8, true).desc,
      ...statuses({ ...heroes[0], riposte: true, shield: 2, sanity: 3 }).map(status => status.desc)
    ];
    for (const text of descriptions) {
      expect(text, text).not.toContain('.');
      for (const line of text.split('\n')) expect(line.trim(), text).not.toBe('');
    }
  });

  it('preserves the second effect when Tithe costs no Health', () => {
    const crimson = { ...heroes[1], currentHP: 1 };
    expect(abilityText(crimson, crimson.abilities[1])).toBe('No cost at 1 Health\nDeal 2 Bleed damage to all enemies');
  });

  it('uses no middle dots in source copy', () => {
    expect(Object.keys(sources)).toContain('./main.ts');
    for (const [file, text] of Object.entries(sources)) expect(text.includes('·'), file).toBe(false);
  });
});

describe('palette', () => {
  it('mirrors every palette.ts token in styles.css :root', () => {
    for (const [token, hex] of Object.entries(PALETTE)) {
      expect(css, token).toContain(`${cssVar(token as PaletteToken)}: ${hex};`);
    }
  });

  it('keeps raw colors out of rules: only palette tokens, black shadows and keyword vars', () => {
    const rules = css.slice(css.indexOf('/* Motion & Scale */'));
    expect(rules.match(/#[0-9a-fA-F]{6}\b/g) ?? []).toEqual([]);
    expect((rules.match(/rgba\([^)]*\)/g) ?? []).filter((c: string) => !c.startsWith('rgba(0, 0, 0,'))).toEqual([]);
  });
});
