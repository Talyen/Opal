#!/usr/bin/env python3
"""
Stage ability cards, exact-footline sprites, and backdrops into web/public/assets/.
Reads from RawAssets/ by default, or copies newly downloaded card files from --input-dir.
"""
import argparse
import shutil
from pathlib import Path
from PIL import Image
from process_assets import (
    OPAQUE_KEYS,
    SPRITE_KEYS,
    find_raw,
    make_cutout,
    make_portrait_crop,
    trim_sprite_exact_footline,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = PROJECT_ROOT / "RawAssets"
DEFAULT_WEB_ASSETS = PROJECT_ROOT / "web" / "public" / "assets"

# Ability cards: key -> downloaded source filename (None while the card is a placeholder
# from Scripts/make_placeholder_art.py).
CARDS = {
    "card_duelist_basic": None,
    "card_duelist_skill": None,
    "card_duelist_ult": None,
    "card_crimson_basic": None,
    "card_crimson_skill": None,
    "card_crimson_ult": None,
    "card_bodyguard_basic": None,
    "card_bodyguard_skill": None,
    "card_bodyguard_ult": None,
}


def main():
    parser = argparse.ArgumentParser(description="Stage Opal web assets from RawAssets (or --input-dir).")
    parser.add_argument("--input-dir", type=Path, default=None, help="Optional directory containing newly downloaded card art.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW, help="Directory for archived raw assets.")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_WEB_ASSETS, help="Target web/public/assets directory.")
    args = parser.parse_args()

    raw_dir: Path = args.raw_dir
    web_assets: Path = args.output_dir
    (web_assets / "cards").mkdir(parents=True, exist_ok=True)
    (web_assets / "sprites").mkdir(parents=True, exist_ok=True)
    (web_assets / "bg").mkdir(parents=True, exist_ok=True)

    # 1. Stage 9 ability cards
    card_sheet = Image.new("RGB", (1080, 1440), (14, 11, 20))
    for idx, (key, fname) in enumerate(CARDS.items()):
        raw_card = raw_dir / f"{key}.jpg"
        if args.input_dir and fname and (args.input_dir / fname).exists():
            shutil.copy2(args.input_dir / fname, raw_card)
        if not raw_card.exists():
            print(f"Skipping missing card: {raw_card}")
            continue
        im = Image.open(raw_card).convert("RGB")
        im = im.resize((360, 480), Image.Resampling.LANCZOS)
        im.save(web_assets / "cards" / f"{key}.jpg", "JPEG", quality=92)
        card_sheet.paste(im, ((idx % 3) * 360, (idx // 3) * 480))
        print(f"Staged card: {key}")
    card_sheet.save(raw_dir / "cards_sheet.jpg", "JPEG", quality=88)

    # 2. Stage 7 exact-footline transparent sprites + portraits
    for key in SPRITE_KEYS:
        src = find_raw(raw_dir, key)
        if src is None:
            print(f"Skipping missing sprite: {raw_dir / key}")
            continue
        cutout = make_cutout(src)
        trimmed = trim_sprite_exact_footline(cutout)
        trimmed.save(web_assets / "sprites" / f"{key}.png", "PNG", optimize=True)
        portrait = make_portrait_crop(cutout)
        portrait.save(web_assets / "sprites" / f"portrait_{key}.png", "PNG", optimize=True)
        print(f"Staged 0px-footline sprite: {key} {trimmed.size}")

    # 3. Stage backdrops & ultimates
    for key in OPAQUE_KEYS:
        src = raw_dir / f"{key}.jpg"
        if not src.exists():
            print(f"Skipping missing backdrop: {src}")
            continue
        im = Image.open(src).convert("RGB")
        im.thumbnail((1600, 900), Image.Resampling.LANCZOS)
        im.save(web_assets / "bg" / f"{key}.jpg", "JPEG", quality=92)
        print(f"Staged backdrop/ult: {key} {im.size}")


if __name__ == "__main__":
    main()
