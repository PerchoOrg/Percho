"""A spoken line as the phrases a phone shows, each with its seconds."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from captions import MAX_CHARS, line_cues, split_line  # noqa: E402

WOODSTOCK = (
    "Woodstock is an 1897 railroad city ranked first in Georgia, "
    "where Woodstock Downtown puts townhomes beside the tracks."
)


def test_a_line_is_cut_at_its_punctuation():
    assert split_line(WOODSTOCK) == [
        "Woodstock is an 1897 railroad city ranked first in Georgia,",
        "where Woodstock Downtown puts townhomes beside the tracks.",
    ]


def test_no_phrase_is_longer_than_two_lines_and_no_word_is_lost():
    line = (
        "Waterhaven anchors daily life around a brick clubhouse, swimming pool, and "
        "dedicated tennis and pickleball courts. Stone fire pits gather neighbors "
        "outside, beside multi-story townhouses framing green outdoor space. Here, "
        "residential comfort pairs seamlessly with immediate access to quiet "
        "neighborhood waters."
    )
    phrases = split_line(line)
    assert all(len(p) <= MAX_CHARS for p in phrases)
    assert " ".join(phrases) == line


def test_a_short_opening_is_shown_with_what_follows():
    phrases = split_line("Here, residential comfort pairs seamlessly with immediate access to quiet waters.")
    assert phrases[0].startswith("Here, residential")


def test_a_sentence_ends_its_phrase():
    assert split_line("It is quiet. It is near.") == ["It is quiet.", "It is near."]


def test_a_figure_stays_with_what_it_counts():
    phrases = split_line("From Parkview at Towne Lake, downtown Atlanta is about forty minutes off-peak and an hour at rush.")
    assert not any(p.endswith("forty") for p in phrases)


def test_phrases_share_the_lines_time_by_their_letters():
    cues = line_cues(WOODSTOCK, 10.0, 9.0)
    assert [c["text"] for c in cues] == split_line(WOODSTOCK)
    assert cues[0]["start_s"] == 10.0 and cues[-1]["end_s"] == 19.0
    assert cues[0]["end_s"] == cues[1]["start_s"]
    assert 14.0 < cues[0]["end_s"] < 15.0


def test_a_boundary_moves_onto_a_pause_nearby():
    cues = line_cues(WOODSTOCK, 0.0, 9.0, silences=[(4.9, 5.1)])
    assert cues[0]["end_s"] == 5.0


def test_a_pause_far_away_or_at_the_edge_is_left():
    assert line_cues(WOODSTOCK, 0.0, 9.0, silences=[(7.0, 7.2)])[0]["end_s"] == line_cues(WOODSTOCK, 0.0, 9.0)[0]["end_s"]
    cues = line_cues("Here we are now, all of us together again.", 0.0, 1.0, silences=[(0.3, 0.34)])
    assert all(c["end_s"] > c["start_s"] for c in cues)


def test_an_empty_line_has_no_cues():
    assert line_cues("", 0.0, 3.0) == []
    assert line_cues("Words.", 0.0, 0.0) == []
