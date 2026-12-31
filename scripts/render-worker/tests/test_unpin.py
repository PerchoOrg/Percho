"""Map pins painted out of the enhanced file (phase963.2).

Woodstock's film showed two aerials with a map pin drawn over them; the owner:
「以后检测到针 就用同样的方法修复」. The tagger stores the boxes, the enhance
job hands them to `unpin.py`. These pin down which boxes reach it.
"""

import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "render-worker"))

import worker  # noqa: E402

ROW = {
    "storage_path": "poi/x/a.jpg",
    "ai_tags": {"pins": [[692, 427, 829, 489]]},
}


def test_pins_on_the_original_reach_unpin():
    assert worker.pins_to_remove(ROW, "poi/x/a.jpg") == [[692, 427, 829, 489]]


def test_a_reframed_source_keeps_its_pins():
    assert worker.pins_to_remove(ROW, "outpainted/poi/x/a.jpg") == []


def test_no_pins_or_none_tagged():
    assert worker.pins_to_remove({**ROW, "ai_tags": {"pins": []}}, "poi/x/a.jpg") == []
    assert worker.pins_to_remove({**ROW, "ai_tags": None}, "poi/x/a.jpg") == []
    assert worker.pins_to_remove({"storage_path": "poi/x/a.jpg"}, "poi/x/a.jpg") == []


def test_without_lama_the_photo_is_kept_with_a_reason(monkeypatch):
    monkeypatch.setattr(worker, "LAMA_PYTHON", "/nowhere/python3")
    removed, error = worker.unpin_files([(Path("/tmp/a.jpg"), [[1, 1, 20, 20]])])
    assert removed == [0]
    assert error and "no LaMa python" in error


def test_a_pin_still_there_is_written_down():
    assert worker.pins_note(1, 1, None) == {"pins_removed": 1}
    assert worker.pins_note(2, 1, None) == {"pins_removed": 1, "pins_left": 1}
    assert worker.pins_note(1, 0, "no LaMa") == {
        "pins_removed": 0, "pins_left": 1, "pins_error": "no LaMa",
    }


# Phase1576: 17 of 87 pictures on show said to be clean still had the pin, its
# point or the ring under it. What `unpin.py` takes for the pin, on drawn-up
# aerials (BGR), and what it says is left.
RED, WHITE, ROOF = (40, 30, 215), (252, 252, 252), (196, 200, 205)


@pytest.fixture
def unpin():
    pytest.importorskip("cv2")
    import unpin

    return unpin


def woods():
    import numpy as np

    noise = np.random.default_rng(1).integers(-28, 28, (600, 800, 1))
    return (np.array([48, 92, 74]) + noise).clip(0, 255).astype(np.uint8)


def teardrop(im, colour, ring=None):
    """A pin 100 px tall with its point at (400, 330)."""
    import cv2
    import numpy as np

    if ring:
        cv2.ellipse(im, (400, 332), (34, 10), 0, 0, 360, ring, 5)
    cv2.circle(im, (400, 262), 32, colour, -1)
    cv2.fillPoly(im, [np.array([[371, 276], [429, 276], [400, 330]])], colour)
    cv2.circle(im, (400, 262), 11, (70, 90, 80), -1)
    return im


def box(top, bottom, left=366, right=434):
    return [top / 600 * 1000, left / 800 * 1000, bottom / 600 * 1000, right / 800 * 1000]


def parts(unpin, im, pin_box):
    h, w = im.shape[:2]
    [(rect, inner)] = unpin.pin_rects([pin_box], w, h)
    colours = unpin.drawn_colours(im, rect, inner)
    return inner, colours, unpin.pin_mask(im, rect, inner, colours) > 0


def test_a_pin_is_followed_out_of_its_box(unpin):
    # The model's box stops above the point.
    im = teardrop(woods(), RED)
    _, _, mask = parts(unpin, im, box(228, 306))
    assert mask[(im == RED).all(axis=2)].all()
    assert mask.mean() < 0.03


def test_the_ring_under_a_white_pin_goes_with_it(unpin):
    im = teardrop(woods(), WHITE, ring=WHITE)
    _, _, mask = parts(unpin, im, box(228, 332))
    assert mask[(im == WHITE).all(axis=2)].all()


def test_a_house_under_a_white_pin_stays(unpin):
    import numpy as np

    im = woods()
    grain = np.random.default_rng(2).integers(-9, 9, (140, 200, 1))
    im[270:410, 330:530] = (np.array(ROOF) + grain).clip(0, 255)
    im = teardrop(im, WHITE)
    _, _, mask = parts(unpin, im, box(228, 332))
    assert mask[(im == WHITE).all(axis=2)].all()
    assert mask[270:410, 330:530].mean() < 0.35


def test_what_is_left_of_a_pin_is_seen(unpin):
    clean, im = woods(), teardrop(woods(), RED)
    inner, colours, _ = parts(unpin, im, box(228, 306))
    assert not unpin.pin_left(im, clean, inner, colours)
    point = clean.copy()
    point[306:331, 380:420] = im[306:331, 380:420]
    assert unpin.pin_left(im, point, inner, colours)


def test_the_whole_box_goes_when_nothing_in_it_is_drawn(unpin):
    im = woods()
    h, w = im.shape[:2]
    [(rect, _)] = unpin.pin_rects([box(228, 332)], w, h)
    _, colours, mask = parts(unpin, im, box(228, 332))
    assert colours == []
    assert mask[rect[1]:rect[3], rect[0]:rect[2]].all()
    assert mask.sum() == (rect[2] - rect[0]) * (rect[3] - rect[1])
