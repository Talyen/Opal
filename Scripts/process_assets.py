#!/usr/bin/env python3
"""
Process raw character/enemy/backdrop images into transparent 0px-footline sprites,
square portraits, and resized backdrops in web/public/assets/.
"""
from __future__ import annotations

import argparse
import shutil
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW_DIR = PROJECT_ROOT / "RawAssets"
DEFAULT_WEB_ASSETS = PROJECT_ROOT / "web" / "public" / "assets"

BATTLE_BACKGROUNDS = {
    "bg_ash_toll": "Abandoned_abbey_courtyard_concep…_bc4b5021.jpg",
    "bg_last_orchard": "Pear_tree_in_deserted_forest_3a0f098e.jpg",
    "bg_moonwake_pass": "Dark_fantasy_mountain_pass_concept_5ae9d1eb.jpg",
    "bg_hollow_choir": "Ruined_cloister_environment_conc…_36758f67.jpg",
    "bg_widows_haven": "Coastal_settlement_concept_design_51b03189.jpg",
    "bg_saffron_downs": "Moorland_landscape_concept_art_f4ff2a93.jpg",
    "bg_glass_kilns": "Glass_kilns_concept_art_693e338b.jpg",
    "bg_drowned_kings": "Fantasy_environment_concept_art_62ce95f8.jpg",
}

SOURCE_MAP = {
    **BATTLE_BACKGROUNDS,
    "bg_shrine": "Ruined_gothic_chapel_altar_lighting_0e91b7cd.jpg",
    "hero_duelist": "Duelist.png",
    "hero_crimson": "Crimson.png",
    "hero_bodyguard": "Bodyguard.png",
    "enemy_aurochs": "Horned_aurochs_guards_stone_circle_1e9ad181_2K.png",
    "enemy_scarab": "Dark_fantasy_insect_character_co…_5c923681_2K.png",
    "enemy_shade": "Dark_fantasy_character_concept_art_2ed72987_2K.png",
    "enemy_fallen": "Fallen_seraph_guarding_dead_sun_dc323afb_2K.png",
    "enemy_veil_moth": "Moth_creature_character_concept_…_9d0acee1_2K.png",
    "enemy_hollow_moon": "Headless_wraith_walking_under_moon_bc34926c_2K.png",
    "enemy_revenant": "Moon_revenant_character_design_c…_36d551c8_2K.png",
    "enemy_coalhorn": "Black_mountain_ram_character_con…_ac270f2f_2K.png",
    "enemy_boar": "Boar_character_concept_art_71bdf5a9_2K.png",
    "enemy_adder": "Black_adder_character_concept_de…_6876d950_2K.png",
    "enemy_witch": "Blackthorn_witch_in_battle_idle_8d616d5b_2K.png",
    "enemy_bowman": "Masked_bowman_character_concept_art_435a55af_2K.png",
    "enemy_duelist": "Masked_duelist_holding_sword_1221afd3_2K.png",
    "enemy_champion": "Masked_knight_standing_with_grea…_e72503af_2K.png",
    "enemy_wolf": "Charcoal_wolf_stalking_quarry_2184107c_2K.png",
    "enemy_hart": "Stag_hunting_travelers_in_snow_971a8fca_2K.png",
    "enemy_reach": "Shadow_monster_in_battle_idle_267cbe0d_2K.png",
    "enemy_witness": "Night_terror_monster_in_battle_a31a6191_2K.png",
    "enemy_bearer": "Cultist_holding_glowing_ember_bowl_c3f85e60_2K.png",
    "enemy_weaver": "Spider_character_sewing_bridal_veil_0de2860c_2K.png",
    "enemy_palace_moth": "Silk_moth_character_battle_idle_566cf8e2_2K.png",
    "enemy_seraph": "Gothic_angel_holding_golden_spear_c516d654.jpg",
}

SPRITE_KEYS = [key for key in SOURCE_MAP if key.startswith(("hero_", "enemy_"))]

OPAQUE_KEYS = [
    *BATTLE_BACKGROUNDS,
    "bg_nave_stage",
    "bg_shrine",
    "ult_duelist",
    "ult_crimson",
    "ult_bodyguard",
]


def remove_white_background(img: Image.Image) -> Image.Image:
    """Border flood-fill background removal with soft anti-aliased edge cleanup."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    pixels = rgba.load()

    bg_samples = [
        pixels[2, 2], pixels[w - 3, 2], pixels[2, h - 3], pixels[w - 3, h - 3]
    ]
    bg_r = sum(p[0] for p in bg_samples) / 4.0
    bg_g = sum(p[1] for p in bg_samples) / 4.0
    bg_b = sum(p[2] for p in bg_samples) / 4.0

    def is_bg(r: int, g: int, b: int, tol: float = 34) -> bool:
        dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        max_c = max(r, g, b)
        min_c = min(r, g, b)
        sat = max_c - min_c
        return dist < tol * 2.2 and sat < 28 and min_c > 210

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = pixels[x, y]
            if is_bg(r, g, b, tol=42):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = pixels[x, y]
            if is_bg(r, g, b, tol=42):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, _ = pixels[nx, ny]
                    if is_bg(r, g, b, tol=34):
                        visited[idx] = 1
                        q.append((nx, ny))

    alpha = Image.new("L", (w, h), 255)
    apix = alpha.load()
    for y in range(h):
        row = y * w
        for x in range(w):
            if visited[row + x]:
                apix[x, y] = 0

    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if apix[x, y] == 255:
                if (
                    apix[x - 1, y] == 0
                    or apix[x + 1, y] == 0
                    or apix[x, y - 1] == 0
                    or apix[x, y + 1] == 0
                ):
                    r, g, b, _ = pixels[x, y]
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 228 and sat < 30:
                        apix[x, y] = 40
                    elif lum > 205 and sat < 24:
                        apix[x, y] = 140

    alpha = alpha.filter(ImageFilter.GaussianBlur(radius=0.6))
    rgba.putalpha(alpha)

    bbox = rgba.getbbox()
    if bbox:
        pad = 12
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))

    rgba.thumbnail((768, 768), Image.Resampling.LANCZOS)
    return rgba


def find_raw(raw_dir: Path, key: str) -> Path | None:
    """Raw sources are PNG (native transparency) or JPEG (light background)."""
    for ext in (".png", ".jpg"):
        path = raw_dir / f"{key}{ext}"
        if path.exists():
            return path
    return None


def make_cutout(src: Path) -> Image.Image:
    """Keep native alpha for RGBA sources; key out the light background otherwise."""
    img = Image.open(src)
    if img.mode in ("RGBA", "LA") or "transparency" in img.info:
        rgba = img.convert("RGBA")
        bbox = rgba.split()[3].point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            pad = 12
            w, h = rgba.size
            rgba = rgba.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))
        rgba.thumbnail((768, 768), Image.Resampling.LANCZOS)
        return rgba
    return remove_white_background(img)


def trim_sprite_exact_footline(img: Image.Image) -> Image.Image:
    """
    Trims the bottom to exactly 0px below the lowest solid pixel (alpha > 45)
    so boots/paws sit directly on y=0, while adding 18px padding on top/left/right
    so GLSL shaders never clip at texture edges.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    alpha = rgba.split()[3]
    ap = alpha.load()

    min_x, min_y, max_x, max_y = w, h, 0, 0
    for y in range(h):
        for x in range(w):
            if ap[x, y] > 45:
                if x < min_x: min_x = x
                if y < min_y: min_y = y
                if x > max_x: max_x = x
                if y > max_y: max_y = y

    if max_x <= min_x or max_y <= min_y:
        return rgba

    cropped = rgba.crop((min_x, min_y, max_x + 1, max_y + 1))
    cw, ch = cropped.size
    pad_side = 18
    pad_top = 18
    out = Image.new("RGBA", (cw + pad_side * 2, ch + pad_top), (0, 0, 0, 0))
    out.paste(cropped, (pad_side, pad_top))
    return out


# Square portrait crops for art whose face is not top-centre, as fractions of the
# trimmed sprite: (left, top, size as a share of the width).
PORTRAIT_FOCUS = {
    "enemy_aurochs": (0.059, 0.187, 0.402),
    "enemy_scarab": (0.162, 0.266, 0.331),
    "enemy_shade": (0.025, 0, 0.466),
    "enemy_fallen": (0.246, 0.019, 0.425),
    "enemy_veil_moth": (0.046, 0.449, 0.333),
    "enemy_hollow_moon": (0.276, 0, 0.372),
    "enemy_revenant": (0.167, 0.136, 0.508),
    "enemy_coalhorn": (0.047, 0.152, 0.411),
    "enemy_boar": (0.002, 0.39, 0.399),
    "enemy_adder": (0.369, 0.042, 0.307),
    "enemy_witch": (0.284, 0.056, 0.426),
    "enemy_bowman": (0.167, 0.009, 0.46),
    "enemy_duelist": (0.497, 0.002, 0.314),
    "enemy_champion": (0.284, 0, 0.328),
    "enemy_wolf": (0.012, 0.21, 0.261),
    "enemy_hart": (0.12, 0.39, 0.342),
    "enemy_reach": (0.225, 0.477, 0.279),
    "enemy_witness": (0.295, 0.124, 0.341),
    "enemy_bearer": (0.159, 0, 0.515),
    "enemy_weaver": (0.36, 0.009, 0.217),
    "enemy_palace_moth": (0.256, 0.098, 0.332),
}


def make_portrait_crop(sprite_rgba: Image.Image, focus: tuple[float, float, float] | None = None) -> Image.Image:
    """Create a tight upper-body square portrait for HUD medallions & folio sheets."""
    w, h = sprite_rgba.size
    if focus:
        left, top, share = focus
        size = int(w * share)
        x0, y0 = int(w * left), int(h * top)
        crop = sprite_rgba.crop((x0, y0, x0 + size, y0 + size))
    else:
        size = min(w, int(h * 0.52))
        cx = w // 2
        x0 = max(0, cx - size // 2)
        crop = sprite_rgba.crop((x0, 0, min(w, x0 + size), min(h, size)))
    bg = Image.new("RGBA", crop.size, (22, 16, 30, 255))
    bg.alpha_composite(crop)
    return bg.resize((256, 256), Image.Resampling.LANCZOS)


def load_backdrop(src: Path) -> Image.Image:
    img = Image.open(src).convert("RGB")
    # Preserve the detail of the 2720 x 1530 battle paintings on large screens.
    if src.stem not in BATTLE_BACKGROUNDS:
        img.thumbnail((1600, 900), Image.Resampling.LANCZOS)
    return img


def save_webp(img: Image.Image, path: Path) -> None:
    """Save a runtime asset as WebP. Alpha stays lossless so hit testing matches the art."""
    if img.mode == "RGBA":
        img.save(path, "WEBP", quality=90, alpha_quality=100, method=6)
    else:
        img.convert("RGB").save(path, "WEBP", quality=88, method=6)


def main():
    parser = argparse.ArgumentParser(description="Process raw Opalescent artwork into web assets.")
    parser.add_argument("--input-dir", type=Path, default=None, help="Optional directory containing newly downloaded raw files.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR, help="Directory for archived raw assets.")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_WEB_ASSETS, help="Target web/public/assets directory.")
    args = parser.parse_args()

    raw_dir: Path = args.raw_dir
    out_dir: Path = args.output_dir
    raw_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "sprites").mkdir(parents=True, exist_ok=True)
    (out_dir / "bg").mkdir(parents=True, exist_ok=True)

    if args.input_dir:
        for key, src_name in SOURCE_MAP.items():
            src_path = args.input_dir / src_name
            if src_path.exists():
                shutil.copy2(src_path, raw_dir / f"{key}{src_path.suffix.lower()}")
                print(f"Copied raw: {key}")

    for key in OPAQUE_KEYS:
        src = raw_dir / f"{key}.jpg"
        if not src.exists():
            continue
        img = load_backdrop(src)
        save_webp(img, out_dir / "bg" / f"{key}.webp")
        print(f"Processed backdrop: {key} {img.size}")

    for key in SPRITE_KEYS:
        src = find_raw(raw_dir, key)
        if src is None:
            continue
        cutout = make_cutout(src)
        trimmed = trim_sprite_exact_footline(cutout)
        save_webp(trimmed, out_dir / "sprites" / f"{key}.webp")
        focus = PORTRAIT_FOCUS.get(key)
        portrait = make_portrait_crop(trimmed if focus else cutout, focus)
        save_webp(portrait, out_dir / "sprites" / f"portrait_{key}.webp")
        print(f"Processed sprite + portrait: {key} {trimmed.size}")


if __name__ == "__main__":
    main()
