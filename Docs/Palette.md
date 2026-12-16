# Palette

`web/src/palette.ts` is the single source for Opalescent's interface colors. `web/src/styles.css` mirrors every entry in `:root` as a kebab-case custom property (`goldBase` → `--gold-base`), and `content.test.ts` fails if the two drift or if a CSS rule uses a raw color. TypeScript uses `PALETTE.goldLight` for DOM strings and `pixi('floatHeal')` for Pixi color numbers.

The structure follows Alchemy's: one named gold family with fixed jobs, and content-owned colors that stay out of the interface palette. Panels, wells and tooltips use Alchemy-style warm charcoal, so the surface, bronze buttons and gold trim read as one material and the HUD holds up on both warm and cool battle backgrounds. The page and letterbox stay a cool near-black so the edges of the screen still sit in the night.

## Families

| Family | Tokens | Use |
| --- | --- | --- |
| Ink | `inkDeep`, `inkPage`, `inkWell`, `ink`, `ink2`, `ink3` | Surfaces, darkest to lightest. `inkDeep` and `inkPage` are cool near-black; `inkWell` through `ink3` are warm charcoal (switched from violet on 2026-12-13 after a side-by-side comparison). Letterbox and cut-in bars use `inkDeep`, the page uses `inkPage`, and recessed wells (bar tracks, medallions, portrait boxes) use `inkWell`. Panels run `ink2` → `ink`, and tooltips `ink3` → `ink`. |
| Bronze | `bronze`, `bronzeDeep`, `bronzeHover`, `bronzeHoverDeep` | Text buttons only. |
| Gold | `goldBase`, `goldLight`, `goldDeep`, `goldPale` | Alchemy's `UI_GOLD` values. Base is for hairlines, borders and primary accents, light for highlights, selected states and cooldown icons, deep for shading, and pale for warm headings. Translucent golds (`--gold-dim`, `--gold-mid`, `--hairline`) are `color-mix()` of base. |
| Flame | `flame`, `flamePale` | Torch glow, Ultimate charge and selection glows. |
| Text | `text`, `textBright`, `textMuted`, `textDim` | Body, hover, secondary and disabled text. |
| Ally / Foe | `allyHi` … `allyLo`, `allySoft`; `foeHi` … `foeLo`, `foeSoft`, `foeBright` | Health bars and side markers. Ramps run hi → mid → lo for bar gradients. |
| Block | `blockHi`, `block`, `blockLo` | The shield above the Health bar uses the Block keyword’s sky blue. |
| Torch | `torchSteady*`, `torchLow*`, `torchFail*` | Torch at 5+, 4 and below 4. The battle flame burns in the Torch keyword color while steady, then `torchLowHi` and `torchFailHi`; the event screens' flame uses the same three. |
| Boss | `boss`, `bossPale` | The Unbound status and the boss phase banner. |
| Floating text | `floatDamage`, `floatHeal`, `floatHurt` | Pixi damage and healing numbers. |

Translucent variants are written as `color-mix(in srgb, var(--token) N%, transparent)`. Black drop shadows (`rgba(0, 0, 0, …)`) aren't palette colors and stay inline.

## Content-owned colors

These colors are not part of the interface palette. Don't reuse them as decoration, and don't replace them with interface gold:

- **Keywords:** `web/src/keywords.ts` (Alchemy's keyword colors, plus Sanity and Torch). They're exposed to CSS at startup as `--kw-<id>`, so a status tied to a keyword can use its color, such as the Frayed portrait frame using `--kw-sanity`.
- **Characters, abilities and VFX:** `accentHex` in `content.ts`, plus lighting and effect colors in `BattleStage.ts`, `CombatantActor.ts`, `shaders.ts` and `vfxTextures.ts`.

## Known follow-ups

- Leech uses `#d1888e` throughout Opalescent, set in the keyword registry. Bleed and Poison text mix in 32% bright text for contrast on ink, retaining the original colors for glyphs. Archery and Companion are dim on Opalescent's ink. If they prove hard to read, give keywords a separate lighter text shade rather than changing their identity color.
