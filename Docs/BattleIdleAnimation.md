# Battle idle animation in Opal

**The Duelist is a technical test. Future idles need more visible, character-specific action.** A breath and a blink alone are too quiet. Give each character one readable moment, then let them settle back into their guard. For the Duelist, a small shoulder roll that lifts the hilt, a glance toward her opponent and the delayed settling of the coat could work. Keep the boots planted. Check the gesture at rear-rank scale. It should read as waiting for a turn and leave actual attacks easy to recognize.

## Try it

From `web/` run `npm run dev`. Open [the orchard trial](http://127.0.0.1:5173/?battle=1&idle=1&seed=8) or [the pale salt flat](http://127.0.0.1:5173/?battle=1&idle=1&seed=2). Remove `idle=1` to compare the static sprite. The trial also works from the title and boss entry points. Only the Duelist has a clip. All modes use the revised shadows.

## 1. Make a key frame

Start with the **shipped cutout** so pose, margins and boot positions agree with the game. The static Duelist is 406 × 774. This command from the repository root places a 1.5× copy at (55, 59) on a 720 × 1280 portrait canvas. Reuse the archived PNG for this take.

```sh
ffmpeg -f lavfi -i 'color=c=0x15df54:s=720x1280,format=rgb24' \
  -i web/public/assets/sprites/hero_duelist.webp \
  -filter_complex '[1:v]scale=609:1161:flags=lanczos[hero];[0:v][hero]overlay=55:59:format=rgb' \
  -frames:v 1 RawAssets/animations/duelist_key.png
```

The green is temporary. This Flow download is H.264 with YUV 4:2:0 color and no alpha channel. Solid green gives us a surface we can remove cleanly from this costume. For a green character choose another key color and adapt the extraction. Keep a margin around hair, feet and equipment. Never bake game lighting or floor shadows into the plate.

## 2. Generate in Google Flow

[Opal project](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1) / [Duelist standing idle](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/7872b9fa-2664-4006-918e-94dff64d1dd3) / [Google's guide to start and end frames](https://support.google.com/flow/answer/16353334)

1. Add media → Upload. The imported name for this trial was `Opal_Duelist_idle.png`. Right-click the tile and choose **Animate**. This uses the approved drawing directly. Concept exploration remains text-only.
2. Select Video → Frames → 9:16 → ×1. Set **End** to the same image as the first frame. Matching endpoints help preserve the pose. The editor's loop button repeats playback and does not repair mismatched frames.
3. In this project on 13 December 2026, **Veo 3.1 Lite** offered 720p, eight seconds, 10 credits. Omni 1.2 Flash offered a length slider and 360p or 720p, with 24 credits shown at eight seconds and 720p. We tried only Veo Lite. Recheck the settings and price on future runs.
4. Use the prompt below to reproduce the experiment. For production, replace its restrained motion brief with a specific gesture from the opening guidance. Preserve the camera, silhouette and keying constraints.
5. Watch repeated playback. Inspect the face, fingers, blade, hair ends and both feet. Download **720p Original size**. Archive the take as `RawAssets/animations/duelist_idle.mp4`. Keep audio out of the runtime assets.

### Exact prompt for this test

> Seamless looping 2D hand-drawn RPG battle idle of this one adult Duelist. Preserve the exact drawing, face, ink lines, flat cel colors, outfit and proportions throughout. Full body stays in exactly the same place and size. Locked camera. Both boots fixed to their original pixels, legs and hips still. She watches an unseen opponent to screen right. Two gentle breathing cycles with a small natural rise and fall in the chest and shoulders, one quick blink mid-clip, a loose strand of hair and the coat tails stir softly in a faint breeze. Keep her hands in position and her sword rigid, resting on her shoulder the entire time. No steps, gestures, talking or action. Smooth restrained motion, already breathing at the start, returning seamlessly to the exact starting pose and velocity. Keep the original uniform solid green chroma key background edge to edge, no floor, shadows, lighting changes, zooms, cuts, effects or text. Silent.

## 3. Rebuild the transparent frames

Use Python 3 in a virtual environment from the repository root. The animation build is separate from the static artwork rebuild so normal sprite work needs only Pillow.

```sh
python3 -m pip install -r Scripts/requirements-idle.txt
python3 Scripts/stage_duelist_idle.py
```

[The processing script](../Scripts/stage_duelist_idle.py) is calibrated to this one take. For new artwork review the crop, contact windows, key thresholds, timing and seam by hand. Never trim frames independently.

- Check for 192 frames at 24 fps. Read green dominance, remove spill around the outlines and resize with premultiplied alpha to avoid colored edges.
- Track each sole in a separate search window. Remove common translation from the crop. Smooth residual motion over five samples across the loop boundary. Suppress subpixel noise. These boots stayed fixed, so this take uses the authored contacts with no overrides.
- Shorten the slow blink and lip movement, then blend the quiet ends over six samples. This leaves a slight mouth movement. Reject clips with changes to anatomy, moving ground, or large endpoint discrepancies. A dissolve over a big movement produces double edges.
- Export 72 transparent 320 × 610 frames at 12 fps in two lossless-alpha WebP sheets. Each holds 6 × 6 cells with four pixels of padding on every side. The sheets go in `web/public/assets/animations/`, with timing and optional contact overrides in `web/src/duelistIdle.json`. Commit the raw PNG, MP4 and sheets through Git LFS. The original video never ships to the browser.

## 4. Integrate and verify

[Idle loading](../web/src/idle.ts) slices each sheet into Pixi textures. [CombatantActor](../web/src/CombatantActor.ts) advances the body, cast silhouette and hit area together. The mask cache is keyed by frame texture because multiple frames share a source. Normal play skips the sheets. A failed trial load falls back to the static art.

Use the [grounding data](../web/src/grounding.ts) in the original trimmed sprite's coordinates. Names are screen-relative. A pose may override individual contacts. For example, `{"contacts":{"leftBoot":{"x":160,"rise":46,"lift":18}}}` places a sole 46 pixels above the image bottom, 18 above its floor point. The ground remains at 28. Global `elevation` moves the body above the grounded root. Both forms of lift widen and fade contacts. A true jump needs authored elevation because a silhouette alone cannot distinguish elevation from perspective.

Run `npm run check` and `npm run e2e` from `web/`. Watch several loops at both standing depths, including a target change and an enemy turn. Check for a pop at the sheet change and loop boundary, green fringe on light and dark ground, drifting toes, stale shadows, missed taps and clipped gear. Compare the same seed with animation off. The trial sheets total about 2.8 MiB compressed and 56 MiB of RGBA texels before renderer overhead. Profile mobile devices before extending this storage scheme to the whole party.
