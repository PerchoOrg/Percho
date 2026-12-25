"""A film's shots are its own (phase1311): the file a shot plays.

The cases are in `fixtures/clip_lookup_cases.json`, which the web's twin
(`apps/web/lib/poi/clip-files.test.ts`) reads too: `generate` decides which
kept file to reuse and the worker which one to play, and the two must agree.
"""

import hashlib
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import clip_files  # noqa: E402

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "clip_lookup_cases.json").read_text())


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda c: c["name"])
def test_the_clip_a_shot_plays(case):
    clip, how = clip_files.clip_for_shot(case["shot"], case["ready"], case["kept"], case["city"])
    assert how == case["how"]
    assert (clip or {}).get("storage_path") == case["path"]


def test_a_kept_file_is_named_by_what_it_was_rendered_from():
    photo = "11111111-2222-3333-4444-555555555555"
    key = FIXTURE["paths"][0]["key"]
    path = clip_files.kept_path(photo, "kenburns", key)
    assert path == f"clips/{photo}-kenburns-{hashlib.sha1(key.encode()).hexdigest()[:12]}.mp4"
    # Another length of the same photo is another file; the same key, the same file.
    assert clip_files.kept_path(photo, "kenburns", key.replace("d=3.50", "d=5.50")) != path
    assert clip_files.kept_path(photo, "kenburns", key) == path


def test_a_row_with_no_key_keeps_the_path_it_always_had():
    assert clip_files.kept_path("p1", "depthflow", None) == "clips/p1-depthflow.mp4"
    assert clip_files.kept_path("p1", "depthflow", "") == "clips/p1-depthflow.mp4"


def test_a_variant_is_engine_move_and_length():
    key = "c=1080x1576|e=kenburns|m=push_in|d=3.50|p=2026-12-01T00:00:00+00:00|b=0.1,0.2,0.3,0.4:place"
    assert clip_files.variant_of_key(key) == ("kenburns", "push_in", "3.50")
    assert clip_files.variant_of_key("c=1080x1576|e=footage|m=-|d=4.00|p=-") == ("footage", "-", "4.00")
    assert clip_files.variant_of_key(None) is None
    assert clip_files.variant_of_key("") is None
    shot = {"engine": "kenburns", "move": "push_in", "duration_s": 3.5}
    assert clip_files.variant_of_shot(shot) == ("kenburns", "push_in", "3.50")
    # The scheduler's lengths are floats: 3.4999 is the 3.50 the key was written with.
    assert clip_files.variant_of_shot({**shot, "duration_s": 3.4999}) == ("kenburns", "push_in", "3.50")
    assert clip_files.variant_of_shot({"engine": "footage", "duration_s": 4}) == ("footage", "-", "4.00")
    assert clip_files.variant_of_shot({"engine": "kenburns"}) is None


def test_a_length_is_written_as_the_key_writes_it():
    # `renderKey` is JavaScript's toFixed(2): a tie goes up. Python's own
    # formatting would say 2.62 and the shot would miss its kept file.
    assert clip_files.two_places(2.625) == "2.63"
    assert clip_files.two_places(0.125) == "0.13"
    assert clip_files.two_places(3) == "3.00"
    assert clip_files.two_places(3.5) == "3.50"
    assert clip_files.two_places(2.675) == "2.67"  # not a tie: 2.675 is a hair under in binary
    assert clip_files.two_places(10.0) == "10.00"


def test_a_kept_clip_carries_when_its_file_was_made():
    case = FIXTURE["cases"][2]
    clip, _ = clip_files.clip_for_shot(case["shot"], case["ready"], case["kept"], False)
    # A city film's kept sections are keyed by the clip's file and its date.
    assert clip["updated_at"] == "2026-12-20T10:00:00+00:00"
    assert clip["id"] == "r1"


def test_a_render_is_filed_under_what_was_rendered():
    key = "c=1080x1576|e=kenburns|m=push_in|d=3.50|p=2026-12-01T00:00:00+00:00|b=0.1,0.2,0.3,0.4:place"
    # The row's key says what was rendered: it stands.
    assert clip_files.key_for_render(key, "kenburns", "push_in", 3.5) == key
    # Another film wrote its length and move onto the waiting row: the file is
    # that film's, and is filed as such — canvas, photo version and box kept.
    other = clip_files.key_for_render(key, "kenburns", "pull_back", 5.5)
    assert other == key.replace("m=push_in", "m=pull_back").replace("d=3.50", "d=5.50")
    assert clip_files.variant_of_key(other) == ("kenburns", "pull_back", "5.50")
    # No move on the row is the key's "-".
    assert clip_files.key_for_render("c=1080x1576|e=footage|m=-|d=4.00|p=-", "footage", None, 4.0) == (
        "c=1080x1576|e=footage|m=-|d=4.00|p=-"
    )
    assert clip_files.key_for_render("c=1080x1576|e=footage|m=-|d=4.00|p=-", "footage", None, 6) == (
        "c=1080x1576|e=footage|m=-|d=6.00|p=-"
    )
    # A row with no key has none.
    assert clip_files.key_for_render(None, "kenburns", "push_in", 3.5) is None
    # A key missing a part gets it.
    assert clip_files.variant_of_key(clip_files.key_for_render("c=1x1|e=kenburns", "kenburns", None, 3)) == (
        "kenburns", "-", "3.00"
    )
