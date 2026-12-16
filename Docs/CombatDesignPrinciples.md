# Opalescent Combat UX & Design Principles

This document records deliberate gameplay and UX design decisions for Opalescent's combat prototype so future iterations preserve them.

## 0. Core UX Philosophy — Show, Don't Tell

Follow Opalescent’s [interface design principles](InterfaceDesign.md) for every screen. In combat, give each player question one home. Show the state through the scene, preview the player’s action on the affected combatants and disclose precise rules on inspection. Keep text, badges, keybinds and dark scrims off character and ability artwork.

## 1. Never reveal enemy intent

Uncertainty is part of combat. Players can learn enemy habits, read ability descriptions and cooldowns, see active statuses and follow turn order. Never identify the selected ability, its targets or its damage before the enemy acts. No reveal exceptions exist for relics, spoils, abilities, statuses, difficulty settings or alternate interfaces. Keep the selection private to the engine and off shared combatants. Show the action as it resolves.

## 1a. Enemy habits

Each enemy has one habit that asks something different of the party. Give single-target habits one home below the portrait in Profile, such as `Hunts the most wounded hero.`

| Enemy | Habit | Answer |
| --- | --- | --- |
| Gloom Stalker | Single-target attacks hunt the hero with the least Health; Pounce Bleeds. | Keep Health even, or kill it first. |
| Hollow Acolyte | Preys on the hero with the least Sanity; Chant gives every enemy 2 Block. | Focus it before Chant stacks Block. |
| Censer Wraith | Fumes Burn every hero; Toll dims Torch. | Race it, or spend on the lantern. |
| Weeping Seraph | Unbound at 52% Health: gains 3 Armor, dims Torch 2 and passes Judgment a turn sooner. | Save Bleed and Stun for phase two. |

## 1b. Resolve and Afflictions

At 0 Sanity a hero faces a Resolve check. On a pass (3 in 10) they turn Stalwart: Sanity resets to 5, they deal 1 more damage, and the lantern brightens by 2. On a fail they roll one Affliction. Each is a single flaw whose rule matches its name. The verdict (Stalwart or the Affliction's name, in title case) rises over that hero on stage and follows them as the stage re-stages; the hero is the portrait, so it carries none:

| Affliction | Effect |
| --- | --- |
| Terrified | Cowers through 1 turn in 3. |
| Wrathful | Deals 1 more damage and drains every other hero 1 Sanity each turn. |
| Despairing | Their Ultimate stops charging. |
| Paranoid | Refuses Health, Block, Armor, Thorns and Sanity from other heroes. |
| Reckless | Single-target attacks strike a random enemy; takes 1 more damage from enemy hits. |

Afflictions last until the Brazier restores Sanity to 5 or more, Smelling Salts or a revival clears them. Add new Afflictions in `web/src/afflictions.ts` and enforce them in `engine.ts`.

## 1c. The run

The run follows one fixed path of seven stops (`RUN_PATH` in `engine.ts`): a battle, spoils, a battle, the Shrine, a battle, spoils and the boss. Health, Sanity and Torch carry from stop to stop. Spoils offer three of the eleven rewards in `rewards.ts`, never a relic already held or one it cancels. Three restore Health, Sanity or Torch once. The eight relics last the run. Each changes a rule rather than adding a bonus, so it opens a plan and combines with other pieces:

| Relic | Text | Rule it changes | Combines with |
| --- | --- | --- | --- |
| Bulwark Charm | Block no longer decays. | Hero Block keeps for the whole battle. | Riposte, Interpose and Aegis build a wall; Iron Vigil. |
| Thornwreath | Block that decays becomes Thorns. | A hero's Block lost at turn start becomes Thorns. | Interpose, Nightshade. Cancels the Bulwark Charm, so neither is offered while the other is held. |
| Nightshade | Thorns deal Poison damage. | Thorns apply Poison, which keeps dealing damage after the hit. | Thornwreath, Interpose. |
| Graven Plate | Armor is no longer lost when hit. | Hero Armor stays through hits. | Rebuke and Aegis add up over a fight. |
| Leech Jar | Bleed has a 20% chance to Leech. | Each Bleed hit, detonation or Bleed damage at an enemy's turn start may heal half its damage. The hero who dealt it heals; at an enemy's turn start, the hero who last added Bleed to it. | Tithe, Communion, Riposte; holding Sever to keep Bleed going. |
| Martyr's Bell | Taking damage reduces your Ultimate's cooldown by 1 turn. | Each hit a hero takes, even one Block absorbs, and each Burn or Bleed damage they take moves their Ultimate a turn closer. It is never ready on their first turn, and a Despairing hero's stays put. | The Bodyguard drawing attacks; Block and Thorns builds. |
| Dark Lantern | Low Torch penalties fall on enemies instead. | Below 4 Torch, hero hits deal 1 more instead of enemy hits. The extra Sanity drain below 5 stops. Previews, ability tooltips and the flame's tooltip agree. | Letting the light fall on purpose; Aegis to recover. |
| Iron Vigil | Block also absorbs Sanity loss. | Block spends itself on Sanity loss from enemies and Wrathful allies after the hit. | Bulwark Charm, the Bodyguard, against the Acolyte and Wraith. |

Relic text is one short line in plain words. A trigger such as `On Kill:` or `Battle Start:` opens a line when an effect needs one, and `formatLines` sets it in pale gold. Avoid relics that can work against the party, such as spending Torch, and one-off bonuses such as Block at battle start. Say "decays" for Block, and avoid "ticks". Every living hero is implied, so write "Every hero", not "Every living hero". The Crown of Gilded Thorns from the Shrine is still a bonus and is due the same review.

### Pick 3

Use the same interaction for spoils, Shrine offerings and any future three-way event or outcome. The party, route and flame stay visible above the choices. Dim the entire landscape evenly. Spoils keep the battlefield just won through confirmation. Events keep their own backdrop.

- Present three 3:4 portrait cards with art alone. Until an illustration is ready, use a colored seal in its place. Show the selected name and effect together in one tooltip beneath the card. Gray out choices with no benefit and keep their tooltips available to explain why. Disable the action for those choices. If all three are ineffective, allow the party to press on without taking one. On narrow phones center that tooltip below the row.
- Start with the first effective choice. Hover, focus, tap, left/right arrows or A/D select and update the party preview. Keep the selection when the pointer leaves. Tapping a card always inspects it, including a second tap. Commit only with the named action button, Enter or Space.
- Center the chosen card alone on confirmation. For recovery spoils summarize who actually benefited. Retain the effect for other spoils or show the event's outcome text. A fresh press continues to the next battle.

### Run results

The Victory and Defeat screens tell the run with the same marks instead of totals: every stop passed is gold, and the stop where the party fell is marked in red. Defeat shows the darkened landscape of the battle that was lost. Victory and Defeat sit bottom left, where the title does, clear of the art. Enter or Space presses Begin on the title and Descend Again on a result.

## 2. HUD Information Architecture
Give each player question one home on screen. Limit persistent controls to the turn ribbon with its Torch flame, the player-turn action bar and the top-right Battle Menu glyph. Sound lives in the Battle Menu and on `M`, never as its own button.

| Question | Home | Shown |
| --- | --- | --- |
| Whose turn is it, and who is next? | **Floating turn ribbon**, top centre: the acting unit's larger portrait, then the next five portraits (no text labels underneath); a thin gold hairline marks the next round. Hovering a portrait spotlights that unit on stage. | Always in battle |
| How bright is the lantern? | **The lantern flame** directly beneath the turn ribbon is the gauge, with no bar: it shrinks and dims as light fades, turns ember-orange below 5 and red and guttering below 4 (hover, tap or press `T` for its level and penalties. Relics live in the Battle Menu). | Always in battle |
| What can I do, and what does it cost? | **Action bar**, bottom centre: three large circular ability medallions (Basic, Skill, Ultimate — zero SP resource, zero overlays on artwork, no title or `Cast` text). | On the player's turn |
| What will it do, and to whom? | **The world**: pulsing bar chunks directly on target health bars show predicted damage, healing and self-cost after Block (with a skull icon only on lethal); the stage lights and brings targets forward at full foreground scale. | On the player's turn |
| Commit | Click/tap the selected (raised, single bright-bordered) medallion again, click the highlighted target again, or press Enter/Space (or `1`–`3` again). | On the player's turn |
| What state is everyone in? | **Contextual health bars** (wider, never enlarged on hover): shown only when previewing an effect that changes the unit or marks it as a target (never the caster's untouched bar), animating damage/healing/Block on combatants the action touched (never the attacker's untouched bar), while hovering a combatant or its turn portrait, or persistently when injured (<50% HP). Bars at the frame's edge stay fully on screen. Active status icons sit **above** the health bar. | Contextually in battle |
| Combatant details & battle menu | Hovering an ability medallion, or selecting it with keys `1`–`3`, reveals its instant multi-line tooltip; **tapping a hero** (when not targeting allies), **clicking any turn portrait**, or **holding/right-clicking an enemy** opens the **centered Profile modal** directly (no intermediate hold tooltip); the top-right gear opens the **Battle Menu** (`Esc`), a short sheet with no title, Resume or close button: held relics as glyph rows, then actions as a quiet list divided by hairlines. Tapping outside, `Esc` or the gear closes it. Restart Run and Return to Title ask once in place ("Abandon this run?"); the second tap ends the run. The Profile lists abilities and active statuses. Speed is left to the turn ribbon, Health is said once (the count beneath the bar), and Sanity is said once, as a Frayed, Stalwart or Affliction status (steady nerves show nothing). Statuses sit two to a row and the Profile is capped to the window, so it never scrolls. Like the Menu it has no close button: tapping outside or `Esc` closes it. `P` inspects the acting hero. `M` toggles **Sound**. | On demand |

- **Space is earned:** The battle owns the full screen. No boxes-in-boxes, no SaaS headers/footers, no redundant text labels or keycap pills on persistent controls.
- **Artwork keeps its native aspect ratio everywhere.** Ability cards are framed cleanly at 3:4 with nothing overlaid on the art; sprites, portraits, backdrops, and cut-ins are never stretched.
- **Environmental & diegetic cues over meters:** Low Torch is communicated by the darkening battle environment, dimmer lantern glow, and dimmer action-bar lighting (with details on hover). Low Sanity is communicated via character tinting, aura/wisps, and active status icons rather than a Sanity bar.
- **Unified Cooldown System (Heroes & Enemies, Zero SP):**
  - **Basic abilities** have no cooldown and are always usable.
  - **Skill abilities** have a short turn cooldown (typically 2 turns, starting ready on Turn 1). While cooling down, colour rises up the circular artwork from the bottom; hovering reveals remaining turns with an hourglass icon.
  - **Ultimate abilities** have a longer turn cooldown (typically 3–4 turns, never usable on Turn 1). While charging, colour rises up the circular artwork; hovering reveals remaining turns with an hourglass icon. When ready, the medallion softly breathes golden light.
  - **Enemies play by the same rules:** Every enemy has its own Basic, Skill, and Ultimate kit governed by the same turn cooldowns. An enemy chooses when its turn begins, after its cooldowns tick, just as a hero does, so an ability is used the turn its cooldown reaches 0. A ready Ultimate always fires; a ready Skill is chosen 7 times in 10.
  - **Single-target or area only:** Every ability targets either a single combatant or all combatants on a side (no "adjacent" / cleave-splash targeting, which becomes ambiguous when foreground staging shifts positions).
  - **Concise sentence lines & one-word names:** Ability names are kept to a single evocative word wherever possible (`Lunge`, `Riposte`, `Sever`, `Siphon`, `Tithe`, `Communion`, `Rebuke`, `Interpose`, `Aegis`). Descriptions use short, direct mechanical sentences on separate lines (e.g. `Deal 2 Physical damage.` / `Gain 2 Block.`) with color-coded bold keywords from the [keyword set](Keywords.md). Say "enemy", "hero" and "every hero" in plain words; Strike, Foe and Ally are not keywords.
  - **No middle dots (`·`) anywhere:** Never use middle-dot separators (`·`) anywhere in UI copy, tooltips, modals, or docs; use separate lines, clean spacing, or natural punctuation instead.
  - **Generous, flicker-free character hover:** Hit-testing fills interior transparent gaps and pads outward around each combatant's silhouette; character hover highlights hold for a minimum of `240 ms` with smooth lighting interpolation so sweeping the pointer never flickers.
  - **HP costs** (such as Tithe) never drop the caster below 1 HP, so a skill cannot kill its own caster.
- **Predicted outcomes are visual bar chunks, not numbers or prose:** Targets show expected damage, healing and self-cost directly as pulsing segments on their health bars (plus a skull icon *only* when an attack is lethal). Avoid floating HP numbers or damage preview numbers on the battlefield.
- **Keywords:** Opalescent uses Alchemy's keywords except Mana, plus Sanity and Torch, with Alchemy's colors and effects. See [Keywords](Keywords.md) for each effect and which are live. Marked, Guard, Crit and Execute were removed as mechanics; there are no critical hits. Show each active status as a single icon above the Health bar. Hover, focus or tap to reveal its name, current amount when applicable and the same effect description used in Profile. Keep counts and text off the battlefield at rest.
- **No glowing outlines around combatants:** Selection, hover, and foreground prominence are communicated through **2.5D directional lighting, spotlight lift, and atmospheric depth**, never cartoon/neon rim borders.
- **No incoming status effect previews on combatants:** Status lists reflect *active* effects only—do not preview incoming statuses (such as debuffs on enemies or buff indicators on foreground heroes) before an ability is cast.
- **No target indicator on foreground party combatants:** The active hero in the foreground is already framed by staging, spotlighting, and the turn ribbon and does not need a target/arrow indicator.
- **Materials:** Matte obsidian/charcoal ink surfaces with razor-thin antique-gold hairlines and warm candlelit serif typography that harmonize with the inked dark-fantasy illustrations. No glass, blur, heavy 3D bevels, or translucent panels.

Display the hero’s current damage before defenses in Profile and ability tooltips, including Forge and Resolve bonuses. Quote the actual Health cost after the 1 Health floor. Keep the target’s precise loss on its bar. Show a plain blue shield above the bar only while Block is active. Hover, focus or tap it to read the current amount. Never preview Block gains or spending on the shield. Only damage left after Block reaches the Health preview or counts toward a lethal hit.

### Small numbers

Every number starts low so a player can do the arithmetic at a glance. Ability amounts stay between 1 and 4. Normal combatants have about 10 to 16 Health, and the boss 40. Sanity and Torch run from 0 or 1 to 10. Hero damage is flat, with no variance and no Attack stat: an ability deals its number, plus Forge for Physical and Stun, plus 1 while Stalwart or Wrathful. Express new bonuses as flat additions or keyword stacks rather than percentages, which round away at this scale. A relic may roll a stated chance, such as 20%, only for something the preview does not promise, like an added status. The damage the preview shows never depends on a roll. Shrine Health restoration and the boss's phase threshold remain ratios because they apply to whole Health pools.

## 3. Style System & Readability Standards
Follow the existing Reliquary interface design. All HUD elements share tokens (colors in `web/src/palette.ts`, mirrored as CSS variables in `web/src/styles.css`; see [Palette](Palette.md); icon sizes in `web/src/ui/dom.ts`) to keep legibility and craft consistent:
- **Minimum font size:** `18px` (`--fs-xs`) is the strict floor across the entire app (at `1280×720` design scale, scaling cleanly with `--ui`) so players never squint at fine print.
- **Minimum button & icon sizes (resolution-scaled with `--ui`):** `24px` (`ICON_SM` in `web/src/ui/dom.ts`) is the strict minimum icon size across the entire UI (status icons, Torch flame, cooldown hourglass, lethal markers); `28px` (`ICON_MD`) for the top-right Battle Menu glyph (a bare engraved icon on a `56×56px` target, no plate) and Shrine flame; `84px` for placeholder seals inside the Pick 3 cards; `54px` height for text buttons.
- **Standardized rounded corners (zero sharp corners):** Every UI surface uses the shared radius scale — `--r-sm: 10px`, `--r-md: 14px`, `--r-lg: 18px`, and `--r-pill: 9999px` (health bars, circular ability medallions, cooldown pills). Selected medallions use a single bright border + soft ambient glow (no double border).
- **Minimum artwork & thumbnail sizes:** Portrait thumbnails must be large enough to read faces at a glance — `46px` upcoming / `62px` active on the turn ribbon, `48px` on the Shrine party strip, `72×90px`+ in modals/drawers, and `96px` / `108px` for circular ability medallions.
- **Instant, anchored tooltips:** Ability tooltips appear immediately on hover (zero delay, zero intro slide/fade animation), centered directly above the hovered medallion with a pointer caret, left-aligned short sentences on separate lines, `25px` titles, `18px` body copy, and keyword colors defined once in `web/src/keywords.ts` (Alchemy's palette, plus Sanity violet and Torch amber).

## 4. Staging & Cinematography
- **Battle landscapes:** Each encounter independently draws one of the eight [approved landscapes](BattleBackgrounds.md#in-game-landscapes). Keep the scene fixed through selection, turns and resizing. A replay seed reproduces the scenery without consuming combat rolls.
- **Symmetrical middle-anchored foreground:** Combatants use only two discrete sizes — smaller background standing depth and full-scale close-up foreground. Both the acting hero (left half, `x = 256`) and targeted enemy (right half, `x = 1024`) stand centered in the middle of their respective side with background allies/foes flanking symmetrically on left and right. Area abilities bring all targeted foes forward at full foreground scale.
- **Depth moves:** Moving between depths eases in and out along one depth value, so height and scale change together. Combatants stepping back start first. Those stepping forward follow a beat later. Draw order follows where each combatant stands that frame, so combatants who pass each other swap order as they cross. The body takes small steps along the way: it lifts at most 5 px at background scale, and leans up to about 2.6° toward the side it is moving to. Contact shadows stay on the ground and fade slightly at each lift.
- **Grounded combatants:** Idle feet stay planted. Depth moves and actions may step, lift a limb or jump, and airborne actors may float at an authored height. Preserve proportions throughout. Keep the ground plane fixed. Keep hero and enemy close-ups in the foreground until the action finishes.

Keep silhouettes separate and foreground actors clear of the action bar through the end of friendly and enemy actions. Verify both with the [browser checks](Development.md#browser-checks).

### Enemy exchanges and Riposte

Cinematic bars enter when an enemy begins acting, and the Torch flame and Battle Menu step out of the frame until the exchange ends, leaving only the turn ribbon. Keep the bars through immediate counters and consecutive enemy actions. Clear them as soon as the exchange ends. A normal hero cast hides the action bar briefly and keeps the framing open, including between friendly turns.

Damage numbers rise from just over the struck unit's head, clear of the hit effect on its body, hold for a beat and stack when several land at once. The Torch flame flinches when light is lost and flares when it returns, then settles at its new size. An ability tooltip shows its cooldown as a bare hourglass and count, as the Profile does.

The boss phase banner darkens the scene around its words for as long as it shows, so it reads on any part of the landscape.

Riposte targets the Duelist. It grants 2 Block and arms a parry until her next turn. The next enemy attack on any hero is drawn to her and deals no damage and no Sanity drain; an area attack is parried whole. She answers with a Lunge carrying the damage one hero would have taken from that attack, dealt as Bleed, so it applies Bleed stacks. The answer spends no turn and uses no Forge or Resolve bonus. Thorns don't fire on a parried attack. The two-turn cooldown applies to the stance. Describe the Block gain in the ability tooltip. Show the sword status while armed.

Damage over time, Thorns and skipped turns play as reactions: numbers and a flinch, with no actor performing.

### Footing and landscape light

Use a small feathered contact for each planted boot or paw. Cloth can have weaker contact where the hem grazes the floor. The Wraith leaves a diffuse shadow beneath its trailing robe. The Seraph's pointed greaves cast narrow contacts under a softer wing silhouette. Keep empty space between feet free of a central oval.

When adding or retrimming art, update `FOOTING` in `web/src/grounding.ts` against the shipped sprite. Measure each contact in texture pixels from the left and up from the bottom, then give it a horizontal radius. List contacts from left to right with room between them. The projected silhouette starts along this edge and follows the same actor transform as the art. Only the shadow mesh changes shape.

Use broad lighting across the body. Keep painted ink edges free of shader highlights, including during hover and targeting. Each `LANDSCAPE_LIGHTS` entry pairs a background with its light and shadow colors, cast direction, length, softness and opacity. Torch still controls intensity. Check a wide stance on pale salt and jointed brick at both depths, then inspect all paws and the boss as targets change.

### Animated battle idles

Give each character a readable signature gesture during the loop, with a quiet return to the starting pose. Keep the floor fixed and the character attentive to their opponent. The Duelist test is subtler than the desired production motion. See the [Flow workflow and animation trial](BattleIdleAnimation.md) for the complete process.

Solid characters use 25% stronger cast shadows, 10% stronger contact shadows and 17% less cast blur than the initial per-foot pass. Preserve the Wraith's softer spectral settings.

### Prototype review refinements

- Give each placeholder ability a distinct Phosphor glyph in the action bar and Profile. Retain the rising charge mask. Pressing a cooling ability key shows its tooltip and leaves the selected action intact. Ignore held confirmation keys across screen and turn changes.
- Browse living combatants with the arrows beside the Profile portrait or the left and right keys. Keep the battle target unchanged. Hide the HUD behind either dialog. Omit redundant section headings when only abilities are shown. An hourglass always means turns remaining.
- The flame explains the current penalty on hover. The Battle Menu shows the seven stops above relics and actions. Its speaker icon and action follow M immediately.
- Use a sword for battle, a sparkle for spoils, a fire for the Shrine and a skull for the boss. Passed stops are gold. A diamond marks the current stop and turns red on defeat. On results, shade the landscape most strongly behind the words.
- Between battles, inspect a portrait for Health and Sanity or fallen state. Pale bar segments preview recovery from the displayed offer, including the 45% revival from Rations. The Brazier lists its effects. Lamp Oil shows the capped light change. Show current values by the portrait and reserve the heading space for flame inspection. Flag recovery that would give nothing before the player commits. Keep the chosen card and original landscape through confirmation.
- On the title, center Begin beneath the gold wordmark in the lower left.
- Hovering another valid target previews the selected single-target ability on its bar without retargeting. Hovering a combatant that a tap would cast on lifts and brightens the selected medallion.
- Cycling targets with the arrows, Tab, A or D hides the ability tooltip. Pressing the ability key brings it back.
- The battle and event flames never fall below the 24px icon floor or 72% opacity. Failing light gutters with a red halo. In Pick 3, a pale flame at the restored size slowly brightens and fades behind the current flame while the selected offer adds light. Spoils commit with `Take` and the reward's name.
- Hovering a path mark names its stop (Battle, Spoils, Shrine or Boss) in the game's own tooltip.
