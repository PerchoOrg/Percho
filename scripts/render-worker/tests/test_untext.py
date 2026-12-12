"""Words laid over a photo, taken out of the enhanced file (phase971).

Braselton's film showed West Jackson Middle School as a news graphic —
headline, web address, two corner logos. Owner: 「发现有文字主动去除文字」.
The tagger stores the boxes (`ai_tags.text`), the enhance job hands them to
`untext.py`: a headline band is cut off, a corner logo is painted out.
"""

import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "render-worker"))

pytest.importorskip("cv2")

import untext  # noqa: E402
import worker  # noqa: E402

# West Jackson Middle's poster, boxes as the model would give them.
WJMS = [
    [600, 330, 640, 670],   # LATEST NEWS
    [650, 20, 860, 980],    # WJMS AWARDED VIBRANT COMMUNITIES GRANT
    [890, 10, 950, 990],    # FOR MORE → WWW.JACKSONSCHOOLSGA.ORG/NEWS
    [20, 15, 140, 290],     # Georgia Council for the Arts
    [20, 830, 145, 970],    # the school's paw
]


def test_a_headline_band_is_cut_and_corner_logos_painted():
    plan = untext.text_plan(WJMS)
    assert plan["crop"] == (0.0, 575.0)
    assert len(plan["paint"]) == 2


def test_a_kicker_over_the_headline_is_cut_with_it():
    # the model's own boxes on the poster: LATEST NEWS is narrower than WIDE
    model = [[17, 18, 131, 285], [18, 831, 149, 974], [603, 363, 638, 638],
             [674, 25, 853, 975], [901, 19, 936, 981]]
    plan = untext.text_plan(model)
    assert plan["crop"] == (0.0, 578.0)
    assert len(plan["paint"]) == 2
    assert plan["skipped"] is None


def test_no_words_no_change():
    assert untext.text_plan([]) == {"crop": None, "paint": [], "skipped": None}


def test_a_band_across_the_middle_keeps_the_taller_side():
    plan = untext.text_plan([[300, 0, 380, 1000]])
    assert plan["crop"] == (405.0, 1000.0)


def test_words_everywhere_are_left_with_the_reason():
    plan = untext.text_plan([[100, 0, 300, 1000], [450, 0, 650, 1000], [800, 0, 950, 1000]])
    # no band of 450 rows is free of words, so nothing is cut — and the
    # words cover too much of the frame to paint
    assert plan["crop"] is None
    assert plan["paint"] == []
    assert "too much" in plan["skipped"]


def test_a_small_watermark_is_painted_in_place():
    plan = untext.text_plan([[900, 700, 960, 980]])
    assert plan["crop"] is None
    assert plan["paint"] == [[900.0, 700.0, 960.0, 980.0]]


ROW = {"storage_path": "poi/x/a.jpg", "ai_tags": {"text": WJMS}, "subject_box": [0, 0.178, 0.999, 0.218]}


def test_boxes_reach_the_enhance_job_from_the_original_only():
    assert worker.text_to_remove(ROW, "poi/x/a.jpg") == WJMS
    assert worker.text_to_remove(ROW, "poi/x/a-reframed.jpg") == []
    assert worker.text_to_remove({"storage_path": "p", "ai_tags": {}}, "p") == []


def test_the_subject_box_follows_the_crop():
    assert worker.box_after_crop([0, 0.178, 0.999, 0.218], [0, 0.575]) == [0.0, 0.3096, 0.999, 0.3791]
    assert worker.box_after_crop([0, 0.8, 1, 0.1], [0, 0.5]) is None
    assert worker.box_after_crop(None, [0, 0.5]) is None


def test_enhanced_again_starts_from_the_box_before_the_first_crop():
    again = {**ROW, "subject_box": [0, 0.31, 0.999, 0.38],
             "enhanced_meta": {"text_removed": {"subject_box_before": [0, 0.178, 0.999, 0.218]}}}
    assert worker.box_before_crop(again) == [0, 0.178, 0.999, 0.218]
    assert worker.box_before_crop(ROW) == [0, 0.178, 0.999, 0.218]
