"""City-film callouts — one fact, drawn over the picture it belongs to.

Its own module for the same reason `xfade.py` is: `worker.py` cannot be
imported by a test without a full environment, and this is drawing, not I/O.

Why it exists (phase326). The city film's second cut put its figures on frames
of their own — a title, a timeline, a bar chart, each over a blurred photo —
and the owner's verdict was "前半部分感觉在罗列数字 不生动 像ppt". The figures
were the subject. Here they are a caption: the picture stays sharp and full
screen, and a figure arrives over it once the crossfade has finished, says one
thing, and leaves with the clip.

The callout SPECS are written by the web side from `cities.profile`
(`apps/web/lib/cities/film.ts`, schema in `lib/zod/city-profile.ts`); this file
only draws what it is handed. Three kinds:

  stat  — one figure, what it measures, who says so.
  count — a figure that changed: it counts up beside a small line chart.
  list  — a line's figures in one block, a row each: it arrives once and stays
          while the line's pictures change behind it (`_list_block`).
  mark  — a place's name, where it lies, or a few words: small, and it fades in
          where it stands (`_mark_block`).
  compare — two places and a figure each, set side by side, arriving whole and
          once (`_compare_block`).

A place NAME is not drawn here: the phone draws it in the card's place pill,
as it does for every community film (phase329; phase174 took community labels
out of the pixels for the same reason).

WHERE a figure goes is decided by the phone, not by the picture. The film plays
full-frame on the card, which draws its place pill and sound/save control
across the top 8% and its eyebrow, name, Explore link and progress bar from
about 84% down. A figure block ends at `FIGURE_BOTTOM`, inside the band that is
always the film's own.

Drawn with Pillow because this worker's ffmpeg has no drawtext (phase66.1).
`draw_callout` takes the time since the clip started, so one function gives
both the build-up and the frame that is then held.
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
#: Nothing is drawn until the crossfade into the clip (0.5s) has finished.
ARRIVE_S = 0.55
#: How long one element takes to fade and rise in.
ELEMENT_S = 0.45
#: A counter runs this long at most, and never past the clip it is on.
COUNT_MAX_S = 2.6
COUNT_MIN_S = 1.2
#: What a counter leaves of its clip: its arrival before, a held result after.
COUNT_REST_S = 2.4
#: A mark fades in where it stands: nothing rises, nothing grows.
FADE_S = 0.3
#: The arrow of a mark, by where the place lies from the middle of its area: north is up.
BEARINGS = {"n": 90, "ne": 45, "e": 0, "se": -45, "s": -90, "sw": -135, "w": 180, "nw": 135}
SOFT = (225, 228, 229)
ARROW = (228, 187, 121)
# Between two rows of a list that arrive on the same clip.
ROW_APART_S = 0.9

#: Above the card's own text (eyebrow and name from ~85% down), low enough to
#: leave the picture's subject in view. It was 0.69 after "不要和底部的city名字
#: 重合 向上移动" (2026-11-15), and 0.67 for a day in phase581; the owner, seeing
#: Buford's re-cut: 「这个数字稍微靠下一点不要完全遮住画面」 (phase590). A card
#: capped by a short screen crops the film's top and bottom, which brings a
#: figure nearer the name: at 0.77 a 480 pt card still has about 17 pt between.
FIGURE_BOTTOM = 0.77
#: Nothing starts left of this: the margin of the words on the card's own foot.
#: It was 0.26 from phase581 to phase1410, clear of a city card's named parts
#: down its left edge, which put a figure in the middle of the picture (owner
#: 2026-12-28: 「在左侧分几个部分，字幕就会在视频的中间遮挡画面，这样不好」).
LEFT_EDGE = 0.085
#: Nor reaches past this: half the frame's width, so a long figure is set
#: smaller — less of the picture under it (phase590) — and well clear of Explore
#: and the deck, round buttons at the card's lower right from about 78% across.
RIGHT_EDGE = 0.585
#: A figure's label and its source run further than the figure itself: they sit
#: above the round buttons, not beside them, and broken at half the frame a
#: label of three words took two rows with the right of the picture empty
#: (owner 2026-12-28: 「第二行可以多放几个单词 不要急着换行 右边还有空位」).
LABEL_RIGHT = 0.76

WHITE = (255, 255, 255)
AMBER = (240, 169, 75)  # `accentOnCard` in apps/mobile/theme/tokens.ts
WASH = (20, 15, 10)

SANS_CANDIDATES = (
    "/System/Library/Fonts/SFNS.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
)
SERIF = Path(__file__).resolve().parents[2] / "apps/mobile/assets/fonts/DMSerifDisplay-Regular.ttf"


def _sans(size: int, weight: str = "Regular") -> ImageFont.FreeTypeFont:
    path = next((p for p in SANS_CANDIDATES if Path(p).exists()), None)
    if path is None:
        return ImageFont.load_default(size)
    font = ImageFont.truetype(path, size)
    try:
        font.set_variation_by_name(weight)
    except (OSError, ValueError, AttributeError):
        pass  # not a variable font — it is whatever weight the file is
    return font


def _serif(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(SERIF), size) if SERIF.exists() else _sans(size, "Bold")


_PROBE = ImageDraw.Draw(Image.new("L", (8, 8)))


def _fit(text: str, make, size: int, max_w: float, floor: int) -> ImageFont.FreeTypeFont:
    """The largest font at or under `size` whose `text` fits `max_w`."""
    while size > floor:
        font = make(size)
        if _PROBE.textlength(text, font=font) <= max_w:
            return font
        size -= 4
    return make(floor)


def _wrap(text: str, font: ImageFont.FreeTypeFont, max_w: float, max_lines: int) -> list[str]:
    lines: list[str] = []
    line = ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if _PROBE.textlength(trial, font=font) <= max_w or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        last = lines[-1].rstrip(" ,;:—-·")
        # The mark has a width too: give up words until the line holds it.
        while " " in last and _PROBE.textlength(last + "…", font=font) > max_w:
            last = last.rsplit(" ", 1)[0].rstrip(" ,;:—-·")
        lines[-1] = last + "…"
    return lines


def _ease(t: float) -> float:
    """Ease-out cubic, clamped."""
    t = min(1.0, max(0.0, t))
    return 1 - (1 - t) ** 3


def _appear(t: float, delay: float = 0.0) -> float:
    """How far in an element is at clip time `t`, 0..1."""
    return _ease((t - ARRIVE_S - delay) / ELEMENT_S)


class _Canvas:
    """A transparent frame that elements are stamped onto with their own alpha."""

    def __init__(self, w: int, h: int) -> None:
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    def stamp(self, draw_fn, a: float, rise: int = 22, on_layer: bool = False) -> None:
        """Draw one element; it fades in and rises `rise` px as `a` goes 0→1.

        `on_layer` hands `draw_fn` the layer itself rather than a draw on it,
        for an element composited from its own supersampled patch.
        """
        if a <= 0:
            return
        layer = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        draw_fn(layer if on_layer else ImageDraw.Draw(layer))
        if a < 1:
            layer.putalpha(layer.getchannel("A").point(lambda v: round(v * a)))
            shifted = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            shifted.paste(layer, (0, round(rise * (1 - a))))
            layer = shifted
        self.img = Image.alpha_composite(self.img, layer)


def _tracked(d: ImageDraw.ImageDraw, xy, text: str, font, fill, track: float) -> None:
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + track


def _tracked_width(text: str, font, track: float) -> float:
    return sum(_PROBE.textlength(ch, font=font) + track for ch in text) - track


# The count chart's line is a monotone cubic through its points, drawn at
# SUPERSAMPLE x and scaled down so its edge is antialiased. PIL draws a polyline
# with no antialiasing and a visible corner at every point, which the owner
# called out (2026-11-21: "画的线不平滑 不好看"). Monotone (Fritsch–Carlson) so
# a series that only rose is never drawn dipping between two censuses.
SUPERSAMPLE = 4
CURVE_STEPS = 16


def monotone_curve(pts: list[tuple[float, float]], steps: int = CURVE_STEPS) -> list[tuple[float, float]]:
    """Samples along a monotone cubic through `pts`, evenly spaced in x; `steps` per gap."""
    n = len(pts)
    if n < 2:
        return list(pts)
    ys = [p[1] for p in pts]
    d = [ys[i + 1] - ys[i] for i in range(n - 1)]
    m = [d[0]] + [0.0 if d[i - 1] * d[i] <= 0 else (d[i - 1] + d[i]) / 2 for i in range(1, n - 1)] + [d[-1]]
    for i in range(n - 1):
        if d[i] == 0:
            m[i] = m[i + 1] = 0.0
            continue
        a, b = m[i] / d[i], m[i + 1] / d[i]
        if a * a + b * b > 9:
            t = 3 / math.sqrt(a * a + b * b)
            m[i], m[i + 1] = t * a * d[i], t * b * d[i]
    out = [pts[0]]
    for i in range(n - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        for k in range(1, steps + 1):
            t = k / steps
            h00, h10 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t
            h01, h11 = -2 * t**3 + 3 * t**2, t**3 - t**2
            out.append((x0 + (x1 - x0) * t, h00 * y0 + h10 * m[i] + h01 * y1 + h11 * m[i + 1]))
    return out


def curve_prefix(curve: list[tuple[float, float]], reach: float, steps: int = CURVE_STEPS) -> list[tuple[float, float]]:
    """The part of `curve` drawn so far, `reach` measured in gaps between points (0..n-1)."""
    if reach <= 0 or len(curve) < 2:
        return curve[:1]
    pos = min(reach * steps, len(curve) - 1)
    whole = int(pos)
    drawn = curve[: whole + 1]
    f = pos - whole
    if f > 0 and whole + 1 < len(curve):
        (ax, ay), (bx, by) = curve[whole], curve[whole + 1]
        drawn.append((ax + (bx - ax) * f, ay + (by - ay) * f))
    return drawn


def count_seconds(clip_seconds: float) -> float:
    """How long a counter runs on a clip of this length."""
    return min(COUNT_MAX_S, max(COUNT_MIN_S, clip_seconds - COUNT_REST_S))


def count_progress(t: float, clip_seconds: float) -> float:
    """How far a counter has run at clip time `t`, 0..1 — slow, fast, slow."""
    p = min(1.0, max(0.0, (t - ARRIVE_S - 0.3) / count_seconds(clip_seconds)))
    return 0.5 - math.cos(math.pi * p) / 2


def anim_seconds(callout: dict[str, Any], clip_seconds: float) -> float:
    """When the callout has finished arriving; the frame after this is held."""
    if callout.get("type") == "count":
        return ARRIVE_S + 0.3 + count_seconds(clip_seconds) + 0.1
    if callout.get("type") in ("mark", "compare"):
        # Held from the clip before: its one frame is the whole of it.
        return 0.0 if callout.get("held") else ARRIVE_S + FADE_S + 0.1
    if callout.get("type") == "list":
        coming = int(callout.get("to", 0)) - int(callout.get("up", 0))
        return ARRIVE_S + 0.4 + ELEMENT_S + 0.1 + ROW_APART_S * max(0, coming - 1)
    return ARRIVE_S + 0.4 + ELEMENT_S + 0.1


def _scrim(c: _Canvas, a: float) -> None:
    """Darken the lower part of the picture so white type reads on any photo."""
    if a <= 0:
        return
    w, h = c.w, c.h
    column = Image.new("L", (1, h))
    for row in range(h):
        k = _ease((row / h - 0.30) / 0.42)
        column.putpixel((0, row), round(255 * 0.62 * k * a))
    layer = Image.new("RGBA", (w, h), WASH + (0,))
    layer.putalpha(column.resize((w, h)))
    c.img = Image.alpha_composite(c.img, layer)


def _figure_block(c: _Canvas, callout: dict[str, Any], t: float) -> None:
    """`stat`: a large figure, a rule, a label and a source."""
    w, h = c.w, c.h
    mx = round(w * LEFT_EDGE)
    inner = round(w * RIGHT_EDGE) - mx
    big = str(callout.get("big", ""))
    bfont = _fit(big, _serif, round(w * 0.165), inner, round(w * 0.033))
    lfont = _sans(round(w * 0.043), "Semibold")
    wide = round(w * LABEL_RIGHT) - mx
    lines = _wrap(str(callout.get("label", "")), lfont, wide, 2)
    source = str(callout.get("source") or "")
    # A credit is set smaller before it is cut (phase590: the block is narrower).
    sfont = _fit(source, lambda px: _sans(px, "Regular"), round(w * 0.027), wide, round(w * 0.019))

    rule_gap, rule_h = round(w * 0.022), max(4, round(w * 0.006))
    label_h = round(len(lines) * lfont.size * 1.28)
    source_h = round(sfont.size * 1.9) if source else 0
    total = round(bfont.size * 1.12) + rule_gap + rule_h + rule_gap + label_h + source_h
    y = round(h * FIGURE_BOTTOM) - total

    _scrim(c, _appear(t))
    c.stamp(lambda d: d.text((mx, y), big, font=bfont, fill=WHITE + (255,)), _appear(t))
    y_rule = y + round(bfont.size * 1.12) + rule_gap
    grow = _appear(t, 0.14)
    c.stamp(
        lambda d: d.rounded_rectangle(
            (mx, y_rule, mx + max(rule_h, round(w * 0.13 * grow)), y_rule + rule_h),
            radius=rule_h // 2, fill=AMBER + (255,),
        ),
        1.0 if grow > 0 else 0.0, rise=0,
    )
    y_label = y_rule + rule_h + rule_gap

    def label_fn(d):
        for i, line in enumerate(lines):
            d.text((mx, y_label + i * lfont.size * 1.28), line, font=lfont, fill=WHITE + (245,))

    c.stamp(label_fn, _appear(t, 0.22))
    if source:
        y_source = y_label + label_h + round(sfont.size * 0.5)
        c.stamp(lambda d: d.text((mx, y_source), _wrap(source, sfont, wide, 1)[0], font=sfont,
                                 fill=WHITE + (180,)), _appear(t, 0.36), rise=0)


def _list_block(c: _Canvas, callout: dict[str, Any], t: float) -> None:
    """`list`: a heading, a row a figure, a source — one block for a whole line.

    The owner, on a film that put a figure on every photograph: 「我说的是数字卡片
    每个照片都蹦出来一个」 (2026-12-28). A line's figures are one block that is
    drawn over each of the line's clips: the rows before `up` were up when this
    clip began and are drawn from its first frame, so the block stands still
    through the crossfade; the rows from `up` to `to` arrive on this clip, as
    they are said; the rows after are still to come and leave their room empty.
    `up` 0 is the clip the block itself arrives on.
    """
    w, h = c.w, c.h
    mx = round(w * LEFT_EDGE)
    wide = round(w * LABEL_RIGHT) - mx
    rows = [(str(r.get("big", "")), str(r.get("label", ""))) for r in callout.get("rows") or []]
    if not rows:
        return
    up = max(0, min(len(rows), int(callout.get("up", 0))))
    to = max(up, min(len(rows), int(callout.get("to", len(rows)))))
    heading = str(callout.get("heading") or "")
    source = str(callout.get("source") or "")

    gap = round(w * 0.03)
    widest = max(rows, key=lambda r: len(r[0]))[0]
    bfont = _fit(widest, _serif, round(w * 0.092), round(w * 0.34), round(w * 0.05))
    big_w = max(_PROBE.textlength(big, font=bfont) for big, _ in rows)
    beside = wide - big_w - gap
    longest = max((label for _, label in rows), key=len)
    # A label stands beside its figure where every one has room there, a little smaller if it
    # must be, and under it where one has not.
    lfont = _fit(longest, lambda px: _sans(px, "Semibold"), round(w * 0.043), beside, round(w * 0.036))
    stacked = any(_PROBE.textlength(label, font=lfont) > beside for _, label in rows)
    if stacked:
        lfont = _sans(round(w * 0.036), "Semibold")
    big_h = round(bfont.size * 1.18)

    hfont = _sans(round(w * 0.040), "Semibold")
    head = _wrap(heading, hfont, wide, 2) if heading else []
    head_h = round(len(head) * hfont.size * 1.28)
    # A line's figures may have two publishers: their names take a second row before they are set small.
    sfont = _sans(round(w * 0.025), "Regular")
    credit = _wrap(source, sfont, wide, 2) if source else []
    source_h = round(sfont.size * (0.6 + 1.3 * len(credit)))
    rule_gap, rule_h = round(w * 0.02), max(4, round(w * 0.006))

    def laid(most: int):
        """Each row's label in rows of words, each row's height, and where the block begins."""
        words = [_wrap(label, lfont, wide, most) if stacked else [label] for _, label in rows]
        tall = [big_h + (round(lfont.size * (0.4 + 1.3 * len(ws))) if stacked else 0) for ws in words]
        top = round(h * FIGURE_BOTTOM) - (
            head_h + (rule_gap if head else 0) + rule_h + rule_gap + sum(tall) + source_h
        )
        return words, tall, top

    # A long label takes a second row of words, unless the block would then cover the picture.
    words, tall, y = laid(2)
    if y < h * 0.33:
        words, tall, y = laid(1)

    # What was up before this clip is there from its first frame.
    was = up > 0
    frame = (lambda delay=0.0: 1.0) if was else (lambda delay=0.0: _appear(t, delay))
    _scrim(c, frame())

    def head_fn(d):
        for i, line in enumerate(head):
            d.text((mx, y + i * hfont.size * 1.28), line, font=hfont, fill=WHITE + (245,))

    if head:
        c.stamp(head_fn, frame())
    y_rule = y + head_h + (rule_gap if head else 0)
    grow = frame(0.14)
    c.stamp(
        lambda d: d.rounded_rectangle(
            (mx, y_rule, mx + max(rule_h, round(w * 0.13 * grow)), y_rule + rule_h),
            radius=rule_h // 2, fill=AMBER + (255,),
        ),
        1.0 if grow > 0 else 0.0, rise=0,
    )
    y_rows = y_rule + rule_h + rule_gap
    for i, (big, label) in enumerate(rows[:to]):
        yy = y_rows + sum(tall[:i])
        # A row that comes with the block follows its rule in; one that joins it comes as the clip settles.
        a = 1.0 if i < up else _appear(t, (0.0 if was else 0.22) + ROW_APART_S * (i - up))

        def row_fn(d, big=big, label=label, yy=yy, under=words[i]):
            base = yy + bfont.getmetrics()[0]
            d.text((mx, base), big, font=bfont, fill=WHITE + (255,), anchor="ls")
            if stacked:
                for k, line in enumerate(under):
                    d.text((mx, base + round(lfont.size * 1.3 * (k + 1))), line,
                           font=lfont, fill=WHITE + (235,), anchor="ls")
            else:
                d.text((mx + big_w + gap, base), label, font=lfont, fill=WHITE + (245,), anchor="ls")

        c.stamp(row_fn, a)
    if source:
        y_source = y_rows + sum(tall) + round(sfont.size * 0.5)

        def credit_fn(d):
            for i, line in enumerate(credit):
                d.text((mx, y_source + i * sfont.size * 1.3), line, font=sfont, fill=WHITE + (180,))

        c.stamp(credit_fn, frame(0.36), rise=0)


def _still(callout: dict[str, Any], t: float) -> float:
    """How far in a mark is: whole from the first frame when the clip before held it."""
    if callout.get("held"):
        return 1.0
    return min(1.0, max(0.0, (t - ARRIVE_S) / FADE_S))


def _shadowed(layer: Image.Image, w: int) -> Image.Image:
    """Small words over any picture: a soft dark edge under them, since a mark has no card to sit on."""
    edge = layer.getchannel("A").filter(ImageFilter.GaussianBlur(max(2, round(w * 0.007))))
    under = Image.new("RGBA", layer.size, WASH + (0,))
    under.putalpha(edge.point(lambda v: min(255, round(v * 1.5))))
    return Image.alpha_composite(under, layer)


def _arrow(size: int, bearing: str) -> Image.Image:
    """A thin arrow pointing where a place lies, north up, drawn large and brought down."""
    big = size * SUPERSAMPLE
    patch = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    a = math.radians(BEARINGS[bearing])
    mid, reach, stroke = big / 2, big * 0.40, max(2, round(big * 0.10))
    tip = (mid + reach * math.cos(a), mid - reach * math.sin(a))
    tail = (mid - reach * math.cos(a), mid + reach * math.sin(a))
    d.line([tail, tip], fill=ARROW + (255,), width=stroke)
    for turn in (150, -150):
        b = a + math.radians(turn)
        d.line([tip, (tip[0] + reach * 0.75 * math.cos(b), tip[1] - reach * 0.75 * math.sin(b))],
               fill=ARROW + (255,), width=stroke)
    return patch.resize((size, size), Image.LANCZOS)


def _mark_block(c: _Canvas, callout: dict[str, Any], t: float) -> None:
    """`mark`: where the viewer is — a place's name and where it lies, or a few words.

    The owner, of a film whose figures had been thinned and still read as a
    list: 「不是很好」 (2026-12-29). What someone new to an area loses first is
    not a figure but where things are, so the screen names the place and its
    direction, lightly: a third the weight of a figure's card, no rule, and it
    fades in where it stands. `held` is the mark of a clip whose line's clip
    before carried one too: it is there from the first frame, so the two
    change in place with the crossfade.
    """
    w, h = c.w, c.h
    a = _still(callout, t)
    if a <= 0:
        return
    name = str(callout.get("name", ""))
    note = str(callout.get("note") or "")
    bearing = callout.get("bearing") if callout.get("bearing") in BEARINGS else None
    mx = round(w * 0.055)
    x = round(w * 0.12) if bearing else mx
    wide = round(w * 0.745) - x
    nfont = _fit(name, lambda px: _sans(px, "Semibold"), round(w * 0.048), wide, round(w * 0.036))
    sfont = _sans(round(w * 0.035), "Regular")
    note_h = round(sfont.size * 1.45) if note else 0
    y = round(h * 0.68) - round(nfont.size * 1.25) - note_h
    _scrim(c, a * 0.7)

    def words(layer: Image.Image) -> None:
        d = ImageDraw.Draw(layer)
        d.text((x, y), _wrap(name, nfont, wide, 1)[0], font=nfont, fill=WHITE + (255,))
        if note:
            d.text((x, y + round(nfont.size * 1.25)), _wrap(note, sfont, wide, 1)[0], font=sfont,
                   fill=SOFT + (245,))
        if bearing:
            size = round(w * 0.05)
            patch = _arrow(size, bearing)
            layer.alpha_composite(patch, (mx, y + round((nfont.size * 1.2 - size) / 2)))
        layer.paste(_shadowed(layer, w))

    c.stamp(words, a, rise=0, on_layer=True)


def _compare_block(c: _Canvas, callout: dict[str, Any], t: float) -> None:
    """`compare`: what the rows measure, then a place and its figure a row, and who says so.

    The film's one comparison of figures. It arrives whole — both places, both
    figures — and stays over the clips that tell it (`held` on each after the
    first); nothing is added to it and it does not come again.
    """
    w, h = c.w, c.h
    a = _still(callout, t)
    rows = [(str(r.get("label", "")), str(r.get("big", ""))) for r in callout.get("rows") or []]
    if a <= 0 or not rows:
        return
    left, right = round(w * 0.06), round(w * 0.72)
    hfont = _sans(round(w * 0.040), "Semibold")
    lfont = _sans(round(w * 0.041), "Medium")
    bfont = _serif(round(w * 0.049))
    sfont = _sans(round(w * 0.029), "Regular")
    heading = str(callout.get("heading") or "")
    source = str(callout.get("source") or "")
    row_h = round(bfont.size * 1.5)
    head_h = round(hfont.size * 1.9) if heading else 0
    source_h = round(sfont.size * 2.0) if source else 0
    y = round(h * 0.70) - (head_h + row_h * len(rows) + source_h)
    _scrim(c, a * 0.85)

    def words(layer: Image.Image) -> None:
        d = ImageDraw.Draw(layer)
        if heading:
            d.text((left, y), _wrap(heading, hfont, right - left, 1)[0], font=hfont, fill=WHITE + (255,))
        for i, (label, big) in enumerate(rows):
            base = y + head_h + i * row_h + bfont.getmetrics()[0]
            d.text((right, base), big, font=bfont, fill=WHITE + (255,), anchor="rs")
            room = right - left - _PROBE.textlength(big, font=bfont) - round(w * 0.04)
            d.text((left, base), _wrap(label, lfont, room, 1)[0], font=lfont, fill=SOFT + (255,), anchor="ls")
        if source:
            d.text((left, y + head_h + row_h * len(rows) + round(sfont.size * 0.5)),
                   _wrap(source, sfont, right - left, 1)[0], font=sfont, fill=WHITE + (200,))
        layer.paste(_shadowed(layer, w))

    c.stamp(words, a, rise=0, on_layer=True)


def _count_block(c: _Canvas, callout: dict[str, Any], t: float, clip_seconds: float) -> None:
    """`count`: a small line chart, the counter under it, then what it counts."""
    w, h = c.w, c.h
    mx = round(w * LEFT_EDGE)
    pad = round(w * 0.036)
    series = callout.get("series") or []
    lo, hi = float(callout.get("from") or 0), float(callout.get("to") or 0)
    q = count_progress(t, clip_seconds)

    # Sized for the widest value, so the panel does not breathe as it counts.
    widest = f"{round(max(lo, hi)):,}"
    x0 = mx - round(pad * 0.4)
    panel_w = round(w * RIGHT_EDGE) - x0
    inner = panel_w - 2 * pad
    bfont = _fit(widest, _serif, round(w * 0.130), inner, round(w * 0.07))
    lfont = _sans(round(w * 0.040), "Semibold")
    yfont = _sans(round(w * 0.026), "Medium")
    lines = _wrap(str(callout.get("label", "")), lfont, inner, 2)
    source = str(callout.get("source") or "")
    sfont = _fit(source, lambda px: _sans(px, "Regular"), round(w * 0.027), inner, round(w * 0.019))

    chart_h = round(w * 0.105)
    years_h = round(yfont.size * 1.9)
    big_h = round(bfont.size * 1.22)
    rule_h = max(4, round(w * 0.006))
    label_h = round(len(lines) * lfont.size * 1.28)
    source_h = round(sfont.size * 1.9) if source else 0
    panel_h = pad + chart_h + years_h + big_h + rule_h + round(w * 0.034) + label_h + source_h + pad
    y1 = round(h * (FIGURE_BOTTOM + 0.01))
    y0 = y1 - panel_h
    arrive = _appear(t)

    c.stamp(
        lambda d: d.rounded_rectangle((x0, y0, x0 + panel_w, y1), radius=round(w * 0.04),
                                      fill=WASH + (168,), outline=WHITE + (36,), width=2),
        arrive,
    )
    if arrive <= 0:
        return

    # The chart: a line that is drawn as the counter runs, a dot at each census.
    cx0, cx1 = x0 + pad + round(w * 0.02), x0 + panel_w - pad - round(w * 0.02)
    cy1 = y0 + pad + chart_h
    top = max((float(p.get("value") or 0) for p in series), default=1.0) or 1.0
    n = len(series)
    pts = [
        (cx0 + (cx1 - cx0) * (i / max(1, n - 1)), cy1 - chart_h * 0.92 * float(p.get("value") or 0) / top)
        for i, p in enumerate(series)
    ]

    reach = q * (n - 1)
    curve = monotone_curve(pts)

    def line_fn(layer):
        # Line and dots on a patch SUPERSAMPLE x the chart's box, scaled down
        # onto the layer: the scale-down is the antialiasing.
        S = SUPERSAMPLE
        lw = max(4, round(w * 0.007))
        r = round(w * 0.011)
        edge = r + lw
        top_y = min([cy1 - chart_h] + [py for _, py in curve])
        bx0, by0 = int(cx0 - edge), int(top_y - edge)
        bx1, by1 = int(cx1 + edge) + 1, int(cy1 + edge) + 1
        patch = Image.new("RGBA", ((bx1 - bx0) * S, (by1 - by0) * S), (0, 0, 0, 0))
        pd = ImageDraw.Draw(patch)

        def at(x, y):
            return ((x - bx0) * S, (y - by0) * S)

        drawn = [at(x, y) for x, y in curve_prefix(curve, reach)]
        if len(drawn) > 1:
            pd.line(drawn, fill=AMBER + (255,), width=lw * S, joint="curve")
            # Round ends; PIL draws butt caps.
            for ex, ey in (drawn[0], drawn[-1]):
                pd.ellipse((ex - lw * S / 2, ey - lw * S / 2, ex + lw * S / 2, ey + lw * S / 2),
                           fill=AMBER + (255,))
        for i, (px, py) in enumerate(pts):
            if reach >= i - 0.02:
                cx, cy = at(px, py)
                pd.ellipse((cx - r * S, cy - r * S, cx + r * S, cy + r * S), fill=AMBER + (255,))
        layer.alpha_composite(patch.resize((bx1 - bx0, by1 - by0), Image.LANCZOS), (bx0, by0))

    def years_fn(d):
        for i, (px, _) in enumerate(pts):
            d.text((px, cy1 + yfont.size * 0.5), str(series[i].get("label", "")), font=yfont,
                   fill=WHITE + (200,), anchor="ma")

    c.stamp(line_fn, arrive, rise=0, on_layer=True)
    c.stamp(years_fn, arrive, rise=0)

    y = cy1 + years_h
    value = f"{round(lo + (hi - lo) * q):,}"
    c.stamp(lambda d: d.text((x0 + pad, y), value, font=bfont, fill=WHITE + (255,)), arrive, rise=0)
    y += big_h
    c.stamp(lambda d: d.rounded_rectangle((x0 + pad, y, x0 + pad + round(w * 0.13), y + rule_h),
                                          radius=rule_h // 2, fill=AMBER + (255,)), arrive, rise=0)
    y += rule_h + round(w * 0.034)

    def label_fn(d, y=y):
        for i, line in enumerate(lines):
            d.text((x0 + pad, y + i * lfont.size * 1.28), line, font=lfont, fill=WHITE + (245,))
        if source:
            d.text((x0 + pad, y + label_h + sfont.size * 0.5), _wrap(source, sfont, inner, 1)[0],
                   font=sfont, fill=WHITE + (180,))

    c.stamp(label_fn, arrive, rise=0)


def draw_callout(callout: dict[str, Any], w: int, h: int, t: float, clip_seconds: float) -> Image.Image:
    """The callout on a transparent canvas, `t` seconds into its clip."""
    c = _Canvas(w, h)
    kind = callout.get("type")
    if kind == "stat":
        _figure_block(c, callout, t)
    elif kind == "count":
        _count_block(c, callout, t, clip_seconds)
    elif kind == "list":
        _list_block(c, callout, t)
    elif kind == "mark":
        _mark_block(c, callout, t)
    elif kind == "compare":
        _compare_block(c, callout, t)
    return c.img


def _seconds_of(clip: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(clip)],
        capture_output=True, text=True, check=True, timeout=15,
    )
    return float(out.stdout.strip())


def burn_callout(clip: Path, callout: dict[str, Any], dest: Path, workdir: Path, w: int, h: int) -> None:
    """`clip` with `callout` drawn over it, at the canvas size, as `dest`.

    The build-up is a PNG sequence; ffmpeg lays it over the clip and holds its
    last frame to the end, so the callout leaves with the clip's crossfade.
    The clip is scaled and cover-cropped to the canvas first, exactly as the
    assembly would have done — a Seedance clip arrives at 496x864.
    """
    workdir.mkdir(parents=True, exist_ok=True)
    seconds = _seconds_of(clip)
    last = math.ceil(min(seconds, anim_seconds(callout, seconds)) * FPS)
    for i in range(last + 1):
        draw_callout(callout, w, h, i / FPS, seconds).save(workdir / f"ov_{i:03d}.png", compress_level=1)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(clip),
        "-framerate", str(FPS), "-i", str(workdir / "ov_%03d.png"),
        "-filter_complex",
        (
            f"[0:v]fps={FPS},scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},setsar=1[bg];"
            f"[bg][1:v]overlay=0:0:eof_action=repeat:format=auto,format=yuv420p[v]"
        ),
        "-map", "[v]", "-an", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        str(dest),
    ]
    subprocess.run(cmd, check=True, timeout=300)
