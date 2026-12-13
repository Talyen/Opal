import { Combatant } from './types';

export function makeStartingParty(): Combatant[] {
  const duelist: Combatant = {
    id: 'hero_duelist',
    name: 'Duelist',
    title: 'Errant Blade',
    isHero: true,
    spritePath: 'assets/sprites/hero_duelist.png',
    portraitPath: 'assets/sprites/portrait_hero_duelist.png',
    ultimateArtPath: 'assets/bg/ult_duelist.jpg',
    slotIndex: 0,
    baseHeight: 272,
    maxHP: 138,
    currentHP: 138,
    shield: 0,
    attack: 30,
    speed: 126,
    sanity: 96,
    resolveState: 'none',
    ultimateCooldown: 2,
    atkBuffTurns: 0,
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'duelist_basic',
        name: 'Feint & Lunge',
        kind: 'basic',
        subtitle: '+1 SP · Keen Critical',
        description: 'Draw the guard wide with a feint, then lunge through the gap. +15% critical chance.',
        cardArt: 'assets/cards/card_duelist_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'rapierLunge',
        accentHex: 0xe2d6be,
        effects: [{ type: 'damage', multiplier: 1.0, extraCrit: 0.15 }]
      },
      {
        id: 'duelist_skill',
        name: 'Find the Opening',
        kind: 'skill',
        subtitle: '1 SP · Mark, then Strike',
        description: 'Read the foe’s stance and Mark them for 2 turns (+20% damage taken), then strike the opening.',
        cardArt: 'assets/cards/card_duelist_skill.jpg',
        targetScope: 'singleEnemy',
        spDelta: -1,
        vfx: 'openingThrust',
        accentHex: 0xd9c7a3,
        effects: [
          { type: 'applyMark', turns: 2 },
          { type: 'damage', multiplier: 1.3, extraCrit: 0.15 }
        ]
      },
      {
        id: 'duelist_ult',
        name: 'Coup de Grâce',
        kind: 'ultimate',
        subtitle: '3-Turn Cooldown · Execute',
        description: 'One perfect thrust. Deals 50% more damage to a foe below half vitality.',
        cardArt: 'assets/cards/card_duelist_ult.jpg',
        targetScope: 'singleEnemy',
        spDelta: 0,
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
    spritePath: 'assets/sprites/hero_crimson.png',
    portraitPath: 'assets/sprites/portrait_hero_crimson.png',
    ultimateArtPath: 'assets/bg/ult_crimson.jpg',
    slotIndex: 1,
    baseHeight: 280,
    maxHP: 128,
    currentHP: 128,
    shield: 0,
    attack: 33,
    speed: 118,
    sanity: 90,
    resolveState: 'none',
    ultimateCooldown: 3,
    atkBuffTurns: 0,
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'crimson_basic',
        name: 'Blood Lance',
        kind: 'basic',
        subtitle: '+1 SP · Drinks Vitality',
        description: 'Draw a lance of blood from the air and drive it through a foe, drinking back 30% of the wound.',
        cardArt: 'assets/cards/card_crimson_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'bloodLance',
        accentHex: 0xff3b5c,
        effects: [{ type: 'damage', multiplier: 1.0, lifestealRatio: 0.3, lifestealMin: 6 }]
      },
      {
        id: 'crimson_skill',
        name: 'Sanguine Tithe',
        kind: 'skill',
        subtitle: '1 SP · Costs 10% HP · Cleave',
        description: 'Pay a tithe of her own blood (10% max HP) to loose a crimson torrent on a foe and its neighbours.',
        cardArt: 'assets/cards/card_crimson_skill.jpg',
        targetScope: 'blastEnemy',
        spDelta: -1,
        vfx: 'sanguineTithe',
        accentHex: 0xe0213f,
        effects: [
          { type: 'hpCost', ratio: 0.1 },
          { type: 'damage', multiplier: 1.5, splashMultiplier: 0.8, extraCrit: 0.1 }
        ]
      },
      {
        id: 'crimson_ult',
        name: 'Crimson Communion',
        kind: 'ultimate',
        subtitle: '4-Turn Cooldown · All Foes · Party Lifesteal',
        description: 'Open every wound in the room. Strikes all foes and shares 25% of the blood spilled with every ally.',
        cardArt: 'assets/cards/card_crimson_ult.jpg',
        targetScope: 'allEnemies',
        spDelta: 0,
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
    spritePath: 'assets/sprites/hero_bodyguard.png',
    portraitPath: 'assets/sprites/portrait_hero_bodyguard.png',
    ultimateArtPath: 'assets/bg/ult_bodyguard.jpg',
    slotIndex: 2,
    baseHeight: 278,
    maxHP: 185,
    currentHP: 185,
    shield: 0,
    attack: 24,
    speed: 104,
    sanity: 100,
    resolveState: 'none',
    ultimateCooldown: 3,
    atkBuffTurns: 0,
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'bodyguard_basic',
        name: 'Pommel Rebuke',
        kind: 'basic',
        subtitle: '+1 SP · Self Ward',
        description: 'Crack the hilt across a foe’s jaw and settle back into guard, gaining a 12 Ward.',
        cardArt: 'assets/cards/card_bodyguard_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'pommelRebuke',
        accentHex: 0xf2e6c8,
        effects: [
          { type: 'damage', multiplier: 0.9 },
          { type: 'shield', amount: 12, target: 'self' }
        ]
      },
      {
        id: 'bodyguard_skill',
        name: 'Stand Between',
        kind: 'skill',
        subtitle: '1 SP · Guard Ally · Self Ward',
        description: 'Step in front of an ally. Until the Bodyguard’s next turn, single-target attacks on them strike the Bodyguard instead. Gains a 28 Ward and steadies the ally.',
        cardArt: 'assets/cards/card_bodyguard_skill.jpg',
        targetScope: 'singleAlly',
        spDelta: -1,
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
        name: 'Prismatic Mantle',
        kind: 'ultimate',
        subtitle: '4-Turn Cooldown · Party Ward · Guard All · Torch',
        description: 'Sweep the iridescent mantle wide. Wards every ally, calms them, brightens the lantern and guards the whole party until the Bodyguard’s next turn.',
        cardArt: 'assets/cards/card_bodyguard_ult.jpg',
        targetScope: 'allAllies',
        spDelta: 0,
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
      spritePath: 'assets/sprites/enemy_stalker.png',
      portraitPath: 'assets/sprites/portrait_enemy_stalker.png',
      slotIndex: 0,
      baseHeight: 245,
      maxHP: 130,
      currentHP: 130,
      shield: 0,
      attack: 22,
      speed: 112,
      sanity: 100,
      resolveState: 'none',
      ultimateCooldown: 0,
      atkBuffTurns: 0,
      markedTurns: 0,
      nextIntent: { type: 'strike', damage: 22 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: []
    },
    {
      id: 'enemy_acolyte',
      name: 'Hollow Acolyte',
      title: 'Dread Cantor',
      isHero: false,
      spritePath: 'assets/sprites/enemy_acolyte.png',
      portraitPath: 'assets/sprites/portrait_enemy_acolyte.png',
      slotIndex: 1,
      baseHeight: 262,
      maxHP: 145,
      currentHP: 145,
      shield: 0,
      attack: 18,
      speed: 98,
      sanity: 100,
      resolveState: 'none',
      ultimateCooldown: 0,
      atkBuffTurns: 0,
      markedTurns: 0,
      nextIntent: { type: 'dread', damage: 14, sanityDrain: 18 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: []
    },
    {
      id: 'enemy_wraith',
      name: 'Censer Wraith',
      title: 'Lantern Phantom',
      isHero: false,
      spritePath: 'assets/sprites/enemy_wraith.png',
      portraitPath: 'assets/sprites/portrait_enemy_wraith.png',
      slotIndex: 2,
      baseHeight: 262,
      maxHP: 120,
      currentHP: 120,
      shield: 0,
      attack: 16,
      speed: 102,
      sanity: 100,
      resolveState: 'none',
      ultimateCooldown: 0,
      atkBuffTurns: 0,
      markedTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 10, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: []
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
      spritePath: 'assets/sprites/enemy_seraph.png',
      portraitPath: 'assets/sprites/portrait_enemy_seraph.png',
      slotIndex: 0,
      baseHeight: 365,
      maxHP: 410,
      currentHP: 410,
      shield: 0,
      attack: 28,
      speed: 110,
      sanity: 100,
      resolveState: 'none',
      ultimateCooldown: 0,
      atkBuffTurns: 0,
      markedTurns: 0,
      nextIntent: { type: 'dread', damage: 24, sanityDrain: 20 },
      isBoss: true,
      bossPhaseTwo: false,
      abilities: []
    },
    {
      id: 'enemy_wraith_boss',
      name: 'Choir Wraith',
      title: 'Attendant',
      isHero: false,
      spritePath: 'assets/sprites/enemy_wraith.png',
      portraitPath: 'assets/sprites/portrait_enemy_wraith.png',
      slotIndex: 1,
      baseHeight: 255,
      maxHP: 125,
      currentHP: 125,
      shield: 0,
      attack: 16,
      speed: 96,
      sanity: 100,
      resolveState: 'none',
      ultimateCooldown: 0,
      atkBuffTurns: 0,
      markedTurns: 0,
      nextIntent: { type: 'aoeDread', damage: 11, sanityDrain: 14 },
      isBoss: false,
      bossPhaseTwo: false,
      abilities: []
    }
  ];
}
