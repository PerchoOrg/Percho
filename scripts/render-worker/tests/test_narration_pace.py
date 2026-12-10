"""A rushed take is slowed as a whole, never past the floor (phase868)."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from narration_timing import NARRATION_MIN_TEMPO, pace_tempo  # noqa: E402


def test_a_calm_take_plays_as_voiced():
    # Roswell's: 212 words in 97.9 s, 130 a minute.
    assert pace_tempo(212, 97.9) == 1.0


def test_a_rushed_take_is_slowed_to_the_target():
    # 160 a minute -> 140, at 0.875.
    tempo = pace_tempo(160, 60.0)
    assert tempo == 0.875
    assert round(160 / (60.0 / tempo) * 60) == 140
    # Milton's v2: 170 a minute would need 0.83 — held at the floor, 144.
    assert pace_tempo(236, 83.5) == NARRATION_MIN_TEMPO


def test_never_past_the_floor_and_nothing_without_words():
    assert pace_tempo(300, 60) == NARRATION_MIN_TEMPO
    assert pace_tempo(0, 10) == 1.0
    assert pace_tempo(10, 0) == 1.0
