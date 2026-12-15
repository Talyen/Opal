/**
 * Opalescent's interface palette. styles.css mirrors every entry as a `--kebab-case`
 * custom property in :root, and content.test.ts checks that they match.
 *
 * Rules (Docs/Palette.md):
 * - The page and letterbox are cool near-black; panels, wells and tooltips use
 *   Alchemy-style warm charcoal so they match the bronze buttons and gold trim.
 * - Interface gold is Alchemy's four-step family: base for primary accents and
 *   hairlines, light for highlights, deep for shading, pale for warm headings.
 * - Keyword colors (keywords.ts) and character, VFX and lighting colors
 *   (content.ts, BattleStage.ts, CombatantActor.ts) are content-owned and are
 *   never reused as decoration.
 * - Translucent variants are derived with color-mix() from these tokens.
 */
export const PALETTE = {
  // Ink ramp, darkest to lightest: cool page and letterbox black, warm charcoal panels
  inkDeep: '#050407',
  inkPage: '#07060b',
  inkWell: '#0c0a07',
  ink: '#110f0e',
  ink2: '#161413',
  ink3: '#1c1a17',

  // Button bronze
  bronze: '#1e1814',
  bronzeDeep: '#110d0b',
  bronzeHover: '#2a2119',
  bronzeHoverDeep: '#17120e',

  // Interface gold (Alchemy UI_GOLD)
  goldBase: '#cd9b51',
  goldLight: '#e6c58e',
  goldDeep: '#986b32',
  goldPale: '#f3e4ca',

  // Flame light for Torchlight, charge and Ultimate glows
  flame: '#f0b858',
  flamePale: '#ffe8b0',

  // Text
  text: '#f0e7d6',
  textBright: '#fff5dc',
  textMuted: '#b8ab96',
  textDim: '#8f8270',

  // Heroes
  allyHi: '#98d88a',
  ally: '#6cae62',
  allyMid: '#569648',
  allyLo: '#2f5c25',
  allySoft: '#b6e6a8',

  // Enemies and harm
  foeHi: '#e0535d',
  foe: '#c63844',
  foeMid: '#a8202c',
  foeLo: '#6e1019',
  foeSoft: '#f0a49e',
  foeBright: '#e46c72',

  // Block chunk on health bars (follows the Block keyword's sky blue)
  blockHi: '#bae6fd',
  block: '#7dd3fc',
  blockLo: '#0369a1',

  // Torchlight bar: steady, guttering, failing
  torchSteadyLo: '#b85c1c',
  torchSteady: '#e89b3c',
  torchSteadyHi: '#ffe094',
  torchLowLo: '#8c2f1b',
  torchLow: '#d96b2c',
  torchLowHi: '#f5a65b',
  torchFailLo: '#5e1420',
  torchFail: '#b52a38',
  torchFailHi: '#e86b74',

  // Boss
  boss: '#d082d8',
  bossPale: '#d7a7b8',

  // Floating combat text
  floatDamage: '#ffffff',
  floatHeal: '#8fd6b4',
  floatHurt: '#ff5a67'
} as const;

export type PaletteToken = keyof typeof PALETTE;

/** CSS custom property name for a token, e.g. goldBase → --gold-base. */
export const cssVar = (token: PaletteToken) => `--${token.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()}`;

/** Pixi color number for a token. */
export const pixi = (token: PaletteToken) => Number.parseInt(PALETTE[token].slice(1), 16);
