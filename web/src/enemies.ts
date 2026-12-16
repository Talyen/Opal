import type { DamageType } from './keywordRules';
import type { EncounterId, EnemyTargeting, VFXStyle } from './types';

interface Move {
  name: string;
  damage: number;
  type: DamageType;
  drain?: number;
  area?: boolean;
  dim?: number;
  block?: number;
  armor?: number;
  side?: boolean;
  vfx?: VFXStyle;
}

interface Enemy {
  name: string;
  title: string;
  height: number;
  hp: number;
  speed: number;
  targeting: EnemyTargeting;
  accent: number;
  basic: Move;
  skill: Move & { cooldown: number; opening?: number };
}

export const ENEMIES: Record<EnemyKey, Enemy> = {
  hart: {
    name: 'White Hart', title: 'King of the Winter Hunt', height: 269, hp: 16, speed: 98, targeting: 'frayed', accent: 0x9be9ff,
    basic: { name: 'Gore', damage: 2, type: 'freeze', drain: 1 },
    skill: { name: 'Rime', damage: 1, type: 'freeze', area: true, block: 2, side: true, cooldown: 3 }
  },
  wolf: {
    name: 'Rime Wolf', title: 'Winter Hunt', height: 155, hp: 12, speed: 112, targeting: 'weakest', accent: 0x94c8eb,
    basic: { name: 'Snap', damage: 1, type: 'freeze' },
    skill: { name: 'Frostbite', damage: 2, type: 'bleed', drain: 1, cooldown: 2, opening: 2 }
  },
  boar: {
    name: 'Cinder Boar', title: 'Ashwood', height: 260, hp: 16, speed: 96, targeting: 'guarded', accent: 0xff903a,
    basic: { name: 'Tusk', damage: 2, type: 'physical', block: 1 },
    skill: { name: 'Stampede', damage: 1, type: 'burn', area: true, armor: 1, cooldown: 3 }
  },
  coalhorn: {
    name: 'Coalhorn', title: 'Ashwood', height: 194, hp: 10, speed: 108, targeting: 'guarded', accent: 0xffb454,
    basic: { name: 'Headbutt', damage: 2, type: 'stun' },
    skill: { name: 'Brand', damage: 2, type: 'burn', cooldown: 3, opening: 1 }
  },
  aurochs: {
    name: 'Rune Aurochs', title: 'Standing Stones', height: 278, hp: 17, speed: 97, targeting: 'guarded', accent: 0x49ecac,
    basic: { name: 'Trample', damage: 3, type: 'physical' },
    skill: { name: 'Quake', damage: 2, type: 'stun', area: true, armor: 1, cooldown: 3 }
  },
  champion: {
    name: 'Last Champion', title: 'Silent Court', height: 306, hp: 16, speed: 99, targeting: 'guarded', accent: 0xc04449,
    basic: { name: 'Cleave', damage: 2, type: 'physical', armor: 1 },
    skill: { name: 'Sentence', damage: 4, type: 'stun', drain: 2, cooldown: 3 }
  },
  bowman: {
    name: 'Veiled Bowman', title: 'Silent Court', height: 264, hp: 10, speed: 110, targeting: 'weakest', accent: 0xdf8f74,
    basic: { name: 'Loose', damage: 2, type: 'physical' },
    skill: { name: 'Volley', damage: 1, type: 'physical', area: true, drain: 1, cooldown: 3, opening: 1 }
  },
  duelist: {
    name: 'Red Duelist', title: 'Silent Court', height: 258, hp: 10, speed: 114, targeting: 'frayed', accent: 0xe94f65,
    basic: { name: 'Feint', damage: 1, type: 'physical', drain: 2 },
    skill: { name: 'Flèche', damage: 2, type: 'bleed', block: 2, cooldown: 3, opening: 1 }
  },
  witch: {
    name: 'Blackthorn Witch', title: 'Mistress of Briars', height: 311, hp: 16, speed: 101, targeting: 'frayed', accent: 0xc9a4ff,
    basic: { name: 'Hex', damage: 2, type: 'nature', drain: 2 },
    skill: { name: 'Briars', damage: 1, type: 'bleed', area: true, cooldown: 3 }
  },
  adder: {
    name: 'Forked Adder', title: 'Blackthorn', height: 177, hp: 10, speed: 113, targeting: 'weakest', accent: 0xa3da67,
    basic: { name: 'Fang', damage: 1, type: 'nature' },
    skill: { name: 'Venom', damage: 1, type: 'poison', block: 2, cooldown: 2, opening: 1 }
  },
  witness: {
    name: 'Hollow Witness', title: 'Gallows Wood', height: 264, hp: 17, speed: 96, targeting: 'frayed', accent: 0xffbd4d,
    basic: { name: 'Stare', damage: 2, type: 'holy', drain: 2 },
    skill: { name: 'Inquest', damage: 1, type: 'stun', area: true, drain: 2, cooldown: 3 }
  },
  reach: {
    name: 'Long Reach', title: 'Gallows Wood', height: 168, hp: 10, speed: 111, targeting: 'weakest', accent: 0xdc9247,
    basic: { name: 'Rake', damage: 1, type: 'bleed' },
    skill: { name: 'Drag', damage: 2, type: 'physical', drain: 2, dim: 1, cooldown: 3, opening: 1 }
  },
  weaver: {
    name: 'Veil Weaver', title: 'Bridal Court', height: 262, hp: 16, speed: 101, targeting: 'weakest', accent: 0xd275eb,
    basic: { name: 'Pierce', damage: 1, type: 'poison' },
    skill: { name: 'Cocoon', damage: 2, type: 'stun', block: 1, side: true, cooldown: 3 }
  },
  palace_moth: {
    name: 'Palace Moth', title: 'Bridal Court', height: 184, hp: 10, speed: 107, targeting: 'frayed', accent: 0xda77ae,
    basic: { name: 'Flutter', damage: 1, type: 'nature', drain: 1 },
    skill: { name: 'Eyespot', damage: 1, type: 'nature', area: true, drain: 1, cooldown: 3, opening: 1 }
  },
  revenant: {
    name: 'Moon Revenant', title: 'Moonless Court', height: 313, hp: 17, speed: 99, targeting: 'frayed', accent: 0xb9c6ff,
    basic: { name: 'Chill', damage: 2, type: 'freeze', drain: 2 },
    skill: { name: 'Moonfall', damage: 2, type: 'holy', area: true, dim: 1, cooldown: 3 }
  },
  hollow_moon: {
    name: 'Hollow Moon', title: 'Moonless Court', height: 298, hp: 16, speed: 109, targeting: 'weakest', accent: 0xa4c3eb,
    basic: { name: 'Reap', damage: 1, type: 'bleed', drain: 1 },
    skill: { name: 'Wane', damage: 1, type: 'freeze', area: true, drain: 1, dim: 1, cooldown: 3 }
  },
  veil_moth: {
    name: 'Veil Moth', title: 'Moonless Court', height: 193, hp: 10, speed: 108, targeting: 'frayed', accent: 0x9098db,
    basic: { name: 'Hush', damage: 1, type: 'freeze', drain: 1 },
    skill: { name: 'Lull', damage: 2, type: 'freeze', drain: 2, cooldown: 3, opening: 1 }
  },
  fallen: {
    name: 'Fallen Seraph', title: 'Dead Sun', height: 321, hp: 17, speed: 103, targeting: 'guarded', accent: 0xffdd88,
    basic: { name: 'Scourge', damage: 3, type: 'holy' },
    skill: { name: 'Corona', damage: 1, type: 'burn', area: true, block: 2, cooldown: 3 }
  },
  shade: {
    name: 'Funeral Shade', title: 'Dead Sun', height: 262, hp: 10, speed: 106, targeting: 'frayed', accent: 0xfad071,
    basic: { name: 'Mourn', damage: 1, type: 'holy', drain: 1 },
    skill: { name: 'Shroud', damage: 1, type: 'holy', drain: 2, block: 2, cooldown: 3 }
  },
  scarab: {
    name: 'Eclipse Scarab', title: 'Dead Sun', height: 179, hp: 10, speed: 109, targeting: 'guarded', accent: 0xeab352,
    basic: { name: 'Pinch', damage: 1, type: 'nature', armor: 1 },
    skill: { name: 'Entomb', damage: 2, type: 'stun', armor: 2, dim: 1, cooldown: 3 }
  },
  bearer: {
    name: 'Ember Bearer', title: 'Last Light of the Choir', height: 264, hp: 13, speed: 102, targeting: 'guarded', accent: 0xff9636,
    basic: { name: 'Scald', damage: 2, type: 'physical', drain: 1 },
    skill: { name: 'Scatter', damage: 1, type: 'burn', area: true, cooldown: 3 }
  },
  seraph: {
    name: 'The Weeping Seraph', title: 'Fallen Gilded Choir', height: 365, hp: 40, speed: 110, targeting: 'guarded', accent: 0xffd166,
    basic: { name: 'Smite', damage: 3, type: 'physical', drain: 1, vfx: 'dreadMist' },
    skill: { name: 'Judgment', damage: 1, type: 'physical', drain: 2, area: true, opening: 1, cooldown: 3, vfx: 'seraphJudgement' }
  }
};

// Ordered for seeded replays. Each pair is [elite, repeated minion].
export const PACKS = {
  vigil: [['boar', 'coalhorn'], ['aurochs', 'coalhorn'], ['hart', 'wolf'], ['champion', 'bowman'], ['champion', 'duelist']],
  hunt: [['witch', 'adder'], ['witness', 'reach'], ['weaver', 'palace_moth']],
  procession: [['revenant', 'veil_moth'], ['hollow_moon', 'veil_moth'], ['fallen', 'shade'], ['fallen', 'scarab']]
} as const satisfies Record<EncounterId, readonly (readonly [string, string])[]>;

export type EnemyKey = (typeof PACKS)[EncounterId][number][number] | 'seraph' | 'bearer';
