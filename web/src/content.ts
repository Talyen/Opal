import { Combatant } from './types';

export function makeStartingParty(): Combatant[] {
  const rowan: Combatant = {
    id: 'hero_rowan',
    name: 'Rowan',
    title: 'Lantern Alchemist',
    isHero: true,
    spritePath: 'assets/sprites/hero_rowan.png',
    portraitPath: 'assets/sprites/portrait_hero_rowan.png',
    ultimateArtPath: 'assets/bg/ult_rowan.jpg',
    slotIndex: 0,
    baseHeight: 270,
    maxHP: 145,
    currentHP: 145,
    shield: 0,
    attack: 22,
    speed: 126,
    sanity: 100,
    resolveState: 'none',
    ultimateCooldown: 2,
    atkBuffTurns: 0,
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'rowan_basic',
        name: 'Ember Vial',
        kind: 'basic',
        subtitle: '+1 SP · Brightens Torch',
        description: 'Hurl a molten alchemical flask that scorches a foe and brightens the lantern.',
        cardArt: 'assets/cards/card_rowan_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'emberFlask',
        accentHex: 0xffa64d,
        effects: [
          { type: 'damage', multiplier: 0.95 },
          { type: 'torchlight', delta: 8 }
        ]
      },
      {
        id: 'rowan_skill',
        name: 'Elixir of Lucidity',
        kind: 'skill',
        subtitle: '1 SP · Heal, Calm Mind, +ATK',
        description: 'Restore an ally’s vitality and steady their nerves while granting +25% Attack for 2 turns.',
        cardArt: 'assets/cards/card_rowan_skill.jpg',
        targetScope: 'singleAlly',
        spDelta: -1,
        vfx: 'lucidityHeal',
        accentHex: 0x3ce6c4,
        effects: [
          { type: 'heal', amount: 48 },
          { type: 'sanity', amount: 25, target: 'targets' },
          { type: 'atkBuff', turns: 2 }
        ]
      },
      {
        id: 'rowan_ult',
        name: 'Starlight Apotheosis',
        kind: 'ultimate',
        subtitle: '3-Turn Cooldown · +2 SP · Party +ATK · -1 CD',
        description: 'Unleash astral lantern-light, surging Skill Points, party Attack, and hastening ally Ultimates.',
        cardArt: 'assets/cards/card_rowan_ult.jpg',
        targetScope: 'allAllies',
        spDelta: 2,
        cooldownTurns: 3,
        initialCooldown: 2,
        vfx: 'starlightBurst',
        accentHex: 0xffd970,
        effects: [
          { type: 'atkBuff', turns: 2 },
          { type: 'reduceCooldown', turns: 1 }
        ]
      }
    ]
  };

  const vespera: Combatant = {
    id: 'hero_vespera',
    name: 'Vespera',
    title: 'Crimson Occultist',
    isHero: true,
    spritePath: 'assets/sprites/hero_vespera.png',
    portraitPath: 'assets/sprites/portrait_hero_vespera.png',
    ultimateArtPath: 'assets/bg/ult_vespera.jpg',
    slotIndex: 1,
    baseHeight: 272,
    maxHP: 135,
    currentHP: 135,
    shield: 0,
    attack: 34,
    speed: 118,
    sanity: 92,
    resolveState: 'none',
    ultimateCooldown: 3,
    atkBuffTurns: 0,
    markedTurns: 0,
    nextIntent: { type: 'strike', damage: 0 },
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'vespera_basic',
        name: 'Velvet Needle',
        kind: 'basic',
        subtitle: '+1 SP · Marks Target',
        description: 'Pierce an enemy with crimson crystal, Marking them for 2 turns (+20% damage taken).',
        cardArt: 'assets/cards/card_vespera_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'crimsonNeedle',
        accentHex: 0xff365d,
        effects: [
          { type: 'damage', multiplier: 1.05, extraCrit: 0.1 },
          { type: 'applyMark', turns: 2 }
        ]
      },
      {
        id: 'vespera_skill',
        name: 'Blood-Moon Tempest',
        kind: 'skill',
        subtitle: '1 SP · Cleave · Frayed Bonus',
        description: 'Sweep primary and adjacent foes. Deals +35% bonus damage while Frayed or Afflicted.',
        cardArt: 'assets/cards/card_vespera_skill.jpg',
        targetScope: 'blastEnemy',
        spDelta: -1,
        vfx: 'bloodMoonArc',
        accentHex: 0xff4769,
        effects: [
          {
            type: 'damage',
            multiplier: 1.35,
            splashMultiplier: 0.72,
            extraCrit: 0.15,
            frayedBonus: 1.35
          }
        ]
      },
      {
        id: 'vespera_ult',
        name: 'Eclipse of the Hollow',
        kind: 'ultimate',
        subtitle: '4-Turn Cooldown · Burst & Lifesteal',
        description: 'Summon a blood eclipse upon one foe for devastating damage and self-heal.',
        cardArt: 'assets/cards/card_vespera_ult.jpg',
        targetScope: 'singleEnemy',
        spDelta: 0,
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonEclipse',
        accentHex: 0xff2e54,
        effects: [
          {
            type: 'damage',
            multiplier: 2.85,
            extraCrit: 0.3,
            lifestealRatio: 1 / 3,
            lifestealMin: 18
          }
        ]
      }
    ]
  };

  const seraphina: Combatant = {
    id: 'hero_seraphina',
    name: 'Seraphina',
    title: 'Sunlit Warden',
    isHero: true,
    spritePath: 'assets/sprites/hero_seraphina.png',
    portraitPath: 'assets/sprites/portrait_hero_seraphina.png',
    ultimateArtPath: 'assets/bg/ult_seraphina.jpg',
    slotIndex: 2,
    baseHeight: 280,
    maxHP: 180,
    currentHP: 180,
    shield: 0,
    attack: 26,
    speed: 105,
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
        id: 'seraphina_basic',
        name: 'Gilded Cleave',
        kind: 'basic',
        subtitle: '+1 SP · Steadies Self',
        description: 'Strike one enemy with radiant steel and steady Seraphina’s nerves.',
        cardArt: 'assets/cards/card_seraphina_basic.jpg',
        targetScope: 'singleEnemy',
        spDelta: 1,
        vfx: 'goldenSlash',
        accentHex: 0xf0c259,
        effects: [
          { type: 'damage', multiplier: 1.0 },
          { type: 'sanity', amount: 6, target: 'self' }
        ]
      },
      {
        id: 'seraphina_skill',
        name: 'Aegis of the Vigil',
        kind: 'skill',
        subtitle: '1 SP · Party Ward & Calm',
        description: 'Raise a stained-glass ward shielding all allies and calming their minds.',
        cardArt: 'assets/cards/card_seraphina_skill.jpg',
        targetScope: 'allAllies',
        spDelta: -1,
        vfx: 'goldenShield',
        accentHex: 0xf7d87c,
        effects: [
          { type: 'shield', amount: 34 },
          { type: 'sanity', amount: 15, target: 'targets' }
        ]
      },
      {
        id: 'seraphina_ult',
        name: 'Cathedral of Dawn',
        kind: 'ultimate',
        subtitle: '4-Turn Cooldown · All Foes & Torch',
        description: 'Call down shattering cathedral sunlight upon all foes and reignite the lantern.',
        cardArt: 'assets/cards/card_seraphina_ult.jpg',
        targetScope: 'allEnemies',
        spDelta: 0,
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'cathedralBeam',
        accentHex: 0xffe485,
        effects: [
          { type: 'torchlight', delta: 25 },
          { type: 'damage', multiplier: 1.75, extraCrit: 0.15 }
        ]
      }
    ]
  };

  return [rowan, vespera, seraphina];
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
