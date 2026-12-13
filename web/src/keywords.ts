/**
 * Combat keywords. The first 21 match Alchemy's keyword set: same ids, labels,
 * colors and effects (descriptions are reworded only where Alchemy talks about
 * cards, hands or decks). Sanity and Torchlight are Opal's own.
 *
 * Effects are documented in Docs/Keywords.md. Pure rule stubs live in
 * keywordRules.ts; most are not wired into the engine yet.
 */
export type KeywordId =
  | 'physical'
  | 'health'
  | 'mana'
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
  | 'torchlight';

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
  physical: row('Physical damage type.', '#cbd5e1', ['#cbd5e1', '#64748b']),
  health: row('Health keeps you alive.', '#f87171', ['#f87171', '#b91c1c']),
  mana: row('Mana is used to cast abilities.', '#38bdf8', ['#38bdf8', '#0284c7']),
  block: row('Block absorbs damage before Health. Halves each turn.', '#7dd3fc', ['#7dd3fc', '#0ea5e9']),
  dodge: row(
    'Both sides have a base 5% chance to avoid each attack damage packet before Block and Armor, preventing its damage and status effects. Hero Dodge is capped at 75%. Damage over time, status-only effects and triggered damage cannot be Dodged.',
    '#bef264',
    ['#bef264', '#65a30d']
  ),
  armor: row(
    'Armor reduces incoming Physical and Stun damage by 1 per stack. Lose 1 Armor when damaged.',
    '#9ca3af',
    ['#9ca3af', '#4b5563']
  ),
  forge: row('Forge adds 1 Physical and Stun damage per stack.', '#fdba74', ['#fdba74', '#ea580c']),
  burn: row(
    'Burn deals damage, then halves. It ticks at the start of the afflicted combatant’s turn.',
    '#fb923c',
    ['#fb923c', '#ea580c']
  ),
  freeze: row(
    'Freeze builds toward Frozen, which skips a turn. Triggers at half the hero’s maximum Health or half the enemy’s Health before the hit.',
    '#67e8f9',
    ['#67e8f9', '#06b6d4']
  ),
  holy: row('Holy damage type.', '#fde68a', ['#fde68a', '#d97706']),
  poison: row(
    'Poison deals damage, then loses 20% of its stacks (at least 1). It ticks at the start of the afflicted combatant’s turn.',
    '#15803d',
    ['#15803d', '#14532d']
  ),
  bleed: row(
    'Bleed deals extra damage once, then clears. It ticks at the start of the afflicted combatant’s turn.',
    '#dc2626',
    ['#dc2626', '#7f1d1d']
  ),
  stun: row(
    'Stun builds toward Stunned, which skips a turn. Triggers at half the hero’s maximum Health or half the enemy’s Health before the hit.',
    '#fcd34d',
    ['#fcd34d', '#d97706']
  ),
  nature: row('Nature damage type.', '#059669', ['#059669', '#064e3b']),
  archery: row('Archery abilities use ranged attacks with varied damage types.', '#4d7c0f', ['#4d7c0f', '#1a2e05']),
  companion: row('Summon an allied creature that acts alongside its summoner.', '#78350f', ['#78350f', '#451a03']),
  leech: row('Leech restores half the damage dealt as Health.', '#9f1239', ['#9f1239', '#4c0519']),
  wish: row('Choose one reward from a Wish offer, normally three choices.', '#f0abfc', ['#f0abfc', '#c026d3']),
  consume: row('Consumed abilities cannot be used again for the rest of the battle.', '#a78bfa', ['#a78bfa', '#6d28d9']),
  gold: row('Gold is exchanged for goods and services.', '#fde047', ['#fde047', '#ca8a04'], 'rgba(253, 224, 71, 0.15)'),
  thorns: row('Thorns are consumed when hit, dealing Nature damage to the attacker.', '#059669', ['#059669', '#064e3b']),
  sanity: row(
    'Sanity measures a hero’s nerve. Low Sanity frays and can break into Affliction; a Resolve check may instead turn it Virtuous.',
    '#c8a2f7',
    ['#c8a2f7', '#7c3aed']
  ),
  torchlight: row(
    'Torchlight is the party’s shared light. It sets the scene’s lighting and gives bonuses or penalties as it rises and falls.',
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
  mana: ['Mana'],
  nature: ['Nature'],
  archery: ['Archery'],
  thorns: ['Thorns', 'Thorn'],
  sanity: ['Sanity'],
  torchlight: ['Torchlight']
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
    return `<strong class="kw kw-${def.id}${pill}" title="${def.description.replace(/"/g, '&quot;')}">${word}</strong>`;
  });
}
