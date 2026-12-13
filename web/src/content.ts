import type { LandscapeLight } from './grounding';
import type { Combatant } from './types';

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
    maxHP: 138,
    currentHP: 138,
    shield: 0,
    attack: 30,
    speed: 126,
    sanity: 96,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 2,
    atkBuffTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'duelist_basic',
        name: 'Lunge',
        kind: 'basic',
        subtitle: 'Quick Thrust',
        description: 'Hit an enemy.',
        cardArt: 'assets/cards/card_duelist_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xe2d6be,
        effects: [{ type: 'damage', multiplier: 1.0 }]
      },
      {
        id: 'duelist_skill',
        name: 'Riposte',
        kind: 'skill',
        subtitle: 'Counter Stance',
        description: 'Gain 12 Block.\nCounter the next enemy to attack any hero before your next turn with Lunge.',
        cardArt: 'assets/cards/card_duelist_skill.webp',
        targetScope: 'self',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'riposte',
        accentHex: 0xd9c7a3,
        effects: [
          { type: 'shield', amount: 12, target: 'self' },
          { type: 'riposte' }
        ]
      },
      {
        id: 'duelist_ult',
        name: 'Sever',
        kind: 'ultimate',
        subtitle: 'Finishing Cut',
        description: 'Hit an enemy with a devastating blow.',
        cardArt: 'assets/cards/card_duelist_ult.webp',
        targetScope: 'singleEnemy',
        cooldownTurns: 3,
        initialCooldown: 2,
        vfx: 'coupDeGrace',
        accentHex: 0xfff1d6,
        effects: [
          { type: 'damage', multiplier: 2.3 }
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
    maxHP: 128,
    currentHP: 128,
    shield: 0,
    attack: 33,
    speed: 118,
    sanity: 90,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    atkBuffTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'crimson_basic',
        name: 'Siphon',
        kind: 'basic',
        subtitle: 'Drinks Vitality',
        description: 'Hit an enemy.\nLeech 30% of damage dealt.',
        cardArt: 'assets/cards/card_crimson_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'bloodLance',
        accentHex: 0xff3b5c,
        effects: [{ type: 'damage', multiplier: 1.0, lifestealRatio: 0.3, lifestealMin: 6 }]
      },
      {
        id: 'crimson_skill',
        name: 'Tithe',
        kind: 'skill',
        subtitle: 'Blood Torrent',
        description: 'Pay 10% of max Health.\nHit all enemies.',
        cardArt: 'assets/cards/card_crimson_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'sanguineTithe',
        accentHex: 0xe0213f,
        effects: [
          { type: 'hpCost', ratio: 0.1 },
          { type: 'damage', multiplier: 1.25 }
        ]
      },
      {
        id: 'crimson_ult',
        name: 'Communion',
        kind: 'ultimate',
        subtitle: 'Party Leech',
        description: 'Hit all enemies.\nEvery hero Leeches 25% of damage dealt.',
        cardArt: 'assets/cards/card_crimson_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xff1e45,
        effects: [{ type: 'damage', multiplier: 1.4, lifestealRatio: 0.25, lifestealParty: true }]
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
    maxHP: 185,
    currentHP: 185,
    shield: 0,
    attack: 24,
    speed: 104,
    sanity: 100,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    atkBuffTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'bodyguard_basic',
        name: 'Rebuke',
        kind: 'basic',
        subtitle: 'Self Block',
        description: 'Hit an enemy.\nGain 12 Block.',
        cardArt: 'assets/cards/card_bodyguard_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'pommelRebuke',
        accentHex: 0xf2e6c8,
        effects: [
          { type: 'damage', multiplier: 0.9 },
          { type: 'shield', amount: 12, target: 'self' }
        ]
      },
      {
        id: 'bodyguard_skill',
        name: 'Interpose',
        kind: 'skill',
        subtitle: 'Steady Nerve',
        description: 'Gain 28 Block.\nRestore 10 Sanity to a hero.',
        cardArt: 'assets/cards/card_bodyguard_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0x6ed6d0,
        effects: [
          { type: 'shield', amount: 28, target: 'self' },
          { type: 'sanity', amount: 10, target: 'targets' }
        ]
      },
      {
        id: 'bodyguard_ult',
        name: 'Aegis',
        kind: 'ultimate',
        subtitle: 'Party Shield',
        description: 'Every hero gains 30 Block and 12 Sanity.\nGain 20 Torchlight.',
        cardArt: 'assets/cards/card_bodyguard_ult.webp',
        targetScope: 'allAllies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'prismaticMantle',
        accentHex: 0xa7e8ff,
        effects: [
          { type: 'shield', amount: 30 },
          { type: 'sanity', amount: 12, target: 'targets' },
          { type: 'torchlight', delta: 20 }
        ]
      }
    ]
  };

  return [duelist, crimson, bodyguard];
}

export function makeNode1Enemies(): Combatant[] {
  return [
    {
      id: 'enemy_stalker',
      name: 'Gloom Stalker',
      title: 'Shadow Hound',
      isHero: false,
      spritePath: 'assets/sprites/enemy_stalker.webp',
      portraitPath: 'assets/sprites/portrait_enemy_stalker.webp',
      slotIndex: 0,
      baseHeight: 245,
      maxHP: 130,
      currentHP: 130,
      shield: 0,
      attack: 22,
      speed: 112,
      sanity: 100,
      resolveState: 'none',
      skillCooldown: 1,
      ultimateCooldown: 2,
      atkBuffTurns: 0,
      nextIntent: { type: 'strike', damage: 22 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'stalker_basic',
          name: 'Rend',
          kind: 'basic',
          subtitle: 'Attack',
          description: 'Hit a hero.',
          cardArt: '',
          targetScope: 'singleEnemy',
          vfx: 'shadowClaw',
          accentHex: 0xd93b52,
          effects: [{ type: 'damage', multiplier: 1.0 }]
        },
        {
          id: 'stalker_skill',
          name: 'Pounce',
          kind: 'skill',
          subtitle: 'Dread',
          description: 'Hit a hero.\nDrain 14 Sanity.',
          cardArt: '',
          targetScope: 'singleEnemy',
          cooldownTurns: 2,
          initialCooldown: 1,
          vfx: 'dreadMist',
          accentHex: 0x9b5de5,
          effects: [{ type: 'damage', multiplier: 0.75, sanityDrain: 14 }]
        },
        {
          id: 'stalker_ult',
          name: 'Howl',
          kind: 'ultimate',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 16 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 4,
          initialCooldown: 2,
          vfx: 'dreadMist',
          accentHex: 0x7b2cbf,
          effects: [{ type: 'damage', multiplier: 0.65, sanityDrain: 16 }]
        }
      ]
    },
    {
      id: 'enemy_acolyte',
      name: 'Hollow Acolyte',
      title: 'Dread Cantor',
      isHero: false,
      spritePath: 'assets/sprites/enemy_acolyte.webp',
      portraitPath: 'assets/sprites/portrait_enemy_acolyte.webp',
      slotIndex: 1,
      baseHeight: 262,
      maxHP: 145,
      currentHP: 145,
      shield: 0,
      attack: 18,
      speed: 98,
      sanity: 100,
      resolveState: 'none',
      skillCooldown: 0,
      ultimateCooldown: 2,
      atkBuffTurns: 0,
      nextIntent: { type: 'dread', damage: 15, sanityDrain: 18 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'acolyte_basic',
          name: 'Dirge',
          kind: 'basic',
          subtitle: 'Attack',
          description: 'Hit a hero.',
          cardArt: '',
          targetScope: 'singleEnemy',
          vfx: 'shadowClaw',
          accentHex: 0xb5838d,
          effects: [{ type: 'damage', multiplier: 1.0 }]
        },
        {
          id: 'acolyte_skill',
          name: 'Chant',
          kind: 'skill',
          subtitle: 'Dread',
          description: 'Hit a hero.\nDrain 18 Sanity.',
          cardArt: '',
          targetScope: 'singleEnemy',
          cooldownTurns: 2,
          initialCooldown: 0,
          vfx: 'dreadMist',
          accentHex: 0x9b5de5,
          effects: [{ type: 'damage', multiplier: 0.85, sanityDrain: 18 }]
        },
        {
          id: 'acolyte_ult',
          name: 'Requiem',
          kind: 'ultimate',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 20 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 4,
          initialCooldown: 2,
          vfx: 'dreadMist',
          accentHex: 0x7b2cbf,
          effects: [{ type: 'damage', multiplier: 0.72, sanityDrain: 20 }]
        }
      ]
    },
    {
      id: 'enemy_wraith',
      name: 'Censer Wraith',
      title: 'Lantern Phantom',
      isHero: false,
      spritePath: 'assets/sprites/enemy_wraith.webp',
      portraitPath: 'assets/sprites/portrait_enemy_wraith.webp',
      slotIndex: 2,
      baseHeight: 262,
      maxHP: 120,
      currentHP: 120,
      shield: 0,
      attack: 16,
      speed: 102,
      sanity: 100,
      resolveState: 'none',
      skillCooldown: 0,
      ultimateCooldown: 2,
      atkBuffTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 10, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'wraith_basic',
          name: 'Swing',
          kind: 'basic',
          subtitle: 'Attack',
          description: 'Hit a hero.',
          cardArt: '',
          targetScope: 'singleEnemy',
          vfx: 'shadowClaw',
          accentHex: 0x9d4edd,
          effects: [{ type: 'damage', multiplier: 1.0 }]
        },
        {
          id: 'wraith_skill',
          name: 'Fumes',
          kind: 'skill',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 14 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 2,
          initialCooldown: 0,
          vfx: 'dreadMist',
          accentHex: 0x9b5de5,
          effects: [{ type: 'damage', multiplier: 0.65, sanityDrain: 14 }]
        },
        {
          id: 'wraith_ult',
          name: 'Toll',
          kind: 'ultimate',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 20 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 4,
          initialCooldown: 2,
          vfx: 'dreadMist',
          accentHex: 0x7b2cbf,
          effects: [{ type: 'damage', multiplier: 0.85, sanityDrain: 20 }]
        }
      ]
    }
  ];
}

export function makeBossEncounter(): Combatant[] {
  return [
    {
      id: 'enemy_seraph',
      name: 'The Weeping Seraph',
      title: 'Fallen Gilded Choir',
      isHero: false,
      spritePath: 'assets/sprites/enemy_seraph.webp',
      portraitPath: 'assets/sprites/portrait_enemy_seraph.webp',
      slotIndex: 0,
      baseHeight: 365,
      maxHP: 410,
      currentHP: 410,
      shield: 0,
      attack: 28,
      speed: 110,
      sanity: 100,
      resolveState: 'none',
      skillCooldown: 0,
      ultimateCooldown: 2,
      atkBuffTurns: 0,
      nextIntent: { type: 'dread', damage: 24, sanityDrain: 20 },
      isBoss: true,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'seraph_basic',
          name: 'Smite',
          kind: 'basic',
          subtitle: 'Dread',
          description: 'Hit a hero.\nDrain 14 Sanity.',
          cardArt: '',
          targetScope: 'singleEnemy',
          vfx: 'dreadMist',
          accentHex: 0xe6c373,
          effects: [{ type: 'damage', multiplier: 0.9, sanityDrain: 14 }]
        },
        {
          id: 'seraph_skill',
          name: 'Lament',
          kind: 'skill',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 16 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 2,
          initialCooldown: 0,
          vfx: 'dreadMist',
          accentHex: 0xc77dff,
          effects: [{ type: 'damage', multiplier: 0.6, sanityDrain: 16 }]
        },
        {
          id: 'seraph_ult',
          name: 'Judgment',
          kind: 'ultimate',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 24 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 3,
          initialCooldown: 2,
          vfx: 'seraphJudgement',
          accentHex: 0xffd166,
          effects: [{ type: 'damage', multiplier: 0.88, sanityDrain: 24 }]
        }
      ]
    },
    {
      id: 'enemy_wraith_boss',
      name: 'Choir Wraith',
      title: 'Attendant',
      isHero: false,
      spritePath: 'assets/sprites/enemy_wraith.webp',
      portraitPath: 'assets/sprites/portrait_enemy_wraith.webp',
      slotIndex: 1,
      baseHeight: 255,
      maxHP: 125,
      currentHP: 125,
      shield: 0,
      attack: 16,
      speed: 96,
      sanity: 100,
      resolveState: 'none',
      skillCooldown: 0,
      ultimateCooldown: 2,
      atkBuffTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 11, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'choir_basic',
          name: 'Swing',
          kind: 'basic',
          subtitle: 'Attack',
          description: 'Hit a hero.',
          cardArt: '',
          targetScope: 'singleEnemy',
          vfx: 'shadowClaw',
          accentHex: 0x9d4edd,
          effects: [{ type: 'damage', multiplier: 1.0 }]
        },
        {
          id: 'choir_skill',
          name: 'Fumes',
          kind: 'skill',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 14 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 2,
          initialCooldown: 0,
          vfx: 'dreadMist',
          accentHex: 0x9b5de5,
          effects: [{ type: 'damage', multiplier: 0.68, sanityDrain: 14 }]
        },
        {
          id: 'choir_ult',
          name: 'Toll',
          kind: 'ultimate',
          subtitle: 'All Heroes',
          description: 'Hit all heroes.\nDrain 20 Sanity.',
          cardArt: '',
          targetScope: 'allEnemies',
          cooldownTurns: 4,
          initialCooldown: 2,
          vfx: 'dreadMist',
          accentHex: 0x7b2cbf,
          effects: [{ type: 'damage', multiplier: 0.85, sanityDrain: 20 }]
        }
      ]
    }
  ];
}
