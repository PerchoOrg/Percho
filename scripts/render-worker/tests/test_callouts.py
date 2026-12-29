"""City-film callouts stay in the band the phone leaves the film, and arrive in time."""

import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from callouts import (  # noqa: E402
    ARRIVE_S,
    FIGURE_BOTTOM,
    LABEL_RIGHT,
    LEFT_EDGE,
    RIGHT_EDGE,
    anim_seconds,
    count_progress,
    count_seconds,
    curve_prefix,
    draw_callout,
    monotone_curve,
)

W, H = 1080, 1576

CALLOUTS = {
    "stat": {
        "type": "stat",
        "big": "#16",
        "label": "in Georgia · North Gwinnett High · 95% graduate in four years",
        "source": "U.S. News Best High Schools, 2025–26",
    },
    "count": {
        "type": "count",
        "from": 2412,
        "to": 20786,
        "label": "residents · 1990 → 2020",
        "source": "U.S. Census Bureau",
        "series": [
            {"label": "1990", "value": 2412},
            {"label": "2000", "value": 8725},
            {"label": "2010", "value": 15355},
            {"label": "2020", "value": 20786},
        ],
    },
}
LIST = {
    "type": "list",
    "heading": "Typical home",
    "rows": [
        {"big": "$470K", "label": "Tacoma"},
        {"big": "$570K", "label": "Federal Way"},
        {"big": "$730K", "label": "Black Diamond"},
    ],
    "source": "Zillow, November 2026",
}
# The schema's limits, all at once: the longest strings it will ever be handed.
WORDS_64 = "wide words fill every label right up to the limit of the schema"[:64]
WORDS_48 = "a source line as long as the schema allows it to"[:48]
WORST = {
    "stat": {"type": "stat", "big": "W" * 12, "label": WORDS_64, "source": WORDS_48},
    "count": {**CALLOUTS["count"], "to": 9_999_999, "label": WORDS_64, "source": WORDS_48},
}


@pytest.mark.parametrize("name", sorted(CALLOUTS))
def test_nothing_is_drawn_until_the_crossfade_is_over(name):
    assert draw_callout(CALLOUTS[name], W, H, ARRIVE_S - 0.05, 5.0).getbbox() is None


@pytest.mark.parametrize("name", sorted(CALLOUTS))
@pytest.mark.parametrize("specs", [CALLOUTS, WORST], ids=["typical", "longest"])
def test_arrived_callout_stays_in_the_band_the_card_leaves_the_film(name, specs):
    img = draw_callout(specs[name], W, H, 10.0, 12.0)
    # The scrim under a figure spans the frame by design; measure the opaque ink.
    box = img.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox()
    assert box is not None, "the callout drew nothing"
    left, top, right, bottom = box
    # From the margin of the card's own words, not from the middle (phase1410).
    assert left >= W * (LEFT_EDGE - 0.02), f"{name} runs off the side: {box}"
    assert left <= W * 0.12, f"{name} stands in the middle of the picture: {box}"
    # A figure's label runs further than the figure, still short of the round buttons (78% across).
    edge = LABEL_RIGHT if name == "stat" else RIGHT_EDGE
    assert right <= W * (edge + 0.005), f"{name} runs off the side: {box}"
    # The card draws its place pill and controls over the top 8% of the film,
    # and its eyebrow, name, link and progress bar from ~84% down.
    assert top >= H * 0.10, f"{name} sits under the card's top controls: {box}"
    assert bottom <= H * (FIGURE_BOTTOM + 0.02), f"{name} sits too near the card's name: {box}"


def test_a_short_label_takes_one_row_where_the_picture_has_room():
    from callouts import _sans, _wrap  # noqa: PLC0415

    font = _sans(round(W * 0.043), "Semibold")
    label = "Greater Atlanta · population"
    assert len(_wrap(label, font, round(W * RIGHT_EDGE) - round(W * LEFT_EDGE), 2)) == 2
    assert len(_wrap(label, font, round(W * LABEL_RIGHT) - round(W * LEFT_EDGE), 2)) == 1
    assert LABEL_RIGHT < 0.78, "the round buttons begin about 78% across"


def test_a_figure_sits_low_in_the_band():
    ink = lambda name: (  # noqa: E731
        draw_callout(CALLOUTS[name], W, H, 10.0, 12.0)
        .getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox()
    )
    for name in ("stat", "count"):
        assert ink(name)[1] > H * 0.33, f"{name} covers the picture"
        assert ink(name)[3] <= H * (FIGURE_BOTTOM + 0.02)


def test_a_counter_starts_at_from_and_ends_at_to_within_its_clip():
    for clip in (3.0, 4.5, 7.5, 12.0):
        assert count_progress(ARRIVE_S, clip) == 0
        assert count_progress(anim_seconds(CALLOUTS["count"], clip), clip) == pytest.approx(1)
        # ...and the result is on screen for a while before the clip ends.
        if clip >= 4:
            assert anim_seconds(CALLOUTS["count"], clip) <= clip - 1.0
    steps = [count_progress(t / 10, 7.5) for t in range(0, 60)]
    assert steps == sorted(steps)
    assert count_seconds(2.0) > 0


def test_a_figure_has_arrived_well_inside_the_shortest_clip():
    for name in ("stat",):
        assert anim_seconds(CALLOUTS[name], 2.5) <= 1.6


def test_the_count_line_is_a_curve_that_never_overshoots_its_points():
    # Rising, then flat: a plain cubic would bulge above the flat stretch.
    pts = [(0.0, 100.0), (100.0, 0.0), (200.0, 0.0), (300.0, 0.0)]
    curve = monotone_curve(pts)
    assert curve[0] == pts[0] and curve[-1] == pts[-1]
    assert all(0.0 - 1e-9 <= y <= 100.0 + 1e-9 for _, y in curve)
    assert all(abs(y) < 1e-9 for x, y in curve if x >= 100.0)
    # Drawn so far: nothing at 0, all of it at the last point, half-way in between.
    assert curve_prefix(curve, 0) == curve[:1]
    assert curve_prefix(curve, len(pts) - 1) == curve
    half = curve_prefix(curve, 1.5)
    assert half[-1][0] == pytest.approx(150.0)


def test_the_count_line_is_antialiased():
    # The line sits on the panel's dark wash. Drawn hard-edged, every line
    # pixel is pure amber; antialiased, its edge blends amber into the wash.
    img = draw_callout(CALLOUTS["count"], W, H, 7.0, 7.5)
    pixels = list(img.convert("RGB").getdata())
    solid = [p for p in pixels if p[0] > 225 and 150 < p[1] < 190 and p[2] < 100]
    blended = [p for p in pixels if 70 < p[0] < 200 and p[0] - p[2] > 40 and p[1] - p[2] > 15]
    assert solid, "no amber line drawn"
    assert len(blended) > len(solid) * 0.05, "the line's edge is hard: no antialiasing"


def _ink(img):
    return img.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox()


def test_a_list_arrives_once_and_stands_still_while_its_rows_come():
    first = {**LIST, "up": 0, "to": 1}
    second = {**LIST, "up": 1, "to": 2}
    # The clip it arrives on waits for the crossfade, as every card does.
    assert draw_callout(first, W, H, ARRIVE_S - 0.05, 5.0).getbbox() is None
    # On the line's next clip it is there from the first frame, exactly as the last clip left it.
    assert draw_callout(second, W, H, 0.0, 5.0).tobytes() == draw_callout(first, W, H, 10.0, 12.0).tobytes()
    # Its next row comes once the clip has settled, under the rows already up.
    grown = draw_callout(second, W, H, 10.0, 12.0)
    assert grown.tobytes() != draw_callout(second, W, H, 0.0, 5.0).tobytes()
    assert _ink(grown)[1] == _ink(draw_callout(first, W, H, 10.0, 12.0))[1], "the block moved"
    assert anim_seconds(second, 5.0) < 2.0


@pytest.mark.parametrize("rows", [
    LIST["rows"],
    [{"big": "W" * 12, "label": WORDS_64[:40]}] * 4,
], ids=["typical", "longest"])
def test_a_whole_list_stays_in_the_band(rows):
    card = {"type": "list", "heading": WORDS_64[:48], "rows": rows, "source": (WORDS_48 + " · ") * 2,
            "up": len(rows), "to": len(rows)}
    left, top, right, bottom = _ink(draw_callout(card, W, H, 10.0, 12.0))
    assert W * (LEFT_EDGE - 0.02) <= left <= W * 0.12
    assert right <= W * (LABEL_RIGHT + 0.005)
    assert top >= H * 0.10 and bottom <= H * (FIGURE_BOTTOM + 0.02)


MARK = {"type": "mark", "name": "Marietta", "note": "Northwest of Atlanta", "bearing": "nw"}
COMPARE = {
    "type": "compare",
    "heading": "Typical home value",
    "rows": [{"label": "East Point", "big": "$230K"}, {"label": "Brookhaven", "big": "$740K"}],
    "source": "Zillow, November 2026",
}


@pytest.mark.parametrize("card", [MARK, COMPARE], ids=["mark", "compare"])
def test_a_mark_is_light_fades_in_where_it_stands_and_can_be_held(card):
    assert draw_callout(card, W, H, ARRIVE_S - 0.05, 5.0).getbbox() is None
    whole = draw_callout(card, W, H, 10.0, 12.0)
    half = draw_callout(card, W, H, ARRIVE_S + 0.15, 5.0)
    # Nothing rises: half way in, its ink is where it will stay.
    soft = lambda im: im.getchannel("A").point(lambda v: 255 if v > 90 else 0).getbbox()  # noqa: E731
    assert abs(soft(half)[1] - _ink(whole)[1]) <= 3
    # Held from the clip before, it is whole on the first frame.
    assert draw_callout({**card, "held": True}, W, H, 0.0, 5.0).tobytes() == whole.tobytes()
    left, top, right, bottom = _ink(whole)
    assert left >= W * 0.04 and right <= W * 0.75
    assert top > H * 0.5 and bottom <= H * 0.72
    # A third the weight of a figure's card.
    assert bottom - top < (_ink(draw_callout(CALLOUTS["stat"], W, H, 10.0, 12.0))[3]
                           - _ink(draw_callout(CALLOUTS["stat"], W, H, 10.0, 12.0))[1]) * (0.5 if card is MARK else 1.0)
