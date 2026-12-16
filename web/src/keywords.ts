/**
 * Combat keywords. The first 20 match Alchemy's keyword set (all but Mana,
 * which conflicts with Opalescent's cooldown-only design): same ids, labels,
 * colors (except Leech) and effects with shorter descriptions for combat. Sanity and Torch are Opalescent's own.
 *
 * Effects are documented in Docs/Keywords.md. Pure rule stubs live in
 * keywordRules.ts; most are not wired into the engine yet.
 */
export type KeywordId =
  | 'physical'
  | 'health'
  | 'block'
  | 'dodge'
  | 'armor'
  | 'forge'
  | 'burn'
  | 'freeze'
  | 'holy'
  | 'poison'
  | 'bleed'
  | 'stun'
  | 'nature'
  | 'archery'
  | 'companion'
  | 'leech'
  | 'wish'
  | 'consume'
  | 'gold'
  | 'thorns'
  | 'sanity'
  | 'torch';

export interface KeywordDefinition {
  id: KeywordId;
  label: string;
  description: string;
  /** Text color for highlighted keywords. */
  color: string;
  /** Light/dark pair for shine or glow treatments. */
  shine: readonly [light: string, dark: string];
  /** Optional pill background behind the highlighted word. */
  pillBg?: string;
}

type Row = Omit<KeywordDefinition, 'id' | 'label'>;
const row = (description: string, color: string, shine: [string, string], pillBg?: string): Row => ({
  description,
  color,
  shine,
  ...(pillBg && { pillBg })
});

const ROWS: Record<KeywordId, Row> = {
  physical: row('Armor reduces Physical damage', '#cbd5e1', ['#cbd5e1', '#64748b']),
  health: row('At 0 Health, the combatant falls', '#f87171', ['#f87171', '#b91c1c']),
  block: row('Absorbs damage\nHalves each turn', '#7dd3fc', ['#7dd3fc', '#0ea5e9']),
  dodge: row(
    '5% base chance to avoid a hit and its effects before Block and Armor\nHero Dodge caps at 75%\nCannot avoid damage over time, triggered damage or status-only effects',
    '#bef264',
    ['#bef264', '#65a30d']
  ),
  armor: row(
    'Each stack reduces Physical and Stun damage by 1\nLose 1 Armor when damaged',
    '#9ca3af',
    ['#9ca3af', '#4b5563']
  ),
  forge: row('Each stack adds 1 Physical and Stun damage', '#fdba74', ['#fdba74', '#ea580c']),
  burn: row(
    'Burn deals damage at turn start, then halves',
    '#fb923c',
    ['#fb923c', '#ea580c']
  ),
  freeze: row(
    'Skip a turn when Freeze reaches half the hero’s max Health or half the enemy’s Health before the hit',
    '#67e8f9',
    ['#67e8f9', '#06b6d4']
  ),
  holy: row('Holy damage ignores Armor', '#fde68a', ['#fde68a', '#d97706']),
  poison: row(
    'Poison deals damage at turn start\nThen lose 20% of stacks, at least 1',
    '#15803d',
    ['#15803d', '#14532d']
  ),
  bleed: row(
    'Bleed deals damage at turn start, then clears',
    '#dc2626',
    ['#dc2626', '#7f1d1d']
  ),
  stun: row(
    'Skip a turn when Stun reaches half the hero’s max Health or half the enemy’s Health before the hit',
    '#fcd34d',
    ['#fcd34d', '#d97706']
  ),
  nature: row('Nature damage ignores Armor', '#059669', ['#059669', '#064e3b']),
  archery: row('Ranged attacks with varied damage types', '#4d7c0f', ['#4d7c0f', '#1a2e05']),
  companion: row('Summon a creature that acts alongside you', '#78350f', ['#78350f', '#451a03']),
  leech: row('Restore half the damage dealt as Health', '#d1888e', ['#d1888e', '#4c0519']),
  wish: row('Choose 1 reward, usually from 3', '#f0abfc', ['#f0abfc', '#c026d3']),
  consume: row('Cannot be used again this battle', '#a78bfa', ['#a78bfa', '#6d28d9']),
  gold: row('Spend on goods and services', '#fde047', ['#fde047', '#ca8a04'], 'rgba(253, 224, 71, 0.15)'),
  thorns: row('On hit, spend all Thorns to deal that much Nature damage back', '#059669', ['#059669', '#064e3b']),
  sanity: row(
    'Below 6 Sanity, become Frayed\nAt 0, test Resolve for Stalwart or an Affliction',
    '#c8a2f7',
    ['#c8a2f7', '#7c3aed']
  ),
  torch: row(
    'Below 5 Torch, enemies drain 1 more Sanity\nBelow 4, enemy hits also deal 1 more damage',
    '#ffb464',
    ['#ffb464', '#c2410c']
  )
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const KEYWORDS: Readonly<Record<KeywordId, KeywordDefinition>> = Object.fromEntries(
  (Object.entries(ROWS) as Array<[KeywordId, Row]>).map(([id, r]) => [id, { id, label: capitalize(id), ...r }])
) as Record<KeywordId, KeywordDefinition>;

/** Words recognized in text for each keyword, including inflections. */
const KEYWORD_WORDS: Record<KeywordId, readonly string[]> = {
  dodge: ['Dodge', 'Dodges', 'Dodged', 'Dodging'],
  physical: ['Physical'],
  stun: ['Stun', 'Stunned'],
  block: ['Block'],
  forge: ['Forge'],
  armor: ['Armor'],
  health: ['Health'],
  gold: ['Gold'],
  holy: ['Holy'],
  wish: ['Wish'],
  consume: ['Consume', 'Consumed'],
  poison: ['Poison', 'Poisoned'],
  bleed: ['Bleed', 'Bleeds', 'Bleeding'],
  leech: ['Leech', 'Leeches', 'Leeching'],
  freeze: ['Freeze', 'Freezes', 'Frozen'],
  burn: ['Burn', 'Burns', 'Burning'],
  companion: ['Companion', 'Companions'],
  nature: ['Nature'],
  archery: ['Archery'],
  thorns: ['Thorns', 'Thorn'],
  sanity: ['Sanity'],
  torch: ['Torch']
};

const aliasToId = new Map<string, KeywordId>(
  (Object.entries(KEYWORD_WORDS) as Array<[KeywordId, readonly string[]]>).flatMap(([id, words]) =>
    words.map((w) => [w.toLowerCase(), id] as const)
  )
);

export const keywordPattern = new RegExp(
  `\\b(${[...aliasToId.keys()].sort((a, b) => b.length - a.length).join('|')})\\b`,
  'gi'
);

/** Keyword ids in first-occurrence order. Never matches word fragments. */
export function extractKeywordIds(text: string): KeywordId[] {
  const ids = new Set<KeywordId>();
  for (const m of text.matchAll(keywordPattern)) ids.add(aliasToId.get(m[0].toLowerCase())!);
  return [...ids];
}

/** Wraps each keyword in a colored <strong>. Input must already be HTML-safe. */
export function highlightKeywords(text: string): string {
  return text.replace(keywordPattern, (word) => {
    const def = KEYWORDS[aliasToId.get(word.toLowerCase())!];
    const pill = def.pillBg ? ` kw-pill" style="--kw:${def.color};--kw-bg:${def.pillBg}` : `" style="--kw:${def.color}`;
    return `<strong class="kw kw-${def.id}${pill}">${word}</strong>`;
  });
}
