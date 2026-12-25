"""A city film cut section by section (phase955): the runs, the cache key, and
that joining sections keeps the clip-by-clip timeline."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))
sys.path.insert(0, str(REPO / "scripts" / "ken-burns"))

from sections import section_key, section_runs  # noqa: E402
from xfade import crossfade_total  # noqa: E402


def test_runs_follow_the_film_by_section():
    ordered = [
        {"bucket": "overview"},
        {"bucket": "history"},
        {"bucket": "schools"},
        {"bucket": "schools"},
        {"bucket": "downtown"},
        {"bucket": "daily"},
        {"bucket": "homes"},
    ]
    assert section_runs(ordered) == [
        ("about", [0, 1]),
        ("schools", [2, 3]),
        ("life", [4, 5]),
        ("homes", [6]),
    ]


def test_an_area_film_is_cut_by_its_own_sections():
    ordered = [{"bucket": b} for b in ("where", "where", "budget", "commute", "costs", "living")]
    assert section_runs(ordered) == [
        ("where", [0, 1]),
        ("budget", [2]),
        ("commute", [3]),
        ("costs", [4]),
        ("life", [5]),
    ]


def test_a_shot_with_no_chapter_joins_the_run_before_it():
    assert section_runs([{"bucket": "homes"}, {"bucket": None}]) == [("homes", [0, 1])]


def test_the_key_changes_with_a_clip_or_a_card_and_nothing_else():
    shots = [{"photo_id": "p1", "callout": {"big": "32 min"}, "label": "A"}]
    clip = {"id": "c1", "storage_path": "clips/p1-kenburns.mp4", "updated_at": "t1"}
    base = section_key("commute", shots, [clip], (1080, 1576), 0.5)
    assert base == section_key("commute", [{**shots[0], "label": "B"}], [clip], (1080, 1576), 0.5)
    assert base != section_key("commute", shots, [{**clip, "updated_at": "t2"}], (1080, 1576), 0.5)
    assert base != section_key(
        "commute", [{**shots[0], "callout": {"big": "31 min"}}], [clip], (1080, 1576), 0.5
    )
    assert base != section_key("commute", shots, [None], (1080, 1576), 0.5)


def test_joined_sections_run_as_long_as_the_clips_joined_one_by_one():
    durs = [4.0, 5.5, 4.5, 6.0, 5.0, 4.0]
    sections = [durs[:2], durs[2:5], durs[5:]]
    joined = crossfade_total([crossfade_total(s, 0.5) for s in sections], 0.5)
    assert abs(joined - crossfade_total(durs, 0.5)) < 1e-9
