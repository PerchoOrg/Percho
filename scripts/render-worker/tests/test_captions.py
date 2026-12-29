"""A spoken line as the phrases a phone shows, each with its seconds."""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from captions import MAX_EM, film_narration, line_cues, split_line, text_width, with_extras  # noqa: E402

WOODSTOCK = (
    "Woodstock is an 1897 railroad city ranked first in Georgia, "
    "where Woodstock Downtown puts townhomes beside the tracks."
)
WATERHAVEN = (
    "Waterhaven anchors daily life around a brick clubhouse, swimming pool, and "
    "dedicated tennis and pickleball courts. Stone fire pits gather neighbors "
    "outside, beside multi-story townhouses framing green outdoor space. Here, "
    "residential comfort pairs seamlessly with immediate access to quiet "
    "neighborhood waters."
)


def test_no_line_is_wider_than_the_card_and_no_word_is_lost():
    lines = split_line(WATERHAVEN)
    assert all(text_width(x) <= MAX_EM for x in lines)
    assert " ".join(lines).split() == [w.strip(",.") for w in WATERHAVEN.split()]


def test_each_line_is_filled_and_the_remainder_is_the_last():
    # Not even halves: the first line takes all it can, the rest follows.
    lines = split_line("Stone fire pits gather neighbors outside beside multi-story townhouses framing green outdoor space.")
    assert lines[0] == "Stone fire pits gather neighbors"
    assert text_width(lines[0] + " outside") > MAX_EM
    assert text_width(lines[-1]) == min(text_width(x) for x in lines)
    assert split_line("It is quiet here.") == ["It is quiet here"]


def test_a_new_line_starts_with_each_sentence():
    assert split_line("It is quiet. It is near.") == ["It is quiet", "It is near"]


def test_commas_and_dashes_are_not_shown_but_a_decimal_point_is():
    assert split_line("Trails, a pond — and 2.5 acres.", 10 * MAX_EM) == ["Trails a pond and 2.5 acres"]


def test_a_line_does_not_end_on_a_small_word_or_half_a_name():
    lines = split_line(
        "From Cumming City Center murals and Community Cup to The Ridge Steakhouse "
        "and Costco, GA-400 sits three minutes away."
    )
    assert not any(x.split()[-1] in {"and", "to", "the", "a"} for x in lines)
    assert "Community Cup" in " | ".join(lines).replace(" | ", " ")
    assert not any(x.endswith("Community") for x in lines)


def test_a_last_word_is_not_left_alone():
    lines = split_line("Stone fire pits gather neighbors outside beside multi-story townhouses framing green outdoor space.")
    assert all(len(x.split()) > 1 for x in lines)


TWO = "Woodstock is an 1897 railroad city. Woodstock Downtown puts its townhomes beside the tracks."


def test_phrases_share_the_lines_time_by_their_letters():
    cues = line_cues(TWO, 10.0, 9.0)
    assert [c["text"] for c in cues] == split_line(TWO)
    assert cues[0]["start_s"] == 10.0 and cues[-1]["end_s"] == 19.0
    assert all(a["end_s"] == b["start_s"] for a, b in zip(cues, cues[1:]))
    wide = line_cues(TWO, 10.0, 9.0, max_em=4 * MAX_EM)
    assert [c["text"] for c in wide] == [
        "Woodstock is an 1897 railroad city",
        "Woodstock Downtown puts its townhomes beside the tracks",
    ]
    assert 13.0 < wide[0]["end_s"] < 14.0


def test_a_boundary_moves_onto_a_pause_nearby():
    cues = line_cues(TWO, 0.0, 9.0, silences=[(3.7, 3.9)], max_em=4 * MAX_EM)
    assert cues[0]["end_s"] == 3.8


def test_a_pause_far_away_or_at_the_edge_is_left():
    far = line_cues(TWO, 0.0, 9.0, silences=[(7.0, 7.2)], max_em=4 * MAX_EM)
    assert far[0]["end_s"] == line_cues(TWO, 0.0, 9.0, max_em=4 * MAX_EM)[0]["end_s"]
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


def test_a_spoken_figure_is_shown_in_digits_on_one_line():
    lines = split_line(
        "At The Woodlands, median home value nears four hundred forty thousand dollars, "
        "topping Georgia's. Median income tops one hundred three thousand, beating Georgia's."
    )
    text = " | ".join(lines)
    assert "$440,000" in text and "103,000" in text
    assert "thousand" not in text
    assert all(text_width(x) <= MAX_EM for x in lines)


def test_figures_in_digits():
    cases = {
        "a city of eighteen thousand": "a city of 18,000",
        "grew forty-four percent": "grew 44%",
        "worth four hundred eighty-five thousand dollars": "worth $485,000",
        "a median of seventeen hundred dollars a month": "a median of $1,700 a month",
        "some twenty-three hundred businesses": "some 2,300 businesses",
        "a sixty-two million dollar stadium": "a $62 million stadium",
        "planned in the nineteen sixties": "planned in the 1960s",
        "restored nineteenth-century storefronts": "restored 19th-century storefronts",
        "the one-acre Brown Park": "the 1-acre Brown Park",
        "forty-six three-story townhomes": "46 three-story townhomes",
        # Without the hyphen (phase1263: North Springs read "20 four hours").
        "free parking for under twenty four hours": "free parking for under 24 hours",
        "Freedom Park's thirty eight acres": "Freedom Park's 38 acres",
        "built in nineteen twenty four": "built in 1924",
        "seven days a week": "7 days a week",
        "about a hundred acres": "about 100 acres",
    }
    for spoken, shown in cases.items():
        assert " ".join(split_line(spoken, 10 * MAX_EM)) == shown, spoken


def test_words_that_are_not_figures_stay_words():
    for line in (
        "one of the oldest parks",
        "Technology Park came first",
        "nearly half the homes",
        "a second downtown park",
    ):
        assert " ".join(split_line(line, 10 * MAX_EM)) == line


def test_a_comma_before_a_figure_is_kept():
    lines = split_line("Atlanta is 30 miles down Interstate 85: forty-eight minutes, seventy-two at rush hour.", 10 * MAX_EM)
    assert lines == ["Atlanta is 30 miles down Interstate 85", "48 minutes, 72 at rush hour"]


def test_a_figure_takes_as_long_as_it_is_to_say():
    # "$408,000" is shown in 6 letters but said in 30.
    cues = line_cues(
        "The median home is worth four hundred eight thousand dollars. It is quiet here.",
        0.0,
        10.0,
    )
    first = [c for c in cues if "$408,000" in c["text"]][0]
    assert first["end_s"] - first["start_s"] > 3.0


def test_a_semicolon_or_colon_starts_a_line_and_an_abbreviation_is_not_a_sentence():
    assert split_line("Technology Park came first; businesses followed.", 10 * MAX_EM) == [
        "Technology Park came first",
        "businesses followed",
    ]
    assert split_line("U.S. News ranks it first.", 10 * MAX_EM) == ["U.S. News ranks it first"]


def test_a_middle_initial_is_not_a_sentence_and_keeps_its_dot():
    assert split_line("The Crawford W. Long Museum marks his 1842 surgery.", 10 * MAX_EM) == [
        "The Crawford W. Long Museum marks his 1842 surgery"
    ]


def test_zero_a_half_and_a_year_said_in_halves():
    cases = {
        "the zero-entry pool": "the zero-entry pool",
        "zero percent down": "0% down",
        "within three and a half miles": "within 3.5 miles",
        "one and a half acres": "1.5 acres",
        "two and a half percent": "2.5%",
        "nearly half the homes": "nearly half the homes",
        "opened in nineteen ninety-eight": "opened in 1998",
        "eighteen hundred dollars": "$1,800",
    }
    for spoken, shown in cases.items():
        assert " ".join(split_line(spoken, 10 * MAX_EM)) == shown, spoken


def test_a_name_is_not_cut_when_the_line_can_hold_it():
    lines = split_line("Turtles swim beneath the wooden pier at Sims Lake Park every summer morning.")
    assert any("Sims Lake Park" in x for x in lines)
    lines = split_line("Morning mist drifts in over Settles Bridge Park and its truss bridge.")
    assert any("Settles Bridge Park" in x for x in lines)


def test_a_hundred_and_fifty_is_one_figure():
    for spoken, shown in [
        ("over a hundred and fifty independent vendors.", "over 150 independent vendors"),
        ("All two hundred and eighty-three homes share the pool.", "All 283 homes share the pool"),
        ("by day it nearly doubles to one hundred and twenty-two thousand people.", "by day it nearly doubles to 122,000 people"),
        ("the neighborhood’s hundred and five acres.", "the neighborhood’s 105 acres"),
        ("between a hundred and two hundred homes.", "between 100 and 200 homes"),
        ("a hundred and a few more.", "100 and a few more"),
    ]:
        assert " ".join(split_line(spoken, 10 * MAX_EM)) == shown, spoken


def test_a_cue_says_where_a_sentence_starts_and_how_it_is_written():
    text = "You can swim here, play pickleball on one of four courts, or play tennis. It is quiet."
    cues = line_cues(text, 0.0, 9.0)
    assert [c["text"] for c in cues if c.get("starts")] == [cues[0]["text"], "It is quiet"]
    said = [c.get("punctuated", c["text"]) for c in cues]
    assert " ".join(said) == "You can swim here, play pickleball on one of 4 courts, or play tennis It is quiet"
    assert all("," not in c["text"] for c in cues)


def test_stored_cues_take_the_same_extras_or_are_refused():
    text = "You can swim here, play pickleball on one of four courts, or play tennis."
    cues = line_cues(text, 3.0, 9.0)
    bare = [{k: c[k] for k in ("start_s", "end_s", "text")} for c in cues]
    assert with_extras([text], bare) == cues
    assert with_extras([text], bare[:-1]) is None
    # The film had no room for its last line, which was not said.
    assert with_extras([text, "It is quiet."], bare) == cues
