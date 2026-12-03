"""A subject somebody marked on a photo stays on screen for the whole clip.

Owner 2026-12-03: 「视频里渲染的照片丢失了主体部分 比如只播放一侧却丢了中间的门和字
用户就不知道是什么了」. The tour canvas (1080x1576) shows 46% of a 3:2 photo's
width, and until phase600 a community clip was framed about the photo's centre
whatever was in it.

`keep_plan` is checked the way a viewer would: every frame of the clip, at
every zoom the move reaches, has the whole box inside what is on screen.
"""

import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "ken-burns"))

from generate import (  # noqa: E402
    ZOOM_CEILING,
    keep_axis,
    keep_plan,
    kenburns_filter_v2,
    parallax_aim,
)

CANVAS = (1080, 1576)
PHOTO = (1024, 681)  # 3:2 — the frame shows 45.6% of its width


def seen(plan: dict, progress: float, zoom: float, axis: str, win: float) -> tuple[float, float]:
    """What the viewer sees along one axis, as a share of the photo."""
    start, travel, anchor = plan[axis]
    eff = win / zoom
    near = start + travel * progress + anchor * (win - eff)
    return near, near + eff


def assert_held(bbox: list[float], photo=PHOTO, duration: float = 2.5) -> dict:
    plan = keep_plan(bbox, *photo, *CANVAS, duration)
    assert plan is not None and not plan["sweep"]
    src_ar, out_ar = photo[0] / photo[1], CANVAS[0] / CANVAS[1]
    wins = {"x": min(1.0, out_ar / src_ar), "y": min(1.0, src_ar / out_ar)}
    spans = {"x": (bbox[0], bbox[0] + bbox[2]), "y": (bbox[1], bbox[1] + bbox[3])}
    for axis in ("x", "y"):
        for progress in (0.0, 0.25, 0.5, 0.75, 1.0):
            for zoom in (1.0, (1.0 + plan["zoom"]) / 2, plan["zoom"]):
                near, far = seen(plan, progress, zoom, axis, wins[axis])
                assert near <= spans[axis][0] + 1e-6, (axis, progress, zoom)
                assert far >= spans[axis][1] - 1e-6, (axis, progress, zoom)
                assert near >= -1e-6 and far <= 1 + 1e-6
    return plan


@pytest.mark.parametrize(
    "bbox",
    [
        [0.02, 0.30, 0.30, 0.40],  # a sign at the left edge
        [0.68, 0.30, 0.30, 0.40],  # at the right edge
        [0.35, 0.00, 0.30, 0.98],  # floor to ceiling in the middle
        [0.40, 0.45, 0.10, 0.10],  # small and central
        [0.00, 0.00, 0.20, 0.20],  # in a corner
        [0.30, 0.20, 0.44, 0.60],  # nearly as wide as the frame
    ],
)
def test_a_subject_that_fits_is_never_cut(bbox):
    assert_held(bbox)


def test_an_off_centre_subject_moves_the_window_off_centre():
    left = keep_plan([0.02, 0.3, 0.3, 0.4], *PHOTO, *CANVAS, 2.5)
    assert left is not None
    # Centred, the window would start at (1 - 0.456) / 2 = 0.27 and the sign's
    # first quarter would never be seen.
    assert left["x"][0] < 0.03


def test_a_tight_fit_gives_up_the_push_not_the_subject():
    plan = assert_held([0.30, 0.20, 0.44, 0.60])
    assert plan["zoom"] < ZOOM_CEILING


def test_a_small_subject_keeps_the_ordinary_travel_and_push():
    plan = assert_held([0.40, 0.45, 0.10, 0.10])
    assert plan["zoom"] == ZOOM_CEILING
    assert plan["x"][1] > 0.01


def test_a_subject_wider_than_the_frame_is_panned_end_to_end():
    # 60% of the photo against a 45.6% frame: 14.4% of travel shows it all.
    plan = keep_plan([0.20, 0.3, 0.60, 0.4], *PHOTO, *CANVAS, 3.0)
    assert plan is not None and plan["sweep"]
    start, travel, _ = plan["x"]
    assert plan["zoom"] == 1.0
    assert start == pytest.approx(0.20, abs=1e-6)
    assert start + travel + 0.4565 == pytest.approx(0.80, abs=1e-3)
    assert plan["shown"] == 1.0


def test_a_subject_too_wide_for_the_clip_says_how_much_was_shown():
    plan = keep_plan([0.0, 0.3, 1.0, 0.4], *PHOTO, *CANVAS, 2.0)
    assert plan is not None and plan["sweep"]
    assert 0.5 < plan["shown"] < 1.0
    start, travel, _ = plan["x"]
    # What it does show is the middle.
    assert start + (travel + 0.4565) / 2 == pytest.approx(0.5, abs=1e-3)


def test_no_box_no_plan():
    assert keep_plan(None, *PHOTO, *CANVAS, 2.5) is None
    assert keep_plan([0.4, 0.4, 0.0, 0.0], *PHOTO, *CANVAS, 2.5) is None


def test_keep_axis_refuses_what_cannot_fit():
    assert keep_axis(0.1, 0.9, 0.5, 0.5, 0.0) is None


def test_the_filter_is_unchanged_without_keep():
    args = ("push_in", 2.5, *CANVAS, *CANVAS)
    kw = dict(cover=True, src="x.jpg", src_w=PHOTO[0], src_h=PHOTO[1])
    box = [0.02, 0.3, 0.3, 0.4]
    assert kenburns_filter_v2(*args, bbox=box, **kw) == kenburns_filter_v2(
        *args, bbox=box, keep=False, **kw
    )
    assert kenburns_filter_v2(*args, bbox=box, keep=True, **kw) != kenburns_filter_v2(
        *args, bbox=box, **kw
    )
    # No box: keep has nothing to hold and the ordinary framing stands.
    assert kenburns_filter_v2(*args, keep=True, **kw) == kenburns_filter_v2(*args, **kw)


def test_parallax_is_cropped_about_the_subject_or_not_used():
    aim = parallax_aim([0.02, 0.3, 0.3, 0.4], *PHOTO, *CANVAS)
    assert aim is not None and aim[0] < 0.03
    assert parallax_aim([0.2, 0.3, 0.6, 0.4], *PHOTO, *CANVAS) is None
    assert parallax_aim(None, *PHOTO, *CANVAS) is None


# ── what the box holds decides how it is panned (phase602, phase608) ─────────
#
# phase602 stopped panning places; with the subjects found properly nearly
# half of all clips have one wider than the frame. Owner: a shop's name whole;
# a pool, a lake, courts as a big picture, panned, but not fast.

from generate import (  # noqa: E402
    EASE_PEAK_FACTOR,
    PLACE_PAN_PER_S,
    SUBJECT_SWEEP_PER_S,
    centred_aim,
    sweeps,
)

WIDE = [0.20, 0.3, 0.60, 0.4]      # 1.31x the frame
FULL = [0.0, 0.3, 1.0, 0.4]        # the whole width: 2.19x the frame
WIN = 0.4565


@pytest.mark.parametrize("keep", ["place", "text", "always"])
def test_anything_wider_than_the_frame_is_panned(keep):
    assert sweeps(WIDE, *PHOTO, *CANVAS, keep)
    assert keep_plan(WIDE, *PHOTO, *CANVAS, 3.0, keep)["sweep"]
    assert not sweeps(WIDE, *PHOTO, *CANVAS, False)


def test_a_place_is_panned_at_half_the_pace_of_lettering():
    place = keep_plan(FULL, *PHOTO, *CANVAS, 3.0, "place")
    text = keep_plan(FULL, *PHOTO, *CANVAS, 3.0, "text")
    assert place["x"][1] == pytest.approx(PLACE_PAN_PER_S * WIN * 3.0 / EASE_PEAK_FACTOR, abs=1e-3)
    assert text["x"][1] == pytest.approx(SUBJECT_SWEEP_PER_S * WIN * 3.0 / EASE_PEAK_FACTOR, abs=1e-3)
    assert place["shown"] < text["shown"] < 1.0
    # What a place does show is about its middle.
    start, travel, _ = place["x"]
    assert start + (travel + WIN) / 2 == pytest.approx(0.5, abs=1e-3)


def test_a_place_that_a_slow_pan_can_cross_is_shown_whole():
    plan = keep_plan(WIDE, *PHOTO, *CANVAS, 3.5, "place")
    assert plan["shown"] == 1.0
    assert plan["x"][0] == pytest.approx(0.20, abs=1e-6)


def test_a_place_is_never_panned_up_and_down():
    tall = [0.3, 0.0, 0.3, 1.0]
    portrait = (800, 1600)  # narrower than the frame: the height overflows
    assert not sweeps(tall, *portrait, *CANVAS, "place")
    assert sweeps(tall, *portrait, *CANVAS, "text")


@pytest.mark.parametrize("keep", ["place", "text", "always"])
def test_a_box_that_fits_is_held_whatever_it_holds(keep):
    plan = keep_plan([0.68, 0.30, 0.30, 0.40], *PHOTO, *CANVAS, 2.5, keep)
    assert plan is not None and not plan["sweep"]


def test_the_parallax_crop_for_a_box_it_cannot_hold_sits_about_its_middle():
    x, _ = centred_aim([0.0, 0.3, 0.7, 0.4], *PHOTO, *CANVAS)
    assert x == pytest.approx(0.35 - WIN / 2, abs=1e-3)
    assert centred_aim([0.0, 0.3, 0.3, 0.4], *PHOTO, *CANVAS)[0] == 0.0
