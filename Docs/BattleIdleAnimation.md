# Battle animation in Opalescent

**The Duelist is a technical test. Future idles need more visible, character-specific action.** A breath and a blink alone are too quiet. Give each character one readable moment, then let them settle back into their guard. For the Duelist, a small shoulder roll that lifts the hilt, a glance toward her opponent and the delayed settling of the coat could work. Keep the boots planted. Check the gesture at rear-rank scale. It should read as waiting for a turn and leave actual attacks easy to recognize.

## Try it

From `web/` run `npm run dev`. Animations play by default in every battle. Open [the orchard](http://127.0.0.1:5173/?battle=1&seed=8) or [the pale salt flat](http://127.0.0.1:5173/?battle=1&seed=2). Press Enter for Lunge. On a fresh battle, press 2 then Enter for Riposte and play the next hero’s turn to see the automatic response. Only the Duelist has clips. If they fail to load, she falls back to the static sprite.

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

[Opalescent project](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1) / [Duelist standing idle](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/7872b9fa-2664-4006-918e-94dff64d1dd3) / [Google's guide to start and end frames](https://support.google.com/flow/answer/16353334)

1. Add media → Upload. Right-click the tile and choose **Animate**. This uses the approved drawing directly. Concept exploration remains text-only.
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
python3 Scripts/stage_duelist_motion.py
```

[The processing script](../Scripts/stage_duelist_motion.py) is calibrated to the three archived takes. For new artwork review the crop, contact windows, key thresholds, timing and seam by hand. Never trim frames independently.

- Check for 192 frames at 24 fps. Read green dominance, remove spill around the outlines and resize with premultiplied alpha to avoid colored edges.
- Track each sole in a separate search window. Remove common translation from the crop. Smooth residual motion over five samples across the loop boundary. Suppress subpixel noise. These boots stayed fixed, so this take uses the authored contacts with no overrides.
- Shorten the slow blink and lip movement, then blend the quiet ends over twelve samples. This leaves a slight mouth movement. Reject clips with changes to anatomy, moving ground, or large endpoint discrepancies. A dissolve over a big movement produces double edges.
- Export 144 transparent 320 × 610 idle frames at 24 fps. Pack consecutive pairs vertically with four pixels of padding per side. Keep lossless alpha. The runtime reads the paths, timing, bounds and contacts in `web/src/duelistMotion.json`. Commit source PNGs, MP4s and runtime WebPs via LFS.

## 4. Lunge and Riposte

For these Flow tests the same sprite was placed at (279, 34), size 342 × 652 on a 1280 × 720 green plate. See `RawAssets/animations/duelist_actions.png`. The added space on the right accommodates the extended pose. Both takes used Animate, identical start and end frames, 16:9, Veo 3.1 Lite, 720p, eight seconds, one output. Flow displayed 10 credits per take. The archived originals are `duelist_lunge.mp4` and `duelist_riposte.mp4`. Check the current [art guide](ArtStylePromptGuide.md#generation-model-and-limits) before any new generation.

Both briefs kept the same character, linework, scale, fixed camera and uniform background, with no floor or baked shadow. Lunge called for a short forward step, a single decisive action to the right, a clear extended silhouette and recovery. Riposte called for a widening step, a distinct defensive pose and a three-second hold. For future clips leave more space overhead. The action bake extends the cropped ink line into 72 pixels of transparent space above the original frame during the two overhead movements. Those corrections are specific to these takes.

- **Lunge** plays 80 frames at 60 fps. Preserve consecutive source frames through the extension and recovery. Compress the anticipation and quiet hold. Impact follows frame 42 (zero-based). Avoid adding the old procedural slide to a clip that already moves.
- **Riposte** plays 48 frames at 60 fps, then holds the last one until the stance ends. The counter unwinds the last 18 guard frames in reverse, then joins Lunge at the wide windup. The engine owns the reaction and its timing even when static art is in use.
- Preserve a stable origin for the entire take. The larger crop uses bounds relative to the original trimmed art. The script measures both soles per sample and adds hand-authored lift during steps. Inspect the actual contact windows for each new take. Screen height alone cannot distinguish perspective from a raised limb.

The source videos run at 24 fps. The actions play faster using the original drawings. The frame rate specifies the target cadence, and slower devices can skip frames. The animated actions bypass the old impact freeze. Lock the foreground for the clip duration plus 80 ms of recovery. If a future clip needs a different impact beat, set the marker during the bake. Check actual presentation intervals during a cold first attack and a later counter.

## 5. Ground contacts and lighting

[Grounding](../web/src/grounding.ts) supports any number of named contacts, including paws and cloth. For example, `{"contacts":{"leftBoot":{"x":160,"rise":46,"lift":18}}}` places a sole 46 pixels above the bottom, 18 above its floor point. The floor stays at 28. Lift spreads and fades the local shadow. Use an empty contacts list and a positive `hoverHeight` for a floating enemy. Use per-frame `elevation` for a jump relative to the anchored root, avoiding double motion if the height is already baked into the frame. Greater elevation shifts the projected silhouette along the landscape light direction and makes it softer and fainter.

[CombatantActor](../web/src/CombatantActor.ts) uses the same frame for the body, silhouette and hit mask. Lighting grades the body without tracing the alpha edge. Check the pale salt flat and dark orchard, especially the feet, coat, face and blade during steps, transitions and the enemy counter sequence.

## 6. Six simultaneous animations

[Playback](../web/src/motion.ts) prefetches 10.4 MiB of compressed WebPs for this trial and decodes a moving window of two strips per actor, up to four frames. Each actor has at most one pending decode. Eviction destroys Pixi textures and their source, then closes the bitmap. A late frame holds the previous drawing. Keep the requested frame until it decodes, then catch up to the playback clock. Starting another motion cancels the wait so an old frame cannot replace a new pose. A failed load or decode falls back to the static sprite. Standard battles skip the trial downloads.

| Scenario | Decoded RGBA per copy of the texture data |
| --- | ---: |
| Original 72-frame idle atlas, one actor | 55.7 MiB |
| New idle, one actor | 3.09 MiB |
| Lunge, one actor | 9.30 MiB |
| Riposte entrance, one actor | 7.80 MiB |
| Six Duelist idles | 18.56 MiB |
| Five idles and one Lunge | 24.77 MiB |

Count strip width × height × 4 bytes. A desktop Chrome stress run at 844 × 390 used six independently timed instances of the same Duelist clips and reached 25,969,120 bytes across live strips. These counts exclude compressed storage, decoder scratch space, masks, renderer buffers, device pixel ratio, and any additional GPU copies. Larger monsters need their own budgets. Repeated decoding trades memory for processor time.

For a full roster, preload only participants, prioritize the next action and stagger background idle decoding. Profile frame drops, warm-device performance, GPU allocation and sustained memory on physical phones and tablets. If needed, export smaller rear-row strips and reduce rear-row frame rate first. For full-screen Ultimates, use one reusable opaque video overlay, pause the covered battlefield, then release the video and resume on completion, skip or error. Keep the existing static cut-in as fallback. This overlay is planned work.

Run `npm run check` and `npm run e2e` in `web/`. Verify a loop, target changes, a stance held through another hero's turn, automatic response, return to control and restart.
