# Opal Combat UX & Design Principles

This document records deliberate gameplay and UX design decisions for Opal's combat prototype so future iterations preserve them.

## 0. Core UX Philosophy — Show, Don't Tell
- **More information is often worse.** Adding more text, labels, pill badges, or redundant numbers is almost never the right solution to a UI/UX problem.
- **Root-cause, don't annotate.** When something feels unclear, find the simplest, most elegant visual form for that information—and disclose only the key detail at the exact moment and context it matters.
- **Teach through action and reaction.** Players should learn rules from immediate visual feedback (e.g., an SP diamond dimming on hover/selection to show cost, an empty socket glowing to show gain, a card rising when selected, a spotlight shifting on hover) rather than reading explanatory prose or redundant counts like `3/5` next to five diamonds.
- **Never clutter artwork.** Do not overlay text, badges, keybind pills, or dark scrims on top of ability card artwork or character art.

## 1. Enemy Intents Are Hidden by Default
- **Intentional design:** Enemy upcoming actions ("intents") are **never shown by default**—neither above enemies on the battle stage nor inside the Inspect Drawer.
- **Rationale:** In Opal's dark-fantasy world, the party should not have omniscient knowledge of what an enemy is about to do.
- **Reveal exception:** Enemy intents should only become visible when explicitly revealed by a friendly ability, relic, or status effect (`combatant.intentRevealed === true`).

## 2. HUD Information Architecture
The screen answers the player's questions visually, with minimal chrome and one home per question:

| Question | Home | Shown |
| --- | --- | --- |
| Whose turn is it, and who is next? | **Floating turn ribbon**, top centre: the acting unit's portrait (larger and named), then the next five portraits; a thin gold hairline marks the next round. Hovering a portrait spotlights that unit on stage. | Always in battle |
| What can I do, and what does it cost? | **Action bar**, bottom centre: three large circular ability medallions (zero overlays on the artwork, no title or `Cast` text) and five SP diamonds beneath. | On the player's turn |
| What will it do, and to whom? | **The world**: pulsing bar chunks directly on target health bars show predicted damage, healing, self-cost, and ward (with a skull icon only on lethal); the stage lights and brings targets forward; SP diamonds pulse to preview gain or spend. | On the player's turn |
| Commit | Click/tap the primed (raised, pulsing-ring) medallion again, click the highlighted target again, or press Enter/Space (or `1`–`3` again). | On the player's turn |
| What state is everyone in? | **Contextual health bars** (wider, never enlarged on hover): shown only when previewing an effect, animating damage/healing/ward, or persistently when injured (<50% HP). Active status icons sit beneath. | Contextually in battle |
| Deeper details (descriptions, stats, lore, log) | Hovering an ability medallion (or touch-hold) reveals its concise keyword description (and hourglass turn count for cooling ultimates); clicking a turn portrait, right-clicking a unit, or long-pressing opens the **Inspect drawer**; top-right icons open the **Journal** (`J`) or toggle **Sound** (`M`). | On demand |

- **Space is earned:** The battle owns the full screen. No boxes-in-boxes, no SaaS headers/footers, no redundant text labels or keycap pills on persistent controls.
- **Artwork keeps its native aspect ratio everywhere.** Ability cards are framed cleanly at 3:4 with nothing overlaid on the art; sprites, portraits, backdrops, and cut-ins are never stretched.
- **Environmental & diegetic cues over meters:** Low Torchlight is communicated by the darkening cathedral environment, dimmer lantern glow, and dimmer action-bar lighting (with details inside the Journal). Low Sanity is communicated via character tinting, aura/wisps, and active status icons rather than a Sanity bar.
- **Resource & cooldown clarity through reaction:**
  - **Basic abilities** generate `+1 SP`: hovering or selecting one glows the next empty SP diamond as a warm outline.
  - **Skill abilities** cost `1 SP`: hovering or selecting one pulses/dims the rightmost lit SP diamond; trying to cast at 0 SP shakes the card and flashes the empty diamonds crimson.
  - **Ultimate abilities** cost `0 SP` and recharge by turn (never usable on turn 1): while charging, colour rises up the circular artwork from the bottom with no persistent numeral; hovering reveals the remaining turns with an hourglass icon. When ready, the medallion softly breathes golden light.
  - **Concise keyword descriptions:** Ability descriptions state exact mechanics and keywords in as few words as possible rather than lore prose.
  - **Generous character hitboxes:** Hit-testing fills interior transparent gaps and pads outward a few pixels around each combatant's silhouette so hovering and targeting feel responsive.
  - **HP costs** (such as Sanguine Tithe) never drop the caster below 1 HP, so a skill cannot kill its own caster.
- **Predicted outcomes are visual bar chunks, not numbers or prose:** Targets show expected damage, healing, ward, and self-cost directly as pulsing segments on their health bars (plus a skull icon *only* when an attack is lethal). Avoid floating HP numbers or damage preview numbers on the battlefield.
- **Guard:** A guarded hero's single-target attacks (strike and dread) land on their living protector instead, until the protector's next turn begins. Party-wide attacks are not intercepted. The guarded hero shows an active "Guarded" status; the interception itself is announced with an "Intercept" float on the protector.
- **No glowing outlines around combatants:** Selection, hover, and foreground prominence are communicated through **2.5D directional lighting, spotlight lift, and atmospheric depth**, never cartoon/neon rim borders.
- **No incoming status effect previews on combatants:** Status lists reflect *active* effects only—do not preview incoming statuses (such as Mark on enemies or buff indicators on foreground heroes) before an ability is cast.
- **No target indicator on foreground party combatants:** The active hero in the foreground is already framed by staging, spotlighting, and the turn ribbon and does not need a target/arrow indicator.
- **Materials:** Matte obsidian/charcoal ink surfaces with razor-thin antique-gold hairlines and warm candlelit serif typography that harmonize with the inked dark-fantasy illustrations. No glass, blur, heavy 3D bevels, or translucent panels.

## 3. Staging & Cinematography
- **Mid-screen background, corner-anchored foreground:** Standing background combatants occupy the middle vertical band of the scene with clear separation. Active/targeted foreground combatants step dramatically closer to the camera, anchored cleanly in the bottom-left (hero) and bottom-right (enemy) regardless of their background slot, avoiding overlap with the bottom-center action bar.
- **Grounded combatants:** Every combatant stands solidly on the ground plane with zero procedural squish/stretch or hovering; foreground close-ups remain locked in the foreground until their ability animations finish, on both hero and enemy turns.
