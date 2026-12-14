import type { LandscapeLight } from './grounding';
import type { DamageType } from './keywordRules';
import { KEYWORDS } from './keywords';
import type { Ability, AbilityEffect, Combatant, CombatantStatus, EncounterId, EnemyTargeting } from './types';

// Keep the pool order stable for seeded replays.
export const LANDSCAPE_LIGHTS: Record<string, LandscapeLight> = {
  'assets/bg/bg_ash_toll.webp':      { key: 0xffae78, ambient: 0xae98aa, shade: 0x201325, dx:  0.035, depth: 0.24, softness: 2.6, opacity: 0.56 },
  'assets/bg/bg_last_orchard.webp':  { key: 0xffdfab, ambient: 0x90b5ac, shade: 0x151922, dx:  0.105, depth: 0.18, softness: 3.6, opacity: 0.49 },
  'assets/bg/bg_moonwake_pass.webp': { key: 0xbad9ff, ambient: 0x899bcf, shade: 0x0d1830, dx: -0.035, depth: 0.23, softness: 2.4, opacity: 0.55 },
  'assets/bg/bg_hollow_choir.webp':  { key: 0xffd9ab, ambient: 0xb7a4af, shade: 0x261728, dx:  0.085, depth: 0.21, softness: 3.1, opacity: 0.51 },
  'assets/bg/bg_widows_haven.webp':  { key: 0xc2e6df, ambient: 0x90abae, shade: 0x101d21, dx: -0.055, depth: 0.15, softness: 4.5, opacity: 0.42 },
  'assets/bg/bg_saffron_downs.webp': { key: 0xffca78, ambient: 0xb39aaa, shade: 0x291423, dx:  0.145, depth: 0.23, softness: 2.5, opacity: 0.54 },
  'assets/bg/bg_glass_kilns.webp':   { key: 0xffbb97, ambient: 0x879bca, shade: 0x11152a, dx: -0.105, depth: 0.19, softness: 3.2, opacity: 0.50 },
  'assets/bg/bg_drowned_kings.webp': { key: 0xc3f2e1, ambient: 0x98b9bd, shade: 0x203037, dx: -0.075, depth: 0.17, softness: 4.0, opacity: 0.41 }
};
export const BATTLE_BACKGROUNDS = Object.keys(LANDSCAPE_LIGHTS);

export const emptyStatus = (): CombatantStatus => ({
  armor: 0, forge: 0, thorns: 0, burn: 0, poison: 0, bleed: 0,
  freezeBuildup: 0, stunBuildup: 0, skipTurns: 0, ccImmunityTurns: 0
});

export function makeStartingParty(): Combatant[] {
  const duelist: Combatant = {
    id: 'hero_duelist',
    name: 'Duelist',
    title: 'Errant Blade',
    isHero: true,
    spritePath: 'assets/sprites/hero_duelist.webp',
    portraitPath: 'assets/sprites/portrait_hero_duelist.webp',
    ultimateArtPath: 'assets/bg/ult_duelist.webp',
    slotIndex: 0,
    baseHeight: 272,
    maxHP: 12,
    currentHP: 12,
    shield: 0,
    speed: 126,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 2,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'duelist_basic',
        name: 'Lunge',
        kind: 'basic',
        description: 'Deal 2 Physical damage.',
        cardArt: 'assets/cards/card_duelist_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xe2d6be,
        effects: [{ type: 'damage', amount: 2, damageType: 'physical' }]
      },
      {
        id: 'duelist_skill',
        name: 'Riposte',
        kind: 'skill',
        description: 'Gain 2 Block.\nCounter the next enemy attack as Bleed.',
        cardArt: 'assets/cards/card_duelist_skill.webp',
        targetScope: 'self',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'riposte',
        accentHex: 0xd9c7a3,
        effects: [
          { type: 'shield', amount: 2, target: 'self' },
          { type: 'riposte' }
        ]
      },
      {
        id: 'duelist_ult',
        name: 'Sever',
        kind: 'ultimate',
        description: 'Deal 2 Bleed damage to all enemies.\nDetonate all enemy Bleed.',
        cardArt: 'assets/cards/card_duelist_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 3,
        initialCooldown: 2,
        vfx: 'coupDeGrace',
        accentHex: 0xfff1d6,
        effects: [
          { type: 'damage', amount: 2, damageType: 'bleed' },
          { type: 'detonate', status: 'bleed' }
        ]
      }
    ]
  };

  const crimson: Combatant = {
    id: 'hero_crimson',
    name: 'Crimson',
    title: 'Sanguine Countess',
    isHero: true,
    spritePath: 'assets/sprites/hero_crimson.webp',
    portraitPath: 'assets/sprites/portrait_hero_crimson.webp',
    ultimateArtPath: 'assets/bg/ult_crimson.webp',
    slotIndex: 1,
    baseHeight: 280,
    maxHP: 11,
    currentHP: 11,
    shield: 0,
    speed: 118,
    status: emptyStatus(),
    sanity: 9,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'crimson_basic',
        name: 'Siphon',
        kind: 'basic',
        description: 'Deal 3 Physical damage.\nLeech.',
        cardArt: 'assets/cards/card_crimson_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'bloodLance',
        accentHex: 0xff3b5c,
        effects: [{ type: 'damage', amount: 3, damageType: 'physical', leech: true }]
      },
      {
        id: 'crimson_skill',
        name: 'Tithe',
        kind: 'skill',
        description: 'Pay 2 Health.\nDeal 2 Bleed damage to all enemies.',
        cardArt: 'assets/cards/card_crimson_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'sanguineTithe',
        accentHex: 0xe0213f,
        effects: [
          { type: 'hpCost', amount: 2 },
          { type: 'damage', amount: 2, damageType: 'bleed' }
        ]
      },
      {
        id: 'crimson_ult',
        name: 'Communion',
        kind: 'ultimate',
        description: 'Deal 3 Bleed damage to all enemies.\nEvery hero Leeches.',
        cardArt: 'assets/cards/card_crimson_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xff1e45,
        effects: [{ type: 'damage', amount: 3, damageType: 'bleed', partyLeech: true }]
      }
    ]
  };

  const bodyguard: Combatant = {
    id: 'hero_bodyguard',
    name: 'Bodyguard',
    title: 'Sworn Protector',
    isHero: true,
    spritePath: 'assets/sprites/hero_bodyguard.webp',
    portraitPath: 'assets/sprites/portrait_hero_bodyguard.webp',
    ultimateArtPath: 'assets/bg/ult_bodyguard.webp',
    slotIndex: 2,
    baseHeight: 278,
    maxHP: 16,
    currentHP: 16,
    shield: 0,
    speed: 104,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'bodyguard_basic',
        name: 'Rebuke',
        kind: 'basic',
        description: 'Deal 2 Stun damage.\nGain 1 Armor.',
        cardArt: 'assets/cards/card_bodyguard_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'pommelRebuke',
        accentHex: 0xf2e6c8,
        effects: [
          { type: 'damage', amount: 2, damageType: 'stun' },
          { type: 'armor', amount: 1, target: 'self' }
        ]
      },
      {
        id: 'bodyguard_skill',
        name: 'Interpose',
        kind: 'skill',
        description: 'Gain 3 Block and 2 Thorns.\nRestore 1 Sanity to a hero.',
        cardArt: 'assets/cards/card_bodyguard_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0x6ed6d0,
        effects: [
          { type: 'shield', amount: 3, target: 'self' },
          { type: 'thorns', amount: 2, target: 'self' },
          { type: 'sanity', amount: 1, target: 'targets' }
        ]
      },
      {
        id: 'bodyguard_ult',
        name: 'Aegis',
        kind: 'ultimate',
        description: 'Every hero gains 2 Armor and 1 Sanity.\nGain 2 Torchlight.',
        cardArt: 'assets/cards/card_bodyguard_ult.webp',
        targetScope: 'allAllies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'prismaticMantle',
        accentHex: 0xa7e8ff,
        effects: [
          { type: 'armor', amount: 2, target: 'targets' },
          { type: 'sanity', amount: 1, target: 'targets' },
          { type: 'torchlight', delta: 2 }
        ]
      }
    ]
  };

  return [duelist, crimson, bodyguard];
}

type EnemyMove = {
  name: string;
  damage: number;
  /** Defaults to Physical. Bleed and Burn also leave stacks on the hero. */
  damageType?: DamageType;
  drain?: number;
  vfx: Ability['vfx'];
  accentHex: number;
  cooldownTurns?: number;
  initialCooldown?: number;
  /** Effects after the damage, with their own description lines. */
  extra?: { effect: AbilityEffect; text: string }[];
};

const HABIT: Record<EnemyTargeting, string> = {
  guarded: '',
  weakest: 'Hunts the most wounded hero.',
  frayed: 'Preys on the most shaken hero.'
};

/** Area moves hit every hero. Single-target moves follow the enemy's targeting habit. */
function enemyKit(prefix: string, targeting: EnemyTargeting, basic: EnemyMove, skill: EnemyMove & { area?: boolean }, ult: EnemyMove): Ability[] {
  const describe = (m: EnemyMove, area: boolean) => {
    const type = KEYWORDS[m.damageType ?? 'physical'].label;
    const lines = [`Deal ${m.damage} ${type} damage${area ? ' to every hero' : ''}.`];
    if (m.drain) lines.push(`Drain ${m.drain} Sanity.`);
    for (const x of m.extra ?? []) lines.push(x.text);
    if (!area && HABIT[targeting]) lines.push(HABIT[targeting]);
    return lines.join('\n');
  };
  const build = (kind: Ability['kind'], m: EnemyMove, area: boolean): Ability => ({
    id: `${prefix}_${kind === 'ultimate' ? 'ult' : kind}`,
    name: m.name,
    kind,
    description: describe(m, area),
    cardArt: '',
    targetScope: area ? 'allEnemies' : 'singleEnemy',
    ...(kind === 'basic' ? {} : { cooldownTurns: m.cooldownTurns, initialCooldown: m.initialCooldown }),
    vfx: m.vfx,
    accentHex: m.accentHex,
    effects: [
      { type: 'damage', amount: m.damage, damageType: m.damageType ?? 'physical', ...(m.drain ? { sanityDrain: m.drain } : {}) },
      ...(m.extra ?? []).map((x) => x.effect)
    ]
  });
  return [build('basic', basic, false), build('skill', skill, skill.area ?? false), build('ultimate', ult, true)];
}

const enemyBase = {
  isHero: false,
  shield: 0,
  resolveState: 'none',
  isBoss: false,
  bossPhaseTwo: false,
  sanity: 10
} as const;

function stalker(id: string, slotIndex: number): Combatant {
  return {
    ...enemyBase,
    id,
    name: 'Gloom Stalker',
    title: 'Shadow Hound',
    spritePath: 'assets/sprites/enemy_stalker.webp',
    portraitPath: 'assets/sprites/portrait_enemy_stalker.webp',
    slotIndex,
    baseHeight: 245,
    maxHP: 12,
    currentHP: 12,
    speed: 112,
    status: emptyStatus(),
    skillCooldown: 1,
    ultimateCooldown: 2,
    nextIntent: { type: 'strike', damage: 2 },
    targeting: 'weakest',
    abilities: enemyKit(
      id.replace('enemy_', ''),
      'weakest',
      { name: 'Rend', damage: 2, vfx: 'shadowClaw', accentHex: 0xd93b52 },
      { name: 'Pounce', damage: 2, damageType: 'bleed', vfx: 'shadowClaw', accentHex: 0xd93b52, cooldownTurns: 2, initialCooldown: 1 },
      { name: 'Howl', damage: 1, drain: 2, vfx: 'dreadMist', accentHex: 0x7b2cbf, cooldownTurns: 4, initialCooldown: 2 }
    )
  };
}

function acolyte(id: string, slotIndex: number): Combatant {
  return {
    ...enemyBase,
    id,
    name: 'Hollow Acolyte',
    title: 'Dread Cantor',
    spritePath: 'assets/sprites/enemy_acolyte.webp',
    portraitPath: 'assets/sprites/portrait_enemy_acolyte.webp',
    slotIndex,
    baseHeight: 262,
    maxHP: 14,
    currentHP: 14,
    speed: 98,
    status: emptyStatus(),
    skillCooldown: 0,
    ultimateCooldown: 2,
    nextIntent: { type: 'dread', damage: 2, sanityDrain: 1 },
    targeting: 'frayed',
    abilities: enemyKit(
      id.replace('enemy_', ''),
      'frayed',
      { name: 'Dirge', damage: 2, drain: 1, vfx: 'dreadMist', accentHex: 0xb5838d },
      {
        name: 'Chant', damage: 1, drain: 1, area: true, vfx: 'dreadMist', accentHex: 0x9b5de5, cooldownTurns: 2, initialCooldown: 0,
        extra: [{ effect: { type: 'shield', amount: 2, target: 'side' }, text: 'Every enemy gains 2 Block.' }]
      },
      { name: 'Requiem', damage: 1, drain: 2, vfx: 'dreadMist', accentHex: 0x7b2cbf, cooldownTurns: 4, initialCooldown: 2 }
    )
  };
}

function wraith(id: string, slotIndex: number, name = 'Censer Wraith', title = 'Lantern Phantom', baseHeight = 262): Combatant {
  return {
    ...enemyBase,
    id,
    name,
    title,
    spritePath: 'assets/sprites/enemy_wraith.webp',
    portraitPath: 'assets/sprites/portrait_enemy_wraith.webp',
    slotIndex,
    baseHeight,
    maxHP: 13,
    currentHP: 13,
    speed: 102,
    status: emptyStatus(),
    skillCooldown: 0,
    ultimateCooldown: 2,
    nextIntent: { type: 'aoeDread', damage: 1, sanityDrain: 1 },
    targeting: 'guarded',
    abilities: enemyKit(
      id.replace('enemy_', ''),
      'guarded',
      { name: 'Swing', damage: 2, vfx: 'shadowClaw', accentHex: 0x9d4edd },
      { name: 'Fumes', damage: 1, damageType: 'burn', area: true, vfx: 'dreadMist', accentHex: 0xfb923c, cooldownTurns: 2, initialCooldown: 0 },
      {
        name: 'Toll', damage: 1, drain: 2, vfx: 'dreadMist', accentHex: 0x7b2cbf, cooldownTurns: 4, initialCooldown: 2,
        extra: [{ effect: { type: 'torchlight', delta: -1 }, text: 'Dim 1 Torchlight.' }]
      }
    )
  };
}

/** The first battle: one of each. */
export function makeNode1Enemies(): Combatant[] {
  return makeEncounter('vigil');
}

export function makeEncounter(id: EncounterId): Combatant[] {
  switch (id) {
    case 'vigil':
      return [stalker('enemy_stalker', 0), acolyte('enemy_acolyte', 1), wraith('enemy_wraith', 2)];
    case 'hunt':
      return [stalker('enemy_stalker', 0), acolyte('enemy_acolyte', 1), stalker('enemy_stalker_b', 2)];
    case 'procession':
      return [wraith('enemy_wraith', 0), acolyte('enemy_acolyte', 1), wraith('enemy_wraith_b', 2)];
  }
}

export function makeBossEncounter(): Combatant[] {
  return [
    {
      ...enemyBase,
      id: 'enemy_seraph',
      name: 'The Weeping Seraph',
      title: 'Fallen Gilded Choir',
      spritePath: 'assets/sprites/enemy_seraph.webp',
      portraitPath: 'assets/sprites/portrait_enemy_seraph.webp',
      slotIndex: 0,
      baseHeight: 365,
      maxHP: 40,
      currentHP: 40,
      speed: 110,
      status: emptyStatus(),
      skillCooldown: 0,
      ultimateCooldown: 2,
      nextIntent: { type: 'dread', damage: 3, sanityDrain: 1 },
      isBoss: true,
      targeting: 'guarded',
      abilities: enemyKit(
        'seraph',
        'guarded',
        { name: 'Smite', damage: 3, drain: 1, vfx: 'dreadMist', accentHex: 0xe6c373 },
        { name: 'Lament', damage: 1, drain: 2, vfx: 'dreadMist', accentHex: 0xc77dff, cooldownTurns: 2, initialCooldown: 0, area: true },
        { name: 'Judgment', damage: 2, drain: 2, vfx: 'seraphJudgement', accentHex: 0xffd166, cooldownTurns: 3, initialCooldown: 2 }
      )
    },
    wraith('enemy_wraith_boss', 1, 'Choir Wraith', 'Attendant', 255)
  ];
}
