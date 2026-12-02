"""A film voiced in one TTS request is cut back into its lines, or refused."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from narration_timing import FILM_PAUSE_MARK, film_script, split_film_audio  # noqa: E402

LINES = ["one two three four five six", "seven eight nine ten eleven twelve", "a b c d e f"]


def test_the_script_puts_the_pause_mark_between_lines():
    assert film_script(["A.", "B."]) == f"A.{FILM_PAUSE_MARK}B."


def test_the_longest_pauses_are_the_gaps_between_lines():
    # Three lines of ~3 s, 1.4 s between them, a 0.5 s breath inside the second.
    silences = [(3.0, 4.4), (5.5, 6.0), (7.4, 8.8)]
    assert split_film_audio(silences, 11.8, LINES) == [(0.0, 3.0), (4.4, 7.4), (8.8, 11.8)]


def test_leading_and_trailing_silence_are_not_gaps():
    silences = [(0.0, 1.5), (4.5, 5.9), (8.9, 10.3), (13.3, 15.0)]
    spans = split_film_audio(silences, 15.0, LINES)
    assert spans is not None and len(spans) == 3


def test_refused_when_a_gap_is_no_longer_than_a_breath():
    silences = [(3.0, 3.6), (5.5, 6.0), (7.4, 8.8)]
    assert split_film_audio(silences, 11.8, LINES) is None


def test_refused_when_there_are_too_few_pauses():
    assert split_film_audio([(3.0, 4.4)], 11.8, LINES) is None


def test_refused_when_a_line_is_far_too_short_for_its_words():
    # The second "line" lasts 0.4 s for six words: two lines were merged elsewhere.
    silences = [(6.0, 7.4), (7.8, 9.2)]
    assert split_film_audio(silences, 12.2, LINES) is None


def test_one_line_is_the_whole_audio():
    assert split_film_audio([], 4.0, ["just one"]) == [(0.0, 4.0)]
