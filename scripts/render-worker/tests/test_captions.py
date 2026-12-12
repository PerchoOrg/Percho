"""A spoken line as the phrases a phone shows, each with its seconds."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from captions import FIGURE_SLACK, MAX_CHARS, film_narration, line_cues, split_line  # noqa: E402

WOODSTOCK = (
    "Woodstock is an 1897 railroad city ranked first in Georgia, "
    "where Woodstock Downtown puts townhomes beside the tracks."
)


def test_each_line_is_filled_to_the_width_without_punctuation():
    assert split_line(WOODSTOCK) == [
        "Woodstock is an 1897 railroad",
        "city ranked first in Georgia",
        "where Woodstock Downtown puts",
        "townhomes beside the tracks",
    ]


def test_no_line_is_wider_than_one_line_and_no_word_is_lost():
    line = (
        "Waterhaven anchors daily life around a brick clubhouse, swimming pool, and "
        "dedicated tennis and pickleball courts. Stone fire pits gather neighbors "
        "outside, beside multi-story townhouses framing green outdoor space. Here, "
        "residential comfort pairs seamlessly with immediate access to quiet "
        "neighborhood waters."
    )
    lines = split_line(line)
    assert all(len(x) <= MAX_CHARS for x in lines)
    assert " ".join(lines).split() == [w.strip(",.") for w in line.split()]


def test_a_new_line_starts_with_each_sentence():
    assert split_line("It is quiet. It is near.") == ["It is quiet", "It is near"]


def test_commas_and_dashes_are_not_shown_but_a_decimal_point_is():
    assert split_line("Trails, a pond — and 2.5 acres.") == ["Trails a pond and 2.5 acres"]


def test_a_line_does_not_end_on_a_small_word_or_half_a_name():
    lines = split_line(
        "From Cumming City Center murals and Community Cup to The Ridge Steakhouse "
        "and Costco, GA-400 sits three minutes away."
    )
    assert not any(x.split()[-1] in {"and", "to", "the", "a"} for x in lines)
    assert "Community Cup" in " | ".join(lines).replace(" | ", " ")
    assert not any(x.endswith("Community") for x in lines)


def test_a_last_word_alone_is_evened_out_with_the_line_before():
    lines = split_line("Stone fire pits gather neighbors outside beside multi-story townhouses framing green outdoor space.")
    assert len(lines[-1].split()) > 1


def test_phrases_share_the_lines_time_by_their_letters():
    cues = line_cues(WOODSTOCK, 10.0, 9.0, max_chars=64)
    assert [c["text"] for c in cues] == split_line(WOODSTOCK, 64)
    assert cues[0]["start_s"] == 10.0 and cues[-1]["end_s"] == 19.0
    assert cues[0]["end_s"] == cues[1]["start_s"]
    assert 14.0 < cues[0]["end_s"] < 15.0


def test_a_boundary_moves_onto_a_pause_nearby():
    cues = line_cues(WOODSTOCK, 0.0, 9.0, silences=[(4.9, 5.1)], max_chars=64)
    assert cues[0]["end_s"] == 5.0


def test_a_pause_far_away_or_at_the_edge_is_left():
    far = line_cues(WOODSTOCK, 0.0, 9.0, silences=[(7.0, 7.2)], max_chars=64)
    assert far[0]["end_s"] == line_cues(WOODSTOCK, 0.0, 9.0, max_chars=64)[0]["end_s"]
    cues = line_cues("Here we are now, all of us together again.", 0.0, 1.0, silences=[(0.3, 0.34)])
    assert all(c["end_s"] > c["start_s"] for c in cues)


def test_an_empty_line_has_no_cues():
    assert line_cues("", 0.0, 3.0) == []
    assert line_cues("Words.", 0.0, 0.0) == []


def test_a_voiced_cut_carries_the_cues_of_what_it_said():
    cues = [{"start_s": 0.0, "end_s": 2.0, "text": "Here."}]
    out = film_narration({"voice": "Kore", "segments": [{"text": "Here."}]}, cues)
    assert out == {"voice": "Kore", "segments": [{"text": "Here."}], "cues": cues}


def test_cues_copied_from_another_cut_are_replaced_or_dropped():
    old = {"voice": "Kore", "segments": [], "cues": [{"start_s": 0.0, "end_s": 1.0, "text": "Old."}]}
    new = [{"start_s": 0.5, "end_s": 1.5, "text": "New."}]
    assert film_narration(old, new)["cues"] == new
    assert "cues" not in film_narration(old, [])


def test_a_spoken_figure_stays_on_one_line():
    lines = split_line(
        "At The Woodlands, median home value nears four hundred forty thousand dollars, "
        "topping Georgia's. Median income tops one hundred three thousand, beating Georgia's."
    )
    assert "four hundred forty thousand dollars" in lines
    assert any("one hundred three thousand" in x for x in lines)
    assert all(len(x) <= MAX_CHARS + FIGURE_SLACK for x in lines)


def test_a_name_stays_on_one_line():
    lines = split_line("The Forsyth County Public Library welcomes visitors under banner displays.")
    assert lines[0] == "The Forsyth County Public Library"
