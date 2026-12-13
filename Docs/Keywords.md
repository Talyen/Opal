# Keywords

Opal uses the same 21 keywords as Alchemy, with the same ids, labels, colors and effects, plus two of its own: **Sanity** and **Torchlight**. Opal's older keywords are gone. Composure is now Sanity, Ward is now Block and Lifesteal is now Leech. Strike, Foe, Ally, Marked, Guard, Crit and Execute were removed, along with the Marked, Guard, critical-hit and Execute mechanics.

- **Registry:** `web/src/keywords.ts` holds every definition (label, description, text color, shine pair, optional pill background), the recognized words and inflections, `extractKeywordIds` and `highlightKeywords`. Tooltips, the Profile modal and the Battle Menu all highlight through `formatLines` in `web/src/ui/dom.ts`, so a keyword's color is defined in one place.
- **Rule stubs:** `web/src/keywordRules.ts` holds pure, engine-independent functions for each effect, covered by `web/src/keywords.test.ts`. Apart from the existing Health, Block, Leech, Sanity and Torchlight behavior, **none of it is wired into combat yet**. Abilities will call these once they are designed for real.
- **Wording:** Alchemy's descriptions mention cards, hands and decks. Opal's wording replaces those with abilities and turns but keeps the effect. Damage over time ticks at the start of the afflicted combatant's turn, because Opal interleaves turns by speed rather than alternating sides.

## Status in Opal

**Live** means the engine already has the mechanic. **Partly live** means it exists with different numbers. **Stub** means only the rule in `keywordRules.ts` exists.

| Keyword | Color | Effect | Opal status |
| --- | --- | --- | --- |
| Physical | `#cbd5e1` | Physical damage type. | Stub: `DamageType`. All current damage is untyped. |
| Holy | `#fde68a` | Holy damage type. | Stub: `DamageType`. |
| Nature | `#059669` | Nature damage type. | Stub: `DamageType`. |
| Health | `#f87171` | Health keeps you alive. | Live: `currentHP` and `maxHP`. The Profile shows "Health" (was "Vitality"). |
| Block | `#7dd3fc` | Absorbs damage before Health. Halves each turn. | Partly live: `shield` absorbs damage but does **not** halve yet. Stub: `decayBlock`, at its owner's turn start. |
| Leech | `#9f1239` | Restores half the damage dealt as Health. | Partly live: Siphon Leeches 30% (with a minimum heal) and Communion 25% for every hero, through `lifestealRatio`. Stub: `leechHeal` (half). |
| Dodge | `#bef264` | 5% base chance to avoid each attack damage packet before Block and Armor, preventing its damage and status effects. Hero Dodge is capped at 75%. Damage over time, status-only effects and triggered damage can't be Dodged. Stunned or Frozen targets can't Dodge. | Stub: `dodgeChance`. |
| Armor | `#9ca3af` | Reduces incoming Physical and Stun damage by 1 per stack. Lose 1 Armor when damaged. | Stub: `resolveHit` (Block first, then Armor). |
| Forge | `#fdba74` | Adds 1 Physical and Stun damage per stack. | Stub: `forgeBonus`. |
| Thorns | `#059669` | Consumed when hit, dealing Nature damage to the attacker. | Stub: `triggerThorns` spends every stack for 1 Nature damage each. |
| Burn | `#fb923c` | Deals damage, then halves. | Stub: `tickBurn`. |
| Poison | `#15803d` | Deals damage, then loses 20% of its stacks (at least 1). | Stub: `tickPoison`. |
| Bleed | `#dc2626` | Deals extra damage once, then clears. | Stub: `tickBleed`. |
| Freeze | `#67e8f9` | Builds toward Frozen, which skips a turn. | Stub: `addCrowdControl` and `ccThreshold`. |
| Stun | `#fcd34d` | Builds toward Stunned, which skips a turn. | Stub: same as Freeze. |
| Archery | `#4d7c0f` | Ranged attacks with varied damage types. | Stub: `archeryDamageType`. |
| Companion | `#78350f` | Summons an allied creature that acts alongside its summoner. | Stub: `CompanionStub` shape only. |
| Wish | `#f0abfc` | Choose one reward from an offer, normally three choices. | Stub: `wishOffer`. |
| Consume | `#a78bfa` | Consumed abilities can't be used again this battle. | Stub: `consumeAbility`. |
| Mana | `#38bdf8` | Spent to cast abilities. | Reserved stub: `canAffordMana`. It conflicts with Opal's no-SP cooldown design, so settle that before using it. |
| Gold | `#fde047` on a 15% gold pill | Exchanged for goods and services. | Stub: `spendGold`. |
| Sanity | `#c8a2f7` | A hero's nerve. Low Sanity frays and can break into Affliction; a Resolve check may make the hero Virtuous instead. | Live: `sanity`, tiers and Resolve checks (formerly Composure). |
| Torchlight | `#ffb464` | The party's shared light. It sets the scene's lighting and gives bonuses or penalties as it rises and falls. | Live. Below 40, hero damage is ×1.06 (replacing the higher crit chance) and enemy damage ×1.2. Below 50, Sanity drain is ×1.25. |

## Rules in detail

These follow Alchemy's `Docs/GAME_RULES.md`. Use them when wiring a stub into `engine.ts`.

- **Attack packet order.** Roll Dodge first. If the packet lands, Block absorbs, then Armor reduces Physical and Stun. Armor loses 1 if Health damage got through. Then apply status buildup from the packet, then Leech from the damage actually dealt. A Dodged packet deals nothing and carries no statuses or Leech.
- **Forge** adds its stacks before Block and Armor, only to Physical and Stun. Stacks persist through hits, Block and Dodge.
- **Block** halves at its owner's turn start. Ordinary halving rounds down.
- **Damage over time.** Burn, Poison and Bleed tick at the afflicted combatant's turn start, before it acts, including on skipped turns. They can't be Dodged. A tick that kills ends the combatant's turn.
- **Freeze and Stun.** Each hit adds buildup equal to its resolved damage. When buildup reaches half the hero's maximum Health, or half the enemy's Health just before the hit, the target skips its next turn and the buildup clears. If both trigger together, Stun goes first and Freeze buildup stays. After a skip, the target is immune to new Freeze and Stun buildup for 3 turns, though those hits still deal damage.
- **Thorns** fire once at the end of a damaging attack that landed at least one hit, even if Block or Armor absorbed it, spending every stack.
- **Damage types.** Every damaging effect should eventually name a type. Burn, Poison, Bleed, Freeze and Stun are damage types that also apply their status. Archery rolls its type per attack.

## Adding or changing a keyword

1. Add or change the row in `keywords.ts`, and its words in `KEYWORD_WORDS`. Keep Alchemy's 21 in step with Alchemy's `src/lib/game-data/keywords.ts` and `src/lib/keyword-text.ts`.
2. Put the rule in `keywordRules.ts` as a pure function, with a test in `keywords.test.ts`.
3. When an ability uses it for real, add an `AbilityEffect` in `types.ts`, resolve it in `engine.ts` with `this.rng()` for any randomness, describe it in the ability text with the keyword's label, and update this table.
