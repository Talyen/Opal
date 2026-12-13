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
COUNT = 144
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
    # by twelve samples so the last displayed frame flows directly into the first.
    indices = np.rint(np.interp(np.arange(COUNT + 12),
                      [0, 54, 61, 70, 82, 92, 155], [0, 54, 61, 78, 94, 123, 191])).astype(int)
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
    for i in range(12):
        weight = (i + 1) / 13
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
    return bake("idle", frames, 24, poses, None)


# The source crop loses only the very end of the thin diagonal at the top
# during the turns. Continue that ink stroke into transparent headroom.
HEADROOM = 72
EXTENSIONS = {"lunge": (126, [14, 34, 46, 52, 51, 47, 40, 30, 19, 9]),
              "riposte": (45, [25, 44, 54, 52, 37, 11])}


def headroom(image, name, i):
    first, lengths = EXTENSIONS[name]
    out = np.pad(image, ((HEADROOM, 0), (0, 0), (0, 0)))
    if not first <= i < first + len(lengths):
        return out
    length = lengths[i - first]
    y, x = np.where(image[:18, :, 3] > 140)
    slope, center = np.polyfit(y, x, 1)
    half = len(x) / 36
    for dy in range(1, length + 1):
        pos = center - dy * slope
        size = half * min(1, (length + 1 - dy) / 12)
        start = int(pos - size - 1)
        end = int(pos + size + 2)
        dist = np.arange(start, end) - pos
        alpha = np.clip(size + 0.5 - abs(dist), 0, 1)[:, None]
        sample = image[1, np.rint(center + slope + dist).astype(int)]
        out[HEADROOM - dy, start:end] = sample * alpha
    return out


def action(name, indices, left, right, lifts, impact):
    # The action plate contains a 342 x 652 copy at (279, 34). Retain the
    # standing root, including when one foot travels past the static bounds.
    cap = cv2.VideoCapture(str(VIDEO.with_name(f"duelist_{name}.mp4")))
    if cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(name)
    k = 774 / 652
    bounds = dict(left=round((left - 279) * k, 2), bottom=round((700 - 686) * k, 2),
                  width=round((right - left) * k, 2), height=round((700 + HEADROOM) * k, 2))
    frames, poses = [], []
    for i in range(192):
        ok, frame = cap.read()
        if i not in indices:
            continue
        if not ok or frame.shape[:2] != (720, 1280):
            raise ValueError(i)
        image = headroom(key(frame), name, i)
        alpha = image[HEADROOM:, :, 3]
        y, x = np.where(image[:, :, 3] > 140)
        if x.min() <= left or x.max() >= right - 1 or y.min() == 0 or y.max() >= 699 + HEADROOM:
            raise ValueError(f"Clipped {name} {i}")
        contacts = {}
        for boot, start, end in [('leftBoot', 180, 465), ('rightBoot', 465, 800)]:
            ys, xs = np.where(alpha[580:, start:end] > 140)
            cx = start + np.median(xs[ys >= ys.max() - 8])
            point = dict(x=round((cx - 279) * k, 1), rise=round((685 - 580 - int(ys.max())) * k, 1))
            # Artist-authored clearance distinguishes a step from depth.
            times, values = zip(*lifts[boot])
            lift = round(float(np.interp(i, times, values)), 1)
            if lift:
                point['lift'] = lift
            contacts[boot] = point
        poses.append(dict(contacts=contacts))
        frames.append(cv2.resize(image[:700 + HEADROOM, left:right],
                                 (round((right-left)*HEIGHT/652), round((700 + HEADROOM)*HEIGHT/652)),
                                 interpolation=cv2.INTER_AREA))
    cap.release()
    return dict(**bake(name, frames, 60, poses, bounds), impact=indices.index(impact))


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
        # Preserve every drawing during the fast extension and recovery.
        # Compress the long preparation and the almost still hold.
        lunge=action("lunge", list(range(10, 45, 2)) + list(range(46, 82, 3))
                     + list(range(82, 96)) + [98, 102, 106, 109, 111, 112] + list(range(113, 143)),
                     216, 1100, dict(rightBoot=[(15, 0), (21, 38), (25, 38), (34, 0), (50, 0), (55, 8), (60, 0)],
                                     leftBoot=[(34, 0), (39, 9), (45, 0), (123, 0), (127, 11), (131, 0)]), 94),
        riposte=action("riposte", list(range(10, 56)) + [58, 62], 180, 920,
                       dict(leftBoot=[(10, 0), (14, 9), (19, 0)],
                            rightBoot=[(19, 0), (24, 28), (30, 14), (35, 0)]), 55)
    )
    (ROOT / "web/src/duelistMotion.json").write_text(json.dumps(data, indent=2) + "\n")
