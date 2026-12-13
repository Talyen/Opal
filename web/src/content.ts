import type { Combatant } from './types';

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
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'duelist_basic',
        name: 'Lunge',
        kind: 'basic',
        subtitle: 'Keen Critical',
        description: 'Strike a Foe.\n+15% Crit chance.',
        cardArt: 'assets/cards/card_duelist_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xe2d6be,
        effects: [{ type: 'damage', multiplier: 1.0, extraCrit: 0.15 }]
      },
      {
        id: 'duelist_skill',
        name: 'Expose',
        kind: 'skill',
        subtitle: 'Mark, then Strike',
        description: 'Apply Marked for 2 turns.\nStrike a Foe with +15% Crit chance.',
        cardArt: 'assets/cards/card_duelist_skill.webp',
        targetScope: 'singleEnemy',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'openingThrust',
        accentHex: 0xd9c7a3,
        effects: [
          { type: 'applyMark', turns: 2 },
          { type: 'damage', multiplier: 1.3, extraCrit: 0.15 }
        ]
      },
      {
        id: 'duelist_ult',
        name: 'Sever',
        kind: 'ultimate',
        subtitle: 'Execute',
        description: 'Strike a Foe with +25% Crit chance.\nExecute for +50% damage below half health.',
        cardArt: 'assets/cards/card_duelist_ult.webp',
        targetScope: 'singleEnemy',
        cooldownTurns: 3,
        initialCooldown: 2,
        vfx: 'coupDeGrace',
        accentHex: 0xfff1d6,
        effects: [
          { type: 'damage', multiplier: 2.3, extraCrit: 0.25, executeBelow: 0.5, executeMultiplier: 1.5 }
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
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'crimson_basic',
        name: 'Siphon',
        kind: 'basic',
        subtitle: 'Drinks Vitality',
        description: 'Strike a Foe.\nLifesteal 30% of damage dealt.',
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
        description: 'Pay 10% of max health.\nStrike all Foes with +10% Crit chance.',
        cardArt: 'assets/cards/card_crimson_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'sanguineTithe',
        accentHex: 0xe0213f,
        effects: [
          { type: 'hpCost', ratio: 0.1 },
          { type: 'damage', multiplier: 1.25, extraCrit: 0.1 }
        ]
      },
      {
        id: 'crimson_ult',
        name: 'Communion',
        kind: 'ultimate',
        subtitle: 'Party Lifesteal',
        description: 'Strike all Foes with +10% Crit chance.\nParty Lifesteal 25% of damage dealt.',
        cardArt: 'assets/cards/card_crimson_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xff1e45,
        effects: [{ type: 'damage', multiplier: 1.4, extraCrit: 0.1, lifestealRatio: 0.25, lifestealParty: true }]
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
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'bodyguard_basic',
        name: 'Rebuke',
        kind: 'basic',
        subtitle: 'Self Ward',
        description: 'Strike a Foe.\nGain 12 Ward.',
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
        subtitle: 'Guard Ally',
        description: 'Guard an Ally for 1 turn.\nGain 28 Ward and restore 10 Composure.',
        cardArt: 'assets/cards/card_bodyguard_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0x6ed6d0,
        effects: [
          { type: 'guard' },
          { type: 'shield', amount: 28, target: 'self' },
          { type: 'sanity', amount: 10, target: 'targets' }
        ]
      },
      {
        id: 'bodyguard_ult',
        name: 'Aegis',
        kind: 'ultimate',
        subtitle: 'Guard All',
        description: 'Guard all Allies for 1 turn.\nGrant 30 Ward, 12 Composure, and 20 Torchlight.',
        cardArt: 'assets/cards/card_bodyguard_ult.webp',
        targetScope: 'allAllies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'prismaticMantle',
        accentHex: 0xa7e8ff,
        effects: [
          { type: 'shield', amount: 30 },
          { type: 'sanity', amount: 12, target: 'targets' },
          { type: 'guard' },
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
      markedTurns: 0,
      nextIntent: { type: 'strike', damage: 22 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'stalker_basic',
          name: 'Rend',
          kind: 'basic',
          subtitle: 'Strike',
          description: 'Strike a Foe.',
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
          description: 'Strike a Foe.\nDrain 14 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 16 Composure.',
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
      markedTurns: 0,
      nextIntent: { type: 'dread', damage: 15, sanityDrain: 18 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'acolyte_basic',
          name: 'Dirge',
          kind: 'basic',
          subtitle: 'Strike',
          description: 'Strike a Foe.',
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
          description: 'Strike a Foe.\nDrain 18 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 20 Composure.',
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
      markedTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 10, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'wraith_basic',
          name: 'Swing',
          kind: 'basic',
          subtitle: 'Strike',
          description: 'Strike a Foe.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 14 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 20 Composure.',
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
      markedTurns: 0,
      nextIntent: { type: 'dread', damage: 24, sanityDrain: 20 },
      isBoss: true,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'seraph_basic',
          name: 'Smite',
          kind: 'basic',
          subtitle: 'Dread',
          description: 'Strike a Foe.\nDrain 14 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 16 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 24 Composure.',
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
      markedTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 11, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: [
        {
          id: 'choir_basic',
          name: 'Swing',
          kind: 'basic',
          subtitle: 'Strike',
          description: 'Strike a Foe.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 14 Composure.',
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
          subtitle: 'All Foes',
          description: 'Strike all Foes.\nDrain 20 Composure.',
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
