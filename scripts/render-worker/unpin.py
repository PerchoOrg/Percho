#!/usr/bin/env python3
"""
Map pins out of a photo (phase963.2).

Some aerials on a community's or a city's own site carry a map pin drawn over
them — a red teardrop, a white dot-in-circle — marking a lot or an office.
Woodstock's film showed two (2026-12-11). Owner, on the sample: 「以后检测到针
就用同样的方法修复」.

The tagger finds the pins (`ai_tags.pins`, boxes 0-1000 as
[ymin, xmin, ymax, xmax]); the enhance job calls this on its output file.
Only the pixels under each pin's box are replaced, by LaMa (`big-lama.pt`,
TorchScript), run on a square crop around the pin so a 4k enhanced file is not
fed whole. Everything else in the photo is left as the enhancer made it.

Runs in its own venv — torch is not in `.venv-render`:

    python3.12 -m venv ~/Workspace/Percho/.venv-lama
    ~/Workspace/Percho/.venv-lama/bin/pip install torch opencv-python-headless numpy

The model is torch hub's cache file (`~/.cache/torch/hub/checkpoints/big-lama.pt`,
205 MB), or `PERCHO_LAMA_MODEL`.

CLI (also how the worker calls it), files rewritten in place:

    unpin.py --json '{"pairs": [["/tmp/a.jpg", [[692, 427, 829, 489]]]]}'

Prints one JSON list: the number of pins removed per file.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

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


Rect = tuple[int, int, int, int]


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


def pin_mask(bgr: np.ndarray, rect: tuple[int, int, int, int], inner: tuple[int, int, int, int]) -> np.ndarray:
    """The pin's own shape inside its grown box, as a 0/255 mask of the image.

    A pin is a flat graphic; the photo under it is texture. So the pin is the
    largest smooth patch inside the model's box, its holes (the dot, the ring)
    filled, grown a little for the anti-aliased edge. Filling the whole box
    instead made LaMa paint a ghost tree over Woodstock's roof (2026-12-12).
    Falls back to the whole box when no patch reads as a pin.
    """
    h, w = bgr.shape[:2]
    full = np.zeros((h, w), np.uint8)
    x0, y0, x1, y1 = rect
    ix0, iy0, ix1, iy1 = inner
    grey = cv2.cvtColor(bgr[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32)
    mean = cv2.blur(grey, (7, 7))
    std = np.sqrt(np.maximum(cv2.blur(grey * grey, (7, 7)) - mean * mean, 0))
    flat = (std < 6).astype(np.uint8)
    # Only the model's own box seeds the pin; the growth is for its edge.
    seed = np.zeros_like(flat)
    seed[iy0 - y0:iy1 - y0, ix0 - x0:ix1 - x0] = 1
    count, labels, stats, _ = cv2.connectedComponentsWithStats(flat * seed, 8)
    inner_area = max(1, (ix1 - ix0) * (iy1 - iy0))
    if count > 1:
        best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        area = stats[best, cv2.CC_STAT_AREA]
        if 0.15 * inner_area <= area <= 0.9 * inner_area:
            blob = (labels == best).astype(np.uint8) * 255
            cnts, _ = cv2.findContours(blob, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            filled = np.zeros_like(blob)
            cv2.drawContours(filled, cnts, -1, 255, -1)
            grow = max(9, (max(ix1 - ix0, iy1 - iy0) // 12) * 2 + 1)
            full[y0:y1, x0:x1] = cv2.dilate(filled, np.ones((grow, grow), np.uint8))
            return full
    full[y0:y1, x0:x1] = 255
    return full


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


def unpin(model, path: Path, boxes: list[list[float]]) -> int:
    im = cv2.imread(str(path))
    if im is None:
        raise RuntimeError(f"cannot read {path}")
    h, w = im.shape[:2]
    rects = pin_rects(boxes, w, h)
    for rect, inner in rects:
        cx0, cy0, cx1, cy1 = crop_around(rect, w, h)
        crop = cv2.cvtColor(im[cy0:cy1, cx0:cx1], cv2.COLOR_BGR2RGB)
        mask = pin_mask(im, rect, inner)[cy0:cy1, cx0:cx1]
        scale = min(1.0, WORK / max(crop.shape[:2]))
        if scale < 1:
            size = (round(crop.shape[1] * scale), round(crop.shape[0] * scale))
            small = _lama(
                model,
                cv2.resize(crop, size, interpolation=cv2.INTER_AREA),
                cv2.resize(mask, size, interpolation=cv2.INTER_NEAREST),
            )
            filled = cv2.resize(small, (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_CUBIC)
        else:
            filled = _lama(model, crop, mask)
        filled = cv2.cvtColor(filled, cv2.COLOR_RGB2BGR)
        region = im[cy0:cy1, cx0:cx1]
        region[mask > 0] = filled[mask > 0]
    if rects:
        cv2.imwrite(str(path), im, [cv2.IMWRITE_JPEG_QUALITY, 95])
    return len(rects)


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
