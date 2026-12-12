# Opal Combat UX & Design Principles

This document records deliberate gameplay and UX design decisions for Opal's combat prototype so future iterations preserve them.

## 1. Enemy Intents Are Hidden by Default
- **Intentional design:** Enemy upcoming actions ("intents") are **never shown by default**—neither above enemies on the battle stage nor inside the Character Folio / Inspection Sheet.
- **Rationale:** In Opal's dark-fantasy world, the party should not have omniscient knowledge of what an enemy is about to do.
- **Reveal exception:** Enemy intents should only become visible when explicitly revealed by a friendly ability, relic, or status effect (`combatant.intentRevealed === true`).

## 2. "Show, Don't Tell" Visual Philosophy (Reliquary HUD)
- **One persistent craft object:** The battle owns the full screen. The only persistent combat UI is the bottom-center walnut Reliquary tray holding the three stained-glass ability windows and five brass-socketed Skill Point gems, plus the top-right brass Journal knob and rolled top-center turn scroll.
- **Contextual & gesture-driven chrome:** Everything else appears only when needed—glass vitality tubes float above current targets (and briefly over struck units), party medallions rise only when a hero is in danger (<35% HP) or while holding the tray, and press-and-hold on any combatant or ability unrolls a parchment peek scroll (continuing to hold opens the full Character Folio).
- **Environmental & diegetic cues over meters:** Low Torchlight is communicated by the darkening cathedral environment, dimmer lantern glow, and dimmer tray lighting (with Torchlight status and Relic notes available inside the Journal). Low Sanity is communicated via character tinting, aura/wisps, and status entries rather than a Sanity bar.
- **Resource & cooldown clarity:**
  - **Basic abilities** are free and generate `+1 SP`.
  - **Skill abilities** cost `1 SP` with no cooldown.
  - **Ultimate abilities** cost `0 SP` and are rate-limited by turn cooldowns (never usable on turn 1), displayed as darkening glass artwork that fills upward with color as it charges alongside a brass turn-count medallion.
  - **SP previews** pulse directly on the tray's brass-socketed SP gems rather than adding cost badges to ability windows.
- **No glowing outlines around combatants:** Selection, hover, and foreground prominence are communicated through **2.5D directional lighting, spotlight lift, and atmospheric depth**, never cartoon/neon rim borders.
- **No incoming status effect previews on combatants:** Status lists reflect *active* effects only—do not preview incoming statuses (such as Mark on enemies or buff indicators on foreground heroes) before an ability is cast.
- **No target indicator on foreground party combatants:** The active hero in the foreground is already framed by staging and spotlighting and does not need a target/arrow indicator.

## 3. Staging & Cinematography
- **Mid-screen background, corner-anchored foreground:** Standing background combatants occupy the middle vertical band of the scene with clear separation. Active/targeted foreground combatants step dramatically closer to the camera, anchored cleanly in the bottom-left (hero) and bottom-right (enemy) regardless of their background slot, avoiding overlap with the bottom-center Reliquary tray.
- **Grounded combatants:** Every combatant stands solidly on the ground plane with zero procedural squish/stretch or hovering; foreground close-ups remain locked in the foreground until their ability animations finish, on both hero and enemy turns.
