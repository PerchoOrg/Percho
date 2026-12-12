"""Subtitles — the narrator's words, cut into what fits on screen and timed.

Its own module for the same reason `narration_timing.py` is: arithmetic that
decides whether the film is right, testable without a worker environment.

A narration line is a sentence or three, eight to twenty seconds of speech —
too much to show at once. It is cut into phrases at its punctuation, a long
phrase again between words, and each phrase is given the share of the line's
time its letters are of the line's letters. Where the voice is known to have
paused (`silences`, measured on the line's own audio) a boundary that falls
near a pause is moved onto it, so a phrase changes when the voice breathes.

The phone draws these (the words are not in the pixels), so what is returned is
text and seconds on the finished film's clock.
"""

from __future__ import annotations

import re
from typing import Any

#: A phrase is at most this many characters: two lines in the card's lower
#: left, beside its round buttons, at 16 pt (owner's pick off
#: `/demos/film-subtitles-v2`, phase978).
MAX_CHARS = 52
#: A boundary moves onto a measured pause no further away than this.
SNAP_S = 0.6
#: A pause is not taken when it would leave a phrase on screen less than this.
MIN_CUE_S = 0.6
#: A clause shorter than this ("Here,", "Steps away,") is shown with the next.
SHORT_CLAUSE = 18
#: Words a phrase should not end on when it is cut between words.
_WEAK_ENDS = frozenset(
    "a an the of in on at to for and or but with by from as its their near over under "
    "about into than that while where is are".split()
)

#: A figure is not cut from what it counts ("forty / minutes").
_NUMBER = re.compile(
    r"^(\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|"
    r"\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|"
    r"million|half)(-\w+)?$",
    re.IGNORECASE,
)

_CLAUSE_END = re.compile(r"(?<=[,;:.!?—])\s+")


def _letters(text: str) -> int:
    return max(1, sum(1 for ch in text if ch.isalnum()))


def _cut_long(words: list[str], max_chars: int) -> list[str]:
    """One clause too long for a phrase, cut between words into even parts."""
    text = " ".join(words)
    if len(text) <= max_chars or len(words) < 2:
        return [text]
    parts = -(-len(text) // max_chars)
    target = len(text) / parts
    # The cut nearest an even share that does not leave a weak word hanging.
    best, best_cost = 1, float("inf")
    run = 0
    for i, word in enumerate(words[:-1], start=1):
        run += len(word) + (1 if i > 1 else 0)
        cost = abs(run - target)
        bare = word.strip(",.;:")
        if bare.lower() in _WEAK_ENDS or _NUMBER.match(bare):
            cost += max_chars / 4
        # A name is not cut in two ("Community / Cup").
        if i > 1 and bare[:1].isupper() and words[i][:1].isupper() and bare == word:
            cost += max_chars / 4
        if run > max_chars:
            cost += max_chars
        if cost < best_cost:
            best, best_cost = i, cost
    return [" ".join(words[:best]), *_cut_long(words[best:], max_chars)]


def split_line(text: str, max_chars: int = MAX_CHARS) -> list[str]:
    """A spoken line as the phrases shown one after another. PURE."""
    clauses: list[str] = []
    lead = ""
    for clause in (c for c in _CLAUSE_END.split(" ".join(text.split())) if c):
        clause = f"{lead} {clause}".strip()
        lead = ""
        if len(clause) < SHORT_CLAUSE and not re.search(r"[.!?]$", clause):
            lead = clause
        else:
            clauses.append(clause)
    if lead:
        clauses.append(lead)
    phrases: list[str] = []
    for clause in clauses:
        if phrases and len(phrases[-1]) + 1 + len(clause) <= max_chars and not re.search(
            r"[.!?]$", phrases[-1]
        ):
            phrases[-1] = f"{phrases[-1]} {clause}"
        else:
            phrases.extend(_cut_long(clause.split(), max_chars))
    return phrases


def line_cues(
    text: str,
    start: float,
    dur: float,
    silences: list[tuple[float, float]] | None = None,
    max_chars: int = MAX_CHARS,
) -> list[dict[str, Any]]:
    """One line's phrases with their seconds on the film's clock. PURE.

    `start` and `dur` are where the line was placed and how long it is spoken;
    `silences` are the (start, end) pauses inside the line's own audio, counted
    from the line's first sample.
    """
    phrases = split_line(text, max_chars)
    if not phrases or dur <= 0:
        return []
    total = sum(_letters(p) for p in phrases)
    bounds = [0.0]
    for phrase in phrases[:-1]:
        bounds.append(bounds[-1] + dur * _letters(phrase) / total)
    bounds.append(dur)
    pauses = [(s + e) / 2 for s, e in silences or [] if 0.05 < s and e < dur - 0.05]
    for i in range(1, len(bounds) - 1):
        near = min(pauses, key=lambda p: abs(p - bounds[i]), default=None)
        if (
            near is not None
            and abs(near - bounds[i]) <= SNAP_S
            and bounds[i - 1] + MIN_CUE_S < near < bounds[i + 1] - MIN_CUE_S
        ):
            bounds[i] = near
            pauses.remove(near)
    return [
        {
            "start_s": round(start + bounds[i], 2),
            "end_s": round(start + bounds[i + 1], 2),
            "text": phrase,
        }
        for i, phrase in enumerate(phrases)
        if bounds[i + 1] > bounds[i]
    ]


def film_narration(narration: dict[str, Any], cues: list[dict[str, Any]]) -> dict[str, Any]:
    """The assembly's narration with the subtitles of what was spoken. PURE.

    A cut copied from another (a re-cut, phase613) arrives with that cut's
    `cues`; when it is voiced again they are replaced, and when nothing was
    voiced (no script, a Spotlight's own voice) they are dropped, so a film
    never shows words it does not say.
    """
    rest = {k: v for k, v in narration.items() if k != "cues"}
    return {**rest, "cues": cues} if cues else rest
