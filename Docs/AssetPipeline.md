# Staging Opalescent artwork

For new illustrations, start with the [art guide and generation limits](ArtStylePromptGuide.md#generation-model-and-limits). For animated sprites, follow the [battle idle workflow](BattleIdleAnimation.md).

## Source and runtime files

Keep source art in `RawAssets/` and matching runtime WebP images in `web/public/assets/`. [Git LFS rules](../.gitattributes) cover both trees. Preserve filename case and relative `assets/…` paths for Vite’s relative base.

Until real ability art exists, [make_placeholder_art.py](../Scripts/make_placeholder_art.py) writes each card as a flat solid colour in the hero's accent, darkest for the Basic and brightest for the Ultimate, with no text. Delete a card's raw JPEG and rerun it to regenerate that card.

[stage_web_assets.py](../Scripts/stage_web_assets.py) maps ability cards and builds cards, sprites, portraits, backgrounds and Ultimate artwork. [process_assets.py](../Scripts/process_assets.py) holds the other import mappings and shared processing helpers.

For sprites, `find_raw` prefers a PNG over a same-key JPEG. `make_cutout` preserves native transparency and keys out a light background for opaque inputs. Keep WebP alpha lossless so hit testing follows the artwork. The sprite trim leaves 18 px at the top and sides and no padding below the feet.

The 21 [enemy favorites](EnemyRoster.md) use original 2304 × 1728 PNGs from Flow’s upscaled 2K download. Each has a trimmed WebP sprite and a 256 × 256 portrait. Apply its focal crop to the trimmed sprite.

## Preview without changing tracked art

Run from the repository root with Python 3 and Pillow. The staging script rewrites `cards_sheet.jpg` in the raw directory even when you override the output directory. Preview with a copy of the sources and a separate output directory.

```sh
python3 -m pip install -r Scripts/requirements.txt
preview_dir="$(mktemp -d)" &&
  cp -R RawAssets "$preview_dir/raw" &&
  python3 Scripts/stage_web_assets.py --raw-dir "$preview_dir/raw" --output-dir "$preview_dir/assets"
```

## Rebuild and inspect

1. Run `python3 Scripts/stage_web_assets.py` from the root to rebuild the tracked assets. Check the output for skipped inputs and inspect the changed files, including the card sheet.
2. When adding or retrimming sprites, update [foot contacts](CombatDesignPrinciples.md#footing-and-landscape-light) in `web/src/grounding.ts`. Check portraits, halos, clipping, hit areas and ground contact at gameplay scale. Portraits crop the top centre of the sprite. When the face sits elsewhere, as on the Rime Wolf, add a focal crop to `PORTRAIT_FOCUS` in `process_assets.py`.
3. Follow the [browser checks](Development.md#browser-checks) for visible changes. Commit only the intended sources and corresponding outputs.

The prototype displays Phosphor glyphs for the nine solid cards. Remove the corresponding entry in [abilityFace.ts](../web/src/ui/abilityFace.ts) when a card gets its illustration. Both the action bar and Profile will use the staged WebP.
