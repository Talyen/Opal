# Keywords

Opalescent uses Alchemy’s keyword set except Mana and adds **Sanity** and **Torch**. The shared keywords keep their ids, labels and effects. Leech uses a lighter rose in Opalescent. All other shared colors match Alchemy. Mana is left out because Opalescent has no ability costs: abilities use cooldowns only. Opalescent's older keywords are gone. Composure is now Sanity, Ward is now Block and Lifesteal is now Leech. Strike, Foe, Ally, Marked, Guard, Crit and Execute were removed, along with the Marked, Guard, critical-hit and Execute mechanics.

- **Registry:** `web/src/keywords.ts` holds every definition (label, description, text color, shine pair, optional pill background), the recognized words and inflections, `extractKeywordIds` and `highlightKeywords`. Tooltips, the Profile modal and the Battle Menu all highlight through `formatLines` in `web/src/ui/dom.ts`, so a keyword's color is defined in one place. Highlighted keywords carry no hover definition: they already sit inside a hover tooltip, and nested tooltips are not used.
- **Rules:** `web/src/keywordRules.ts` holds pure, engine-independent functions for each effect, covered by `web/src/keywords.test.ts`. `engine.ts` calls them for every live keyword below. The rest stay stubs until an ability needs them.
- **Wording:** Alchemy's descriptions mention cards, hands and decks. Opalescent's wording replaces those with abilities and turns but keeps the effect. Damage over time ticks at the start of the afflicted combatant's turn, because Opalescent interleaves turns by speed rather than alternating sides.
- **Ability text:** Follow the [tooltip copy rules](InterfaceDesign.md#tooltip-copy). Name the damage type in each effect, as in `Deal 2 Physical damage` or `Deal 2 Bleed damage to all enemies`. A status damage type deals that damage and applies the matching status, so there is no separate "Apply N Bleed" line. Keep numbers small; see [Small numbers](CombatDesignPrinciples.md#small-numbers).

## Status in Opalescent

**Live** means the engine already has the mechanic. **Partly live** means it exists with different numbers. **Stub** means only the rule in `keywordRules.ts` exists.

| Keyword | Color | Effect | Opalescent status |
| --- | --- | --- | --- |
| Physical | `#cbd5e1` | Physical damage type. | Live: Lunge, Siphon and most enemy attacks. |
| Holy | `#fde68a` | Holy damage type. | Live in Scourge and Moonfall. |
| Nature | `#059669` | Nature damage type. | Live: Thorns and Flutter deal Nature damage. |
| Health | `#f87171` | Health keeps you alive. | Live: `currentHP` and `maxHP`. Tithe pays Health. |
| Block | `#7dd3fc` | Absorbs damage before Health. Halves each turn. | Live: `shield`, halved at its owner's turn start. Riposte and Interpose grant it; the White Hart's Rime gives every enemy 2; heroes enter the boss with 2, and the Bulwark Charm gives 2 at every battle start. |
| Leech | `#d1888e` | Restores half the damage dealt as Health. | Live: half the Health damage dealt, rounded. Siphon heals Crimson; Communion heals every living hero from all of its damage. |
| Dodge | `#bef264` | 5% base chance to avoid each attack damage packet before Block and Armor, preventing its damage and status effects. Hero Dodge is capped at 75%. Damage over time, status-only effects and triggered damage can't be Dodged. Stunned or Frozen targets can't Dodge. | Stub: `dodgeChance`. No base Dodge is rolled yet. |
| Armor | `#9ca3af` | Reduces incoming Physical and Stun damage by 1 per stack. Lose 1 Armor when damaged. | Live: `status.armor` through `resolveHit`. Rebuke and Aegis grant it; the Seraph gains 3 when unbound. |
| Forge | `#fdba74` | Adds 1 Physical and Stun damage per stack. | Live: `status.forge`. The Crown of Gilded Thorns grants every hero 1 at the start of each battle. |
| Thorns | `#059669` | Consumed when hit, dealing Nature damage to the attacker. | Live: `status.thorns`. Interpose grants it, and the Thornwreath gives every hero 2 at every battle start. |
| Burn | `#fb923c` | Deals damage, then halves. | Live: the Ember Bearer's Scatter deals Burn damage to every hero. |
| Poison | `#15803d` | Deals damage, then loses 20% of its stacks (at least 1). | Live in Pierce and Venom. |
| Bleed | `#dc2626` | Deals extra damage once, then clears. | Live: Tithe, Communion, Sever and the Riposte counter apply it; the Rime Wolf's Frostbite Bleeds heroes. Sever detonates it. The Bloodletter's Hook gives a hero's Physical hit a 20% chance to Bleed. |
| Freeze | `#67e8f9` | Builds toward Frozen, which skips a turn. | Live in Snap, Rime, Chill, Wane, Hush and Lull. |
| Stun | `#fcd34d` | Builds toward Stunned, which skips a turn. | Live: Rebuke deals Stun damage. |
| Archery | `#4d7c0f` | Ranged attacks with varied damage types. | Stub: `archeryDamageType`. |
| Companion | `#78350f` | Summons an allied creature that acts alongside its summoner. | Stub: `CompanionStub` shape only. |
| Wish | `#f0abfc` | Choose one reward from an offer, normally three choices. | Live as spoils: after the first and third battles, choose one of three from `rewards.ts`. |
| Consume | `#a78bfa` | Consumed abilities can't be used again this battle. | Stub: `consumeAbility`. |
| Gold | `#fde047` on a 15% gold pill | Exchanged for goods and services. | Stub: `spendGold`. |
| Sanity | `#c8a2f7` | A hero's nerve. Low Sanity frays and can break into Affliction; a Resolve check may make the hero Stalwart instead. | Live: 0 to 10. Lucid at 6 or more, Frayed below, Resolve check at 0. Stalwart resets to 5, adds 1 damage and brightens Torch 2. A failed check rolls one Affliction from `afflictions.ts`; see [Resolve and Afflictions](CombatDesignPrinciples.md#1b-resolve-and-afflictions). The Mourning Veil restores 1 to every living hero when an enemy falls, and can lift a hero off 0 before their check. |
| Torch | `#ffb464` | The party's shared light. It sets the scene's lighting and gives bonuses or penalties as it rises and falls. | Live: 1 to 10, starting at 8, dimming 1 each round and carrying between battles. Below 4, enemy hits deal 1 more. Below 5, enemy Sanity drain is 1 more. Stalwart and Aegis brighten it 2, and Lamp Oil and the Brazier restore 4. Moonfall dims it 1, and the Seraph's unbinding 2. The Ember Phial adds 1 for each enemy that falls, and the Long Wick dims it only on even rounds. |

## Rules in detail

These follow Alchemy's `Docs/GAME_RULES.md`. Use them when wiring a stub into `engine.ts`.

- **Attack packet order.** Roll Dodge first. If the packet lands, Block absorbs, then Armor reduces Physical and Stun. Armor loses 1 if Health damage got through. Then apply status buildup from the packet, then Leech from the damage actually dealt. A Dodged packet deals nothing and carries no statuses or Leech.
- **Forge** adds its stacks before Block and Armor, only to Physical and Stun. Stacks persist through hits, Block and Dodge.
- **Block** halves at its owner's turn start. Ordinary halving rounds down.
- **Damage over time.** Burn, Poison and Bleed tick at the afflicted combatant's turn start, in that order and after Block halves, before it acts, including on skipped turns. Ticks go straight to Health, ignoring Block and Armor, and can't be Dodged. A tick that kills ends the combatant's turn.
- **Status from damage.** A Bleed, Burn or Poison hit adds stacks equal to the Health damage it dealt after Block and Armor. A fully blocked hit adds none.
- **Detonate** consumes a status and deals every tick it had left at once, using its ordinary decay: 4 Bleed deals 4, 4 Burn deals 7, 4 Poison deals 10. Like a tick, it ignores Block and Armor.
- **Freeze and Stun.** Each hit adds buildup equal to the Health damage it dealt. When buildup reaches half the hero's maximum Health, or half the enemy's Health just before the hit, the target skips its next turn and the buildup clears. If both trigger together, Stun goes first and Freeze buildup stays. After a skip, the target is immune to new Freeze and Stun buildup for 3 turns, though those hits still deal damage.
- **Thorns** fire once at the end of a damaging attack that landed at least one hit, even if Block or Armor absorbed it, spending every stack. Each struck hero's Thorns answer separately. A parried attack lands no hit, so Thorns don't fire.
- **Damage types.** Every damaging effect should eventually name a type. Burn, Poison, Bleed, Freeze and Stun are damage types that also apply their status. Archery rolls its type per attack.

## Adding or changing a keyword

1. Add or change the row in `keywords.ts`, and its words in `KEYWORD_WORDS`. Keep the Alchemy keywords in step with Alchemy's `src/lib/game-data/keywords.ts` and `src/lib/keyword-text.ts`.
2. Put the rule in `keywordRules.ts` as a pure function, with a test in `keywords.test.ts`.
3. When an ability uses it for real, add an `AbilityEffect` in `types.ts`, resolve it in `engine.ts` with `this.rng()` for any randomness, describe it in the ability text with the keyword's label, and update this table.

Enemy Profiles list a Basic and a Skill with its cooldown duration. Hover, focus or tap a keyword in the description to read its effect. Never disclose the next action.
