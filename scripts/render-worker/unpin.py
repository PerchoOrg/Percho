#!/usr/bin/env python3
"""
Map pins out of a photo (phase963.2).

Some aerials on a community's or a city's own site carry a map pin drawn over
them — a red teardrop, a white dot-in-circle — marking a lot or an office.
Woodstock's film showed two (2026-12-11). Owner, on the sample: 「以后检测到针
就用同样的方法修复」.

The tagger finds the pins (`ai_tags.pins`, boxes 0-1000 as
[ymin, xmin, ymax, xmax]); the enhance job calls this on its output file.
Only the pin's own pixels are replaced, by LaMa (`big-lama.pt`, TorchScript),
run on a square crop around the pin so a 4k enhanced file is not fed whole.
Everything else in the photo is left as the enhancer made it.

The box is only near the pin: its point often hangs out below, an arrow runs
out at the side, a ring lies under it. So the pin is found by its COLOUR, one
the photo around it does not have, and followed out of the box. What is left
of it is measured afterwards: until phase1576 the largest smooth patch in the
box was taken for the pin, and 17 of the 87 pictures on show said to be clean
still had one, or its point, or its ring.

Runs in its own venv — torch is not in `.venv-render`:

    python3.12 -m venv ~/Workspace/Percho/.venv-lama
    ~/Workspace/Percho/.venv-lama/bin/pip install torch opencv-python-headless numpy

The model is torch hub's cache file (`~/.cache/torch/hub/checkpoints/big-lama.pt`,
205 MB), or `PERCHO_LAMA_MODEL`.

CLI (also how the worker calls it), files rewritten in place:

    unpin.py --json '{"pairs": [["/tmp/a.jpg", [[692, 427, 829, 489]]]]}'

Prints one JSON list: per file, the number of pins that are gone.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import NamedTuple

import cv2
import numpy as np

MODEL = Path(
    os.environ.get("PERCHO_LAMA_MODEL")
    or Path.home() / ".cache/torch/hub/checkpoints/big-lama.pt"
)
# A model box hugs the pin; its shadow and anti-aliased edge sit just outside.
GROW = 0.25
# LaMa fills best with context around the hole: the crop is this many times
# the pin's size, at least MIN_CROP px, and is worked on at most WORK px.
CONTEXT = 4
MIN_CROP = 512
WORK = 1024
# A drawn colour: at least this share of the box, and at most this much of it
# as common around the box as inside.
DRAWN_SHARE = 0.05
DRAWN_OUTSIDE = 0.2
# A bright colour with next to none of it around is followed out of the box, as
# far as REACH times the box's longer side: a pin's point, an arrow, a ring.
# White, brown and grey are a house's and a lawn's too, and are held close.
BRIGHT_CHROMA = 30.0
BRIGHT_OUTSIDE = 0.05
NEAR, REACH = 20.0, 1.0
CLOSE_NEAR, CLOSE_REACH = 12.0, 0.2
# A roof or a drive under a white pin is hardly elsewhere either. The pin's own
# white is the smooth patch in the box: at least this much of it.
CLOSE_FLAT = 0.3
# The mask reaches this far past the pin (a third of its size, within these)
# for its shadow and a see-through ring; more of it blurs the houses around.
GROW_MIN, GROW_MAX = 11, 35
# Up to this many pixels the whole box goes too: the shadow of so small a pin
# is as large as the pin, and a hole of this size fills well.
SMALL = 64
# More of the pin than this left, and it is not gone: of its bright colours,
# or, of a pin with none, of its pixels that look as they did (a white pin over
# a white house leaves a few that should).
BRIGHT_LEFT = 0.03
CLOSE_LEFT = 0.15


Rect = tuple[int, int, int, int]


class Drawn(NamedTuple):
    """A colour of the pin (Lab), how far a pixel may be from it and still be
    it, and how far out of the box it is followed (times the longer side)."""

    colour: np.ndarray
    near: float
    reach: float


def pin_rects(boxes: list[list[float]], w: int, h: int) -> list[tuple[Rect, Rect]]:
    """Pixel rectangles (x0, y0, x1, y1) of the model's 0-1000 boxes: each as
    grown, and as the model gave it. PURE."""
    rects = []
    for box in boxes:
        if len(box) != 4:
            continue
        ymin, xmin, ymax, xmax = (float(v) for v in box)
        if not (0 <= ymin < ymax <= 1000 and 0 <= xmin < xmax <= 1000):
            continue
        x0, x1 = xmin / 1000 * w, xmax / 1000 * w
        y0, y1 = ymin / 1000 * h, ymax / 1000 * h
        gx, gy = (x1 - x0) * GROW + 4, (y1 - y0) * GROW + 4
        rects.append((
            (
                max(0, int(x0 - gx)), max(0, int(y0 - gy)),
                min(w, int(x1 + gx + 1)), min(h, int(y1 + gy + 1)),
            ),
            (int(x0), int(y0), min(w, int(x1 + 1)), min(h, int(y1 + 1))),
        ))
    return rects


def _lab(bgr: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(bgr.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)


def _grown(rect: Rect, by: int, w: int, h: int) -> Rect:
    x0, y0, x1, y1 = rect
    return max(0, x0 - by), max(0, y0 - by), min(w, x1 + by), min(h, y1 + by)


def drawn_colours(bgr: np.ndarray, rect: Rect, inner: Rect) -> list[Drawn]:
    """The colours that are in the pin's box and hardly anywhere around it:
    what was drawn on, not photographed. Empty when none is."""
    h, w = bgr.shape[:2]
    x0, y0, x1, y1 = inner
    size = max(x1 - x0, y1 - y0)
    wx0, wy0, wx1, wy1 = _grown(inner, int(size * REACH), w, h)
    lab = _lab(bgr[wy0:wy1, wx0:wx1])
    inside = np.zeros(lab.shape[:2], bool)
    inside[y0 - wy0:y1 - wy0, x0 - wx0:x1 - wx0] = True
    # The point of a pin and the ring under it hang out of the box: the photo
    # around it starts a little further off.
    near = np.zeros_like(inside)
    nx0, ny0, nx1, ny1 = _grown(inner, int(size * 0.35), w, h)
    near[ny0 - wy0:ny1 - wy0, nx0 - wx0:nx1 - wx0] = True
    box, around = lab[inside], lab[~near]
    flat = lab[flat_patch(bgr, rect, inner)[wy0:wy1, wx0:wx1] > 0]
    if len(box) < 60 or len(around) < 60:
        return []
    cv2.setRNGSeed(1)
    _, labels, centres = cv2.kmeans(
        box.astype(np.float32), min(7, len(box) // 20), None,
        (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 3, cv2.KMEANS_PP_CENTERS,
    )

    def share(pixels: np.ndarray, colour: np.ndarray, near_: float) -> float:
        return float((np.linalg.norm(pixels - colour, axis=1) < near_).mean())

    def rare(colour: np.ndarray, near_: float, most: float) -> bool:
        return share(around, colour, near_) <= most * share(box, colour, near_)

    drawn = []
    for k, c in enumerate(centres):
        if float((labels == k).mean()) < DRAWN_SHARE:
            continue
        if np.hypot(c[1], c[2]) >= BRIGHT_CHROMA and rare(c, NEAR, BRIGHT_OUTSIDE):
            drawn.append(Drawn(c, NEAR, REACH))
        elif rare(c, CLOSE_NEAR, DRAWN_OUTSIDE) and (
            not len(flat) or share(flat, c, CLOSE_NEAR) >= CLOSE_FLAT
        ):
            drawn.append(Drawn(c, CLOSE_NEAR, CLOSE_REACH))
    return drawn


def drawn_pixels(bgr: np.ndarray, inner: Rect, colours: list[Drawn]) -> np.ndarray:
    """The pixels of the pin, as a 0/255 mask of the image: those of a drawn
    colour that hang together with the ones in its box."""
    h, w = bgr.shape[:2]
    full = np.zeros((h, w), np.uint8)
    if not colours:
        return full
    x0, y0, x1, y1 = inner
    size = max(x1 - x0, y1 - y0)
    wx0, wy0, wx1, wy1 = _grown(inner, int(size * REACH), w, h)
    lab = _lab(bgr[wy0:wy1, wx0:wx1])
    is_pin = np.zeros(lab.shape[:2], np.uint8)
    for c in colours:
        within = np.zeros_like(is_pin)
        rx0, ry0, rx1, ry1 = _grown(inner, int(size * c.reach), w, h)
        within[ry0 - wy0:ry1 - wy0, rx0 - wx0:rx1 - wx0] = 1
        is_pin |= (np.linalg.norm(lab - c.colour, axis=2) < c.near).astype(np.uint8) & within
    # Pieces of one drawing stand close: a dashed arrow's strokes, a pin and
    # the ring under it.
    gap = max(3, size // 9) | 1
    joined = cv2.dilate(is_pin, np.ones((gap, gap), np.uint8))
    count, labels = cv2.connectedComponents(joined, connectivity=8)
    core = is_pin[y0 - wy0:y1 - wy0, x0 - wx0:x1 - wx0] > 0
    in_box = labels[y0 - wy0:y1 - wy0, x0 - wx0:x1 - wx0][core]
    if not len(in_box):
        return full
    votes = np.bincount(in_box, minlength=count)
    votes[0] = 0
    keep = np.flatnonzero(votes >= 0.15 * votes.max())
    full[wy0:wy1, wx0:wx1] = (np.isin(labels, keep) & (is_pin > 0)).astype(np.uint8) * 255
    return full


def flat_patch(bgr: np.ndarray, rect: Rect, inner: Rect) -> np.ndarray:
    """The largest smooth patch inside the model's box, as a 0/255 mask of the
    image: a pin is a flat graphic, the photo under it is texture. It has the
    shades a drawn colour alone leaves out. Empty when no patch reads as one."""
    full = np.zeros(bgr.shape[:2], np.uint8)
    x0, y0, x1, y1 = rect
    ix0, iy0, ix1, iy1 = inner
    grey = cv2.cvtColor(bgr[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32)
    mean = cv2.blur(grey, (7, 7))
    std = np.sqrt(np.maximum(cv2.blur(grey * grey, (7, 7)) - mean * mean, 0))
    seed = np.zeros(grey.shape, np.uint8)
    seed[iy0 - y0:iy1 - y0, ix0 - x0:ix1 - x0] = 1
    count, labels, stats, _ = cv2.connectedComponentsWithStats((std < 6).astype(np.uint8) * seed, 8)
    if count > 1:
        best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        share = stats[best, cv2.CC_STAT_AREA] / max(1, (ix1 - ix0) * (iy1 - iy0))
        if 0.15 <= share <= 0.9:
            full[y0:y1, x0:x1] = (labels == best).astype(np.uint8) * 255
    return full


def pin_mask(bgr: np.ndarray, rect: Rect, inner: Rect, colours: list[Drawn]) -> np.ndarray:
    """What LaMa is to paint over, as a 0/255 mask of the image: the pin's own
    pixels with its holes (the dot, the house) filled, grown for its edge.

    Filling the whole box instead made LaMa paint a ghost tree over
    Woodstock's roof (2026-12-12); it is what is left when no colour in the
    box is a drawn one.
    """
    h, w = bgr.shape[:2]
    x0, y0, x1, y1 = inner
    size = max(x1 - x0, y1 - y0)
    drawn = drawn_pixels(bgr, inner, colours)
    patch = flat_patch(bgr, rect, inner)
    # A smooth patch that is not where the drawn colour is is a roof.
    both = int(((drawn > 0) & (patch > 0)).sum())
    if both >= 0.5 * int((patch > 0).sum()) or not drawn.any():
        drawn = cv2.bitwise_or(drawn, patch)
    if int((drawn > 0).sum()) < 0.04 * max(1, (x1 - x0) * (y1 - y0)):
        full = np.zeros((h, w), np.uint8)
        full[rect[1]:rect[3], rect[0]:rect[2]] = 255
        return full
    solid = cv2.morphologyEx(drawn, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    outlines, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for line in outlines:
        filled = np.zeros((h, w), np.uint8)
        cv2.drawContours(filled, [line], -1, 255, -1)
        # A circle drawn round a house is a thin line round a lot of photo:
        # only the line goes.
        if int(((drawn > 0) & (filled > 0)).sum()) >= 0.3 * cv2.contourArea(line):
            solid = cv2.bitwise_or(solid, filled)
    grow = min(GROW_MAX, max(GROW_MIN, size // 3 | 1))
    mask = cv2.dilate(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
    if size <= SMALL:
        mask[rect[1]:rect[3], rect[0]:rect[2]] = 255
    return mask


def crop_around(rect: Rect, w: int, h: int) -> Rect:
    """A square-ish window around a pin, inside the image. PURE."""
    x0, y0, x1, y1 = rect
    side = max(MIN_CROP, CONTEXT * max(x1 - x0, y1 - y0))
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    sw, sh = min(side, w), min(side, h)
    left = min(max(0, cx - sw // 2), w - sw)
    top = min(max(0, cy - sh // 2), h - sh)
    return left, top, left + sw, top + sh


def _lama(model, rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    import torch

    h, w = rgb.shape[:2]
    ph, pw = (h + 7) // 8 * 8, (w + 7) // 8 * 8
    img = np.pad(rgb, ((0, ph - h), (0, pw - w), (0, 0)), mode="reflect")
    msk = np.pad(mask, ((0, ph - h), (0, pw - w)), mode="reflect")
    t = torch.from_numpy(img).permute(2, 0, 1)[None].float() / 255
    m = (torch.from_numpy(msk)[None, None].float() > 0).float()
    with torch.no_grad():
        out = model(t, m)
    return (out[0].permute(1, 2, 0).numpy() * 255).clip(0, 255).astype(np.uint8)[:h, :w]


def paint_over(model, im: np.ndarray, mask: np.ndarray, rect: Rect) -> None:
    """LaMa's fill of `mask`, put into the image in place."""
    h, w = im.shape[:2]
    ys, xs = np.nonzero(mask)
    around = (
        min(rect[0], int(xs.min())), min(rect[1], int(ys.min())),
        max(rect[2], int(xs.max()) + 1), max(rect[3], int(ys.max()) + 1),
    )
    cx0, cy0, cx1, cy1 = crop_around(around, w, h)
    crop = cv2.cvtColor(im[cy0:cy1, cx0:cx1], cv2.COLOR_BGR2RGB)
    hole = mask[cy0:cy1, cx0:cx1]
    scale = min(1.0, WORK / max(crop.shape[:2]))
    if scale < 1:
        size = (round(crop.shape[1] * scale), round(crop.shape[0] * scale))
        small = _lama(
            model,
            cv2.resize(crop, size, interpolation=cv2.INTER_AREA),
            cv2.resize(hole, size, interpolation=cv2.INTER_NEAREST),
        )
        filled = cv2.resize(small, (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_CUBIC)
    else:
        filled = _lama(model, crop, hole)
    filled = cv2.cvtColor(filled, cv2.COLOR_RGB2BGR)
    region = im[cy0:cy1, cx0:cx1]
    region[hole > 0] = filled[hole > 0]


def pin_left(before: np.ndarray, after: np.ndarray, inner: Rect, colours: list[Drawn]) -> bool:
    """Whether some of the pin still shows in the painted image."""
    h, w = before.shape[:2]
    x0, y0, x1, y1 = inner
    wx0, wy0, wx1, wy1 = _grown(inner, int(max(x1 - x0, y1 - y0) * REACH), w, h)
    pin = drawn_pixels(before, inner, colours)[wy0:wy1, wx0:wx1] > 0
    was, now = _lab(before[wy0:wy1, wx0:wx1])[pin], _lab(after[wy0:wy1, wx0:wx1])[pin]
    if not len(was):
        return False
    bright = [c for c in colours if c.reach == REACH]
    if not bright:
        return float((np.linalg.norm(was - now, axis=1) < CLOSE_NEAR).mean()) > CLOSE_LEFT

    def is_bright(lab: np.ndarray) -> np.ndarray:
        return np.any([np.linalg.norm(lab - c.colour, axis=1) < c.near for c in bright], axis=0)

    then = is_bright(was)
    return float((then & is_bright(now)).sum()) > BRIGHT_LEFT * max(1, int(then.sum()))


def unpin(model, path: Path, boxes: list[list[float]]) -> int:
    im = cv2.imread(str(path))
    if im is None:
        raise RuntimeError(f"cannot read {path}")
    h, w = im.shape[:2]
    rects = pin_rects(boxes, w, h)
    gone = 0
    for rect, inner in rects:
        before = im.copy()
        colours = drawn_colours(im, rect, inner)
        mask = pin_mask(im, rect, inner, colours)
        paint_over(model, im, mask, rect)
        if pin_left(before, im, inner, colours):
            # Once more, over all of the box.
            mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
            mask[rect[1]:rect[3], rect[0]:rect[2]] = 255
            paint_over(model, im, mask, rect)
        gone += int(not pin_left(before, im, inner, colours))
    if rects:
        cv2.imwrite(str(path), im, [cv2.IMWRITE_JPEG_QUALITY, 95])
    return gone


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    args = ap.parse_args()
    pairs = json.loads(args.json)["pairs"]
    import torch

    model = torch.jit.load(str(MODEL), map_location="cpu").eval()
    print(json.dumps([unpin(model, Path(p), boxes) for p, boxes in pairs]))


if __name__ == "__main__":
    main()
