#!/usr/bin/env python3
"""
Write placeholder ability cards and Ultimate cut-in art into RawAssets/ until real art exists.
Run stage_web_assets.py afterwards to ship them. Existing files are skipped unless --force.
"""
from __future__ import annotations

import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from process_assets import find_raw, make_cutout

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = PROJECT_ROOT / "RawAssets"
FONT = "/System/Library/Fonts/Supplemental/Georgia.ttf"

# hero -> (accent RGB, {kind: ability name}); keep in step with web/src/content.ts.
HEROES = {
    "duelist": ((226, 214, 190), {"basic": "Feint & Lunge", "skill": "Find the Opening", "ult": "Coup de Grâce"}),
    "crimson": ((214, 40, 66), {"basic": "Blood Lance", "skill": "Sanguine Tithe", "ult": "Crimson Communion"}),
    "bodyguard": ((110, 214, 208), {"basic": "Pommel Rebuke", "skill": "Stand Between", "ult": "Prismatic Mantle"}),
}
KIND_LABEL = {"basic": "I", "skill": "II", "ult": "III"}


def font(size: int) -> ImageFont.ImageFont:
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default()


def glow(size: tuple[int, int], centre: tuple[float, float], radius: float, rgb: tuple[int, int, int]) -> Image.Image:
    layer = Image.new("RGB", size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = centre
    d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=rgb)
    return layer.filter(ImageFilter.GaussianBlur(radius * 0.45))


def make_card(accent: tuple[int, int, int], name: str, kind: str) -> Image.Image:
    w, h = 720, 960
    base = Image.new("RGB", (w, h), (16, 12, 22))
    dim = tuple(int(c * 0.55) for c in accent)
    base = Image.blend(base, glow((w, h), (w / 2, h * 0.42), 300, dim), 0.85)
    d = ImageDraw.Draw(base)
    d.text((w / 2, h * 0.40), KIND_LABEL[kind], font=font(260), fill=tuple(min(255, int(c * 0.9)) for c in accent), anchor="mm")
    d.text((w / 2, h * 0.68), name, font=font(54), fill=(236, 226, 206), anchor="mm")
    d.text((w / 2, h * 0.75), "placeholder", font=font(30), fill=(150, 140, 128), anchor="mm")
    return base


def make_ult(hero_png: Path, backdrop: Path, accent: tuple[int, int, int]) -> Image.Image:
    w, h = 1600, 900
    bg = Image.open(backdrop).convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    bg = Image.blend(bg, Image.new("RGB", (w, h), (8, 6, 12)), 0.55)
    bg = Image.blend(bg, glow((w, h), (w * 0.62, h * 0.45), 380, accent), 0.45)
    figure = make_cutout(hero_png)
    scale = (h * 1.25) / figure.height
    figure = figure.resize((int(figure.width * scale), int(figure.height * scale)), Image.Resampling.LANCZOS)
    canvas = bg.convert("RGBA")
    canvas.alpha_composite(figure, (int(w * 0.62 - figure.width / 2), int(h * 0.06)))
    return canvas.convert("RGB")


def main():
    parser = argparse.ArgumentParser(description="Write placeholder ability art into RawAssets/.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW)
    parser.add_argument("--force", action="store_true", help="Overwrite existing files.")
    args = parser.parse_args()
    raw: Path = args.raw_dir

    for hero, (accent, names) in HEROES.items():
        for kind, name in names.items():
            out = raw / f"card_{hero}_{kind}.jpg"
            if out.exists() and not args.force:
                print(f"Keeping existing card: {out.name}")
                continue
            make_card(accent, name, kind).save(out, "JPEG", quality=92)
            print(f"Wrote placeholder card: {out.name}")

        out = raw / f"ult_{hero}.jpg"
        src = find_raw(raw, f"hero_{hero}")
        if out.exists() and not args.force:
            print(f"Keeping existing ultimate art: {out.name}")
        elif src is None:
            print(f"Skipping ultimate art, missing sprite source: hero_{hero}")
        else:
            make_ult(src, raw / "bg_nave_stage.jpg", accent).save(out, "JPEG", quality=92)
            print(f"Wrote placeholder ultimate art: {out.name}")


if __name__ == "__main__":
    main()
