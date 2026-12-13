"""Bake the Flow idle and action takes into independently decodable strips. Run from any cwd."""
from pathlib import Path
import json

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / "RawAssets/animations/duelist_idle.mp4"
OUT = ROOT / "web/public/assets/animations"
# Fixed crop of the 720 x 1280 portrait plate, matching the 406 x 774 static art.
X, Y, W, H = 55, 59, 609, 1161
WIDTH, HEIGHT, PAD = 320, 610, 4
COUNT = 72
STRIP = 2
BOOTS = {"leftBoot": (149, 28), "rightBoot": (331, 0)}


def key(frame):
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    r, g, b = cv2.split(rgb)
    green = g - np.maximum(r, b)
    alpha = np.clip((126 - green) / 111, 0, 1)
    # Despill the compressed key along ink lines. Resize in premultiplied space.
    rgb[:, :, 1] = np.minimum(g, np.maximum(r, b) + 2)
    # The perimeter is ink. Darken mixed key pixels instead of amplifying
    # video chroma noise when unpremultiplying narrow hair and blade edges.
    rgb *= np.clip(1 - np.maximum(0, green - 6) / 120, 0, 1)[:, :, None]
    return np.dstack((rgb * alpha[:, :, None], alpha * 255))


def soles(alpha):
    points = []
    for x, _ in BOOTS.values():
        start = int(X + (x - 55) * 1.5)
        ys, xs = np.where(alpha[1100:1238, start:start + 165] > 140)
        if not len(ys):
            raise ValueError("Missing boot on green plate")
        points.append([start + np.median(xs[ys >= ys.max() - 9]), 1100 + ys.max()])
    return np.array(points)


def samples():
    cap = cv2.VideoCapture(str(VIDEO))
    if not cap.isOpened() or cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError("Expected the approved 192-frame, 24 fps Flow take")
    # Shorten the prolonged closed eyes and exhale. Overlap the quiet ends
    # by six samples so the last displayed frame flows directly into the first.
    indices = np.rint(np.interp(np.arange(COUNT + 6),
                      [0, 27, 31, 35, 41, 46, 77], [0, 54, 61, 78, 94, 123, 191])).astype(int)
    frames, anchors = [], []
    for i in range(192):
        ok, frame = cap.read()
        if not ok or frame.shape[:2] != (1280, 720):
            raise ValueError(f"Invalid source frame {i}")
        if i not in indices:
            continue
        rgba = key(frame)
        feet = soles(rgba[:, :, 3])
        if not frames:
            reference = feet
        drift = np.rint(np.mean(feet - reference, axis=0)).astype(int)
        if np.abs(drift).max() > 8:
            raise ValueError(f"Excessive camera drift at {i}")
        x, y = X + drift[0], Y + drift[1]
        crop = rgba[y:y + H, x:x + W]
        if np.max(crop[:, [0, -1], 3]) > 128 or np.max(crop[0, :, 3]) > 128:
            raise ValueError(f"Clipped silhouette at {i}")
        frames.append(cv2.resize(crop, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA))
        anchors.append((feet - reference - drift) / 1.5)
    cap.release()
    for i in range(6):
        weight = (i + 1) / 7
        frames[i] = frames[i + COUNT] * (1 - weight) + frames[i] * weight
        anchors[i] = anchors[i + COUNT] * (1 - weight) + anchors[i] * weight
    shifts = np.array(anchors[:COUNT])
    shifts = sum(np.roll(shifts, j, axis=0) for j in range(-2, 3)) / 5
    # Ignore subpixel compression noise at a stationary foot.
    shifts[np.abs(shifts) < 1] = 0
    return frames[:COUNT], shifts


def idle():
    frames, shifts = samples()
    poses = []
    for shift in shifts:
        contacts = {}
        for (name, (x, rise)), (dx, dy) in zip(BOOTS.items(), shift):
            if dx or dy:
                contacts[name] = dict(x=round(x + dx, 2), rise=round(rise - dy, 2))
        poses.append(dict(contacts=contacts) if contacts else {})
    return bake("idle", frames, 12, poses, None)


def action(name, indices, left, right, fps, lifts):
    # The action plate contains a 342 x 652 copy at (279, 34). Retain the
    # standing root, including when one foot travels past the static bounds.
    cap = cv2.VideoCapture(str(VIDEO.with_name(f"duelist_{name}.mp4")))
    if cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(name)
    k = 774 / 652
    bounds = dict(left=round((left - 279) * k, 2), bottom=round((700 - 686) * k, 2),
                  width=round((right - left) * k, 2), height=round(700 * k, 2))
    frames, poses = [], []
    for i in range(192):
        ok, frame = cap.read()
        if i not in indices:
            continue
        if not ok or frame.shape[:2] != (720, 1280):
            raise ValueError(i)
        image = key(frame)
        alpha = image[:, :, 3]
        y, x = np.where(alpha > 140)
        if x.min() <= left or x.max() >= right - 1 or y.min() == 0 or y.max() >= 699:
            raise ValueError(f"Clipped {name} {i}")
        contacts = {}
        for boot, start, end in [('leftBoot', 180, 465), ('rightBoot', 465, 800)]:
            ys, xs = np.where(alpha[580:, start:end] > 140)
            cx = start + np.median(xs[ys >= ys.max() - 8])
            point = dict(x=round((cx - 279) * k, 1), rise=round((685 - 580 - int(ys.max())) * k, 1))
            # Artist-authored clearance distinguishes a step from depth.
            if boot in lifts.get(i, {}):
                point['lift'] = lifts[i][boot]
            contacts[boot] = point
        poses.append(dict(contacts=contacts))
        frames.append(cv2.resize(image[:700, left:right], (round((right-left)*HEIGHT/652), 655),
                                 interpolation=cv2.INTER_AREA))
    cap.release()
    return bake(name, frames, fps, poses, bounds)


def bake(name, frames, fps, poses, bounds):
    height, width = frames[0].shape[:2]
    assert len(frames) % STRIP == 0
    paths = []
    for start in range(0, len(frames), STRIP):
        sheet = Image.new("RGBA", (width + 2 * PAD, (height + 2 * PAD) * STRIP))
        for j, rgba in enumerate(frames[start:start + STRIP]):
            rgba[:, :, :3] *= 255 / np.maximum(1, rgba[:, :, 3:])
            image = Image.fromarray(np.clip(rgba + 0.5, 0, 255).astype(np.uint8))
            sheet.paste(image, (PAD, PAD + j * (height + PAD * 2)))
        path = OUT / f"duelist_{name}_{start // STRIP:02}.webp"
        sheet.save(path, quality=90, method=4, alpha_quality=100)
        paths.append(str(path.relative_to(ROOT / "web/public")))
    print(name, len(frames), width, height, 'two strips MiB', round(sheet.width * sheet.height * 8 / 2**20, 2))
    return dict(fps=fps, width=width, height=height, pad=PAD, cells=STRIP, paths=paths,
                bounds=bounds, poses=poses if any(poses) else [])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    data = dict(
        idle=idle(),
        lunge=action("lunge", [13, 23, 35, 55, 74, 86, 94, 105, 113, 118, 121, 124, 136, 148],
                     216, 1100, 24, {23: dict(rightBoot=38), 35: dict(leftBoot=7), 124: dict(leftBoot=6)}),
        riposte=action("riposte", [9, 13, 19, 24, 30, 36, 41, 52, 56, 67],
                       180, 920, 20, {13: dict(leftBoot=7), 24: dict(rightBoot=28), 30: dict(rightBoot=14)})
    )
    (ROOT / "web/src/duelistMotion.json").write_text(json.dumps(data, indent=2) + "\n")
