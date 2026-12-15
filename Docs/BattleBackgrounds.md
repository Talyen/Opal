# Battle backgrounds for Opalescent

Judge a location with the party in it. Cover the skyline and look at the soles first. Could the rear hero walk forward to the acting hero’s mark on the same surface? Could the largest enemy stand on the right without straddling a ledge? Then uncover the skyline and check the size of a door, fence or paving stone against the nearest figure at **that depth**.

## In-game landscapes

The current pool uses the original 2720 × 1530 downloads in `RawAssets/` and matching WebPs in `web/public/assets/bg/`. Each encounter draws independently, so a repeat is possible. To inspect the opening battle, append the query below to the local game URL. Seeds describe the current pool order in `web/src/content.ts`.

| Flow study | Asset stem | Opening battle |
| --- | --- | --- |
| Ash Toll I | bg_ash_toll | `?battle=1&seed=4` |
| Last Orchard II | bg_last_orchard | `?battle=1&seed=8` |
| Moonwake Pass I | bg_moonwake_pass | `?battle=1&seed=1` |
| Hollow Choir I | bg_hollow_choir | `?battle=1&seed=0` |
| Widow’s Haven I | bg_widows_haven | `?battle=1&seed=15` |
| Saffron Downs I | bg_saffron_downs | `?battle=1&seed=6` |
| Glass Kilns I | bg_glass_kilns | `?battle=1&seed=29` |
| Drowned Kings II | bg_drowned_kings | `?battle=1&seed=2` |

## Frame the fight

Use fractions of the **visible 16:9 battle frame**, measured from the top left. The numbers below describe the resting camera in [BattleStage.ts](../web/src/BattleStage.ts), [CombatantActor.ts](../web/src/CombatantActor.ts) and [content.ts](../web/src/content.ts). They are independent of output pixels.

| Feature | Placement | Art direction |
| --- | --- | --- |
| Foreground pair | Centers at 20% and 80% across, feet at 99.4% down. Heroes fill 62–64% of frame height. | Continue ground through the bottom bleed. Leave room around both heads and equipment. |
| Rear ranks | Feet at 72–74%, rear boss at 76%. Heroes fill 34–35% of height. | Keep ground continuous across both halves, including outer flanks. Area attacks move enemies forward as far right as 93% across. |
| Horizon | Aim near 40–43% down, even when hidden. | Look across the scene. Avoid aerial views, steep perspective and tilted verticals. |
| Landmark | Aim for the gap around 45–55% across, below the top ribbon. | Keep the brightest accents away from faces. Let the lower center disappear under the action bar. |

The horizon is an estimate. For the same upright hero at two depths, projected height scales with distance below the horizon. Using the usual rear feet at 530 and near feet at 716 gives `530 − (716 − 530) × 0.90 / (1.64 − 0.90) ≈ 304` of 720. The alternate rear row gives about 273. Use the range as a drawing aid. A waist-high fence at the rear heroes’ feet would be roughly half their height, smaller farther back. Keep its rails below faces. Let paving joints spread toward the viewer without forming a runway.

Start clear ground halfway down. Use a few small material marks to show distance. Keep both sides light enough for the dimmed rear figures. Opalescent already draws contact shadows, lighting and a dark wash. Avoid isolated pools of black, bright reflections or roots beneath boots.

## Generate a pair

In [Opalescent on Google Flow](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1), use Image, [the latest Nano Banana](ArtStylePromptGuide.md#generation-model-and-limits), 16:9, ×2, empty attachments. For the first tests we used the following opening line with one brief substituted, then the shared paragraphs. Retain the complete environmental style from the [art guide](ArtStylePromptGuide.md#environmental-design).

```text
Original Opalescent dark-fantasy environment concept. [Brief]

A wide 16:9 empty battle background seen from standing eye height looking ACROSS the space, slight downward framing, normal lens, verticals upright. Perspective horizon 40% down. Imagine a standing adult would fill three fifths of the image height close to camera and one third a few paces back. Leave them out. One continuous level surface spans the entire width from halfway down to the bottom edge, open on both left and right, no steps, obstacles, drops or path leading away. Quiet midtones behind both groups, soft light from upper left, subtle ground texture to receive contact shadows. No people, creatures or painted character shadows.

STYLE FUSION: Studio Trigger × Hades. Build the composition from bold angular silhouettes and broad, hard-edged cel-lit planes. Carve deep black comic-ink shadows into overhangs, recesses, and selected foreground forms. Use stronger value contrast at the focal landmark and simplify distant silhouettes. Concentrate a sweep of jewel-tone color in planes touched by the focal light. Keep weathering and surface detail inside the larger shape structure.

Render an edge-to-edge scene with an opaque background. Preserve the requested camera, foreground clearance, and readable path through the scene. No transparency, decorative borders, labels, text, logos, or UI.
```

### First studies · 13 December 2026

**The Last Orchard**

> The Last Orchard, a deserted forest clearing after rain. A single wind-bent pear tree flowering white against a gap of emerald mist in the upper center. A low split-rail fence along the far edge gives scale. Firm level russet earth with small pressed leaves, slightly larger nearest us.

[Orchard I](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/94da151a-8896-463b-bb2e-171769a28ff0) puts roots behind the enemy line. [Orchard II](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/2d8e7f8c-df6b-4c2f-ad3c-e2677fde5641) keeps the trunk between teams and the earth continuous. Best landscape starting point. Try lifting the dark outer woods one value step to separate the rear allies.

**The Ash Toll**

> The Ash Toll, a deserted abbey toll courtyard at dusk. A cracked pointed arch high in the central gap catches garnet sunset through smoke. A small closed oak pedestrian door in the back wall gives scale. Broad worn flagstones with faint staggered joints widen subtly toward us.

[Ash I](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/ecfc2aaf-365d-44dc-88b4-756037163587) has useful paving and a clear central opening. Check the bright sky against the active pair. [Ash II](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/65c9657c-8510-453d-a352-c75d32afcf65) shows the failure case. In portrait the rear actors stand on the wall. Next pair, move the wall base above the midpoint and keep the paving unchanged.

## Support different screens

**Current behavior.** The stage fits the whole 1280 × 720 arena while the centered background covers the viewport at 1.12× overscan. Even at 16:9 the outer 5.36% per edge is hidden. Relative to 16:9, scenery grows against the party by `max(r / (16/9), (16/9) / r)` for viewport aspect r. That is 1.33× on a 4:3 tablet and 3.85× on a 390 × 844 phone. A higher pixel count alone cannot correct this.

**Proposed camera and art plan** (not implemented)

1. Register the floor and all scale cues to the centered battle frame. Use one scale `s = min(viewWidth / 1280, viewHeight / 720)` for that frame and the party. Map a normalized point (u, v) to `(viewWidth/2 + (u−0.5) × 1280s, viewHeight/2 + (v−0.5) × 720s)`. Apply camera motion to both. Keep the reference crop fixed as the viewport changes.
2. Reveal extra scenery outside the frame. For landscape from 4:3 through 21:9 the widest view needs 1680 logical units across and the tallest needs 960 down. A centered 1792 × 1024 painting (7:4) covers both before camera movement. Allow at least 12% extra in both dimensions for motion, then verify the extremes. For wider screens extend the sides again. Reserve those margins for woodland, masonry, sky and continued floor. Never stretch a door or tile to fill a margin.
3. For a 7:4 production study, ask for the same composition inside the **central 1280 × 720 region** of the expanded canvas. Measure the actual result. Keep the approved core fixed when assembling extensions. A fresh generation can drift. For portrait, plan a tall companion composition with canopy or vault above and extended floor below. At 390 × 844 a width-fitted arena occupies only 26% of screen height. Test actor readability and HUD placement separately before adopting that layout.
4. Choose texture resolution after framing. At 3840 × 2160 native render size the visible core alone needs 3840 × 2160 source pixels for 1:1 sampling. The expanded landscape example with overscan would need about 6022 × 3441. Keep a high-resolution master and derive smaller WebP tiers for lower render sizes. Check actual render resolution, device texture limits and memory. The 1600 × 900 Flow previews establish composition only.

## Review each batch

- Substitute the study for the selected battle WebP in a local browser test only. Use `/?battle=1&seed=42` for repeatable comparisons. Capture the same turn with the HUD visible and compare at identical viewport sizes.
- First pass completed on `f5f8523` in Chrome for all four at 1280 × 720, 1440 × 900, 1024 × 768, 844 × 390, 390 × 844 and 3840 × 2160. These were viewport tests of the opening turn. Physical devices and native 4K detail remain unverified.
- Before approval, add ultrawide and portrait tablet checks, cycle targets, bring a whole side forward, watch an enemy turn, inspect the boss and lower Torchlight. Reject if feet hit a wall, a prop changes apparent scale dramatically, or the rear silhouettes vanish. Revise one variable per pair and record the Flow links.
