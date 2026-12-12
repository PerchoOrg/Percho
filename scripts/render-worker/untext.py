#!/usr/bin/env python3
"""
Words laid over a photo, taken out of it (phase971).

A school's or a city's site often posts a photo as a news graphic: a headline
across the bottom, a web address, a logo in each corner. Braselton's film
showed West Jackson Middle School that way (2026-12-12). Owner, on the
cleaned one: 「发现有文字主动去除文字」.

The tagger finds the words (`ai_tags.text`, boxes [ymin, xmin, ymax, xmax]
0-1000 on the original); the enhance job calls this on its output file, after
`unpin.py`. Two ways out, chosen by `text_plan`:

- a WIDE box (a headline, a banner, a web address across the frame) is cut
  off: the photo is cropped to the tallest band of rows with no wide box in
  it, when that band keeps at least KEEP_MIN of the height — and words just
  inside the cut (a kicker over the headline) go with it;
- what is left inside the kept band (a logo in a corner, a watermark) is
  painted out by LaMa, the same model and helpers as `unpin.py`, unless it is
  more than PAINT_MAX of the frame — then the words stay and the reason says so.

Runs in `.venv-lama` like `unpin.py`. CLI, files rewritten in place:

    untext.py --json '{"pairs": [["/tmp/a.jpg", [[600, 0, 880, 1000]]]]}'

Prints one JSON list, per file: {"crop": [top, bottom] | null (fractions of
the height kept), "painted": n, "skipped": reason | null}.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from unpin import MODEL, WORK, _lama, crop_around

# A box this wide (of 1000) is a line of words across the frame: cut, not painted.
WIDE = 300
# A crop keeps at least this share of the height, or it is not made.
KEEP_MIN = 450
# Room left between a cut and the words (of 1000) — their shadow, a dark band.
MARGIN = 25
# Words this close to a cut (of 1000) are cut with it.
NEAR = 100
# Painting more than this share of the kept frame makes a smear, not a photo.
PAINT_MAX = 0.12
# A box hugs its letters; their edge and outline sit just outside.
GROW = 12


def _valid(box: list[float]) -> bool:
    if len(box) != 4:
        return False
    ymin, xmin, ymax, xmax = box
    return 0 <= ymin < ymax <= 1000 and 0 <= xmin < xmax <= 1000


def text_plan(boxes: list[list[float]]) -> dict:
    """What to do with a photo's words. PURE.

    Returns {"crop": (top, bottom) on 0-1000 or None, "paint": boxes in the
    kept frame's own 0-1000, "skipped": reason or None}.
    """
    boxes = [[float(v) for v in b] for b in boxes if isinstance(b, list) and _valid([float(v) for v in b])]
    wide = [b for b in boxes if b[3] - b[1] >= WIDE]
    top, bottom = 0.0, 1000.0
    if wide:
        # The rows a wide box covers (with its margin) are out; the tallest
        # run of rows left is the band kept.
        edges = sorted(
            (max(0.0, b[0] - MARGIN), min(1000.0, b[2] + MARGIN)) for b in wide
        )
        best, cursor = (0.0, 0.0), 0.0
        for y0, y1 in edges:
            if y0 - cursor > best[1] - best[0]:
                best = (cursor, y0)
            cursor = max(cursor, y1)
        if 1000.0 - cursor > best[1] - best[0]:
            best = (cursor, 1000.0)
        if best[1] - best[0] >= KEEP_MIN:
            top, bottom = best
            # Words just inside a cut ("LATEST NEWS" over the headline, its
            # rule beneath) go with it rather than be painted.
            for ymin, _, ymax, _ in sorted(boxes, key=lambda b: -b[2]):
                if bottom < 1000 and ymax > bottom - NEAR and ymin - MARGIN - top >= KEEP_MIN:
                    bottom = min(bottom, max(top, ymin - MARGIN))
            for ymin, _, ymax, _ in sorted(boxes, key=lambda b: b[0]):
                if top > 0 and ymin < top + NEAR and bottom - (ymax + MARGIN) >= KEEP_MIN:
                    top = max(top, min(bottom, ymax + MARGIN))
    cropped = (top, bottom) != (0.0, 1000.0)
    span = bottom - top
    paint = []
    for ymin, xmin, ymax, xmax in boxes:
        if ymax <= top or ymin >= bottom:
            continue
        y0 = (max(ymin, top) - top) / span * 1000
        y1 = (min(ymax, bottom) - top) / span * 1000
        paint.append([round(y0, 1), xmin, round(y1, 1), xmax])
    area = sum((b[2] - b[0]) * (b[3] - b[1]) for b in paint) / 1_000_000
    skipped = None
    if area > PAINT_MAX:
        skipped = f"words cover {area:.0%} of the frame — too much to paint"
        paint = []
    return {"crop": (top, bottom) if cropped else None, "paint": paint, "skipped": skipped}


def untext(model, path: Path, boxes: list[list[float]]) -> dict:
    plan = text_plan(boxes)
    im = cv2.imread(str(path))
    if im is None:
        raise RuntimeError(f"cannot read {path}")
    if plan["crop"]:
        top, bottom = plan["crop"]
        h = im.shape[0]
        im = im[int(top / 1000 * h): int(bottom / 1000 * h)].copy()
    h, w = im.shape[:2]
    for ymin, xmin, ymax, xmax in plan["paint"]:
        x0 = max(0, int(xmin / 1000 * w) - GROW)
        y0 = max(0, int(ymin / 1000 * h) - GROW)
        x1 = min(w, int(xmax / 1000 * w) + GROW)
        y1 = min(h, int(ymax / 1000 * h) + GROW)
        mask = np.zeros((h, w), np.uint8)
        mask[y0:y1, x0:x1] = 255
        cx0, cy0, cx1, cy1 = crop_around((x0, y0, x1, y1), w, h)
        crop = cv2.cvtColor(im[cy0:cy1, cx0:cx1], cv2.COLOR_BGR2RGB)
        m = mask[cy0:cy1, cx0:cx1]
        scale = min(1.0, WORK / max(crop.shape[:2]))
        size = (round(crop.shape[1] * scale), round(crop.shape[0] * scale))
        small = _lama(
            model,
            cv2.resize(crop, size, interpolation=cv2.INTER_AREA),
            cv2.resize(m, size, interpolation=cv2.INTER_NEAREST),
        )
        filled = cv2.cvtColor(
            cv2.resize(small, (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_CUBIC),
            cv2.COLOR_RGB2BGR,
        )
        region = im[cy0:cy1, cx0:cx1]
        region[m > 0] = filled[m > 0]
    if plan["crop"] or plan["paint"]:
        cv2.imwrite(str(path), im, [cv2.IMWRITE_JPEG_QUALITY, 95])
    crop = plan["crop"]
    return {
        "crop": [round(crop[0] / 1000, 4), round(crop[1] / 1000, 4)] if crop else None,
        "painted": len(plan["paint"]),
        "skipped": plan["skipped"],
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    args = ap.parse_args()
    pairs = json.loads(args.json)["pairs"]
    import torch

    model = torch.jit.load(str(MODEL), map_location="cpu").eval()
    print(json.dumps([untext(model, Path(p), boxes) for p, boxes in pairs]))


if __name__ == "__main__":
    main()
