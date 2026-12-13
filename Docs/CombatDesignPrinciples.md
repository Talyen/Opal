# Opal Combat UX & Design Principles

This document records deliberate gameplay and UX design decisions for Opal's combat prototype so future iterations preserve them.

## 1. Enemy Intents Are Hidden by Default
- **Intentional design:** Enemy upcoming actions ("intents") are **never shown by default**—neither above enemies on the battle stage nor inside the Character Folio / Inspection Sheet.
- **Rationale:** In Opal's dark-fantasy world, the party should not have omniscient knowledge of what an enemy is about to do.
- **Reveal exception:** Enemy intents should only become visible when explicitly revealed by a friendly ability, relic, or status effect (`combatant.intentRevealed === true`).

## 2. HUD Information Architecture
The screen answers the player's questions in the order they ask them, and each question has one home:

| Question | Home | Shown |
| --- | --- | --- |
| Whose turn is it, and who is next? | **Turn rail**, top centre: the acting unit's coin, larger and named, then the next five coins; a brass tick marks the next round. | Always in battle |
| What can I do, and what does it cost? | **Command tray**, bottom centre: three ability cards with their cost set into each card's foot, and the Skill Point gems beneath. | On the player's turn |
| What will it do, and to whom? | **The world**: the chosen ability's name and one-line effect above the tray; health bars with predicted numbers over the targets; the stage lights and brings targets forward. | On the player's turn |
| Commit | The **Cast** plate under the raised card, Enter/Space, tapping the raised card again, or tapping the current target again. | On the player's turn |
| What state is everyone in? | **Health bars** over every living combatant with their *active* statuses as small icons beneath. | During the player's turn; briefly over struck units otherwise |
| Everything else (full stats, descriptions, lore, log, settings) | One gesture away: press-and-hold a combatant, coin or card to peek, keep holding for the **Folio**; the **Journal** button (top right, `J`) for Company, Bestiary, Chronicle, torchlight and sound. | On demand |

- **Space is earned:** The battle owns the full screen. Persistent objects are only the turn rail, the command tray (player turn only) and the Journal button. Nothing explains itself in prose on the battlefield; prose lives in peeks, the Folio and the Journal.
- **Artwork keeps its native aspect ratio everywhere.** Ability cards are framed at 3:4 to show the whole card art; sprites, portraits, backdrops and cut-ins are never stretched (the stage canvas follows its host's size exactly; DOM art uses `object-fit`/`background-size: cover`).
- **Environmental & diegetic cues over meters:** Low Torchlight is communicated by the darkening cathedral environment, dimmer lantern glow, and dimmer tray lighting (with Torchlight status and Relic notes available inside the Journal). Low Sanity is communicated via character tinting, aura/wisps, and status entries rather than a Sanity bar.
- **Resource & cooldown clarity:**
  - **Basic abilities** are free and generate `+1 SP`; their card foot shows an empty gem socket with a `+`.
  - **Skill abilities** cost `1 SP` with no cooldown; their card foot shows a lit gem (dark when you cannot pay).
  - **Ultimate abilities** cost `0 SP` and are rate-limited by turn cooldowns (never usable on turn 1). While charging, colour rises up the card art and a brass medallion in the card foot counts the turns; when ready the card breathes warm light.
  - **SP previews** sit on the gems: a gem about to be spent dims and pulses; a gem about to be gained glows as an outline.
  - **HP costs** (such as Sanguine Tithe) never drop the caster below 1 HP, so a skill cannot kill its own caster.
- **Predicted outcomes are numbers, not prose:** Targets show the expected damage, healing or ward as a number over their health bar, with the matching segment marked on the bar. Costs to the caster (such as HP) appear over the caster.
- **Guard:** A guarded hero's single-target attacks (strike and dread) land on their living protector instead, until the protector's next turn begins. Party-wide attacks are not intercepted. The guarded hero shows an active "Guarded" status; the interception itself is announced with an "Intercept" float on the protector.
- **No glowing outlines around combatants:** Selection, hover, and foreground prominence are communicated through **2.5D directional lighting, spotlight lift, and atmospheric depth**, never cartoon/neon rim borders.
- **No incoming status effect previews on combatants:** Status lists reflect *active* effects only—do not preview incoming statuses (such as Mark on enemies or buff indicators on foreground heroes) before an ability is cast.
- **No target indicator on foreground party combatants:** The active hero in the foreground is already framed by staging, spotlighting and the turn rail and does not need a target/arrow indicator.
- **Materials:** Opaque, rendered materials lit by one warm key light from the upper left (walnut, aged brass, velvet, parchment). No glass, blur or translucent panels.

## 3. Staging & Cinematography
- **Mid-screen background, corner-anchored foreground:** Standing background combatants occupy the middle vertical band of the scene with clear separation. Active/targeted foreground combatants step dramatically closer to the camera, anchored cleanly in the bottom-left (hero) and bottom-right (enemy) regardless of their background slot, avoiding overlap with the bottom-center Reliquary tray.
- **Grounded combatants:** Every combatant stands solidly on the ground plane with zero procedural squish/stretch or hovering; foreground close-ups remain locked in the foreground until their ability animations finish, on both hero and enemy turns.
