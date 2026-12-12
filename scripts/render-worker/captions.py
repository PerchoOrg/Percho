"""Subtitles — the narrator's words, cut into what fits on screen and timed.

Its own module for the same reason `narration_timing.py` is: arithmetic that
decides whether the film is right, testable without a worker environment.

A narration line is a sentence or three, eight to twenty seconds of speech —
too much to show at once. It is shown a line at a time, each line filled as
far as the card's width allows (owner, 2026-12-12: 「尽量一行写满 不用逗号啥的」):
a new line only where a sentence ends or the width runs out, and no commas or
full stops on screen. Each line is given the share of the spoken line's time
its letters are of the whole. Where the voice is known to have paused
(`silences`, measured on the line's own audio) a boundary that falls near a
pause is moved onto it, so a line changes when the voice breathes.

The phone draws these (the words are not in the pixels), so what is returned is
text and seconds on the finished film's clock.
"""

from __future__ import annotations

import re
from typing import Any

#: A line is at most this many characters: one line in the card's lower left,
#: beside its round buttons, at 16 pt — about 256 pt on a 390-wide phone, 296
#: on the owner's 430. The phone shrinks a line a little rather than wrap it.
MAX_CHARS = 32
#: A line ending on a small word or a number is ended a word early, unless that
#: leaves it shorter than this share of the width.
MIN_FILL = 0.4
#: A last line shorter than this share of the width is evened out with the one
#: before it.
SHORT_LAST = 0.4
#: A spoken figure kept whole may run this many characters past the width; the
#: phone shrinks such a line a little rather than cut the figure.
FIGURE_SLACK = 4
#: A boundary moves onto a measured pause no further away than this.
SNAP_S = 0.6
#: A pause is not taken when it would leave a phrase on screen less than this.
MIN_CUE_S = 0.6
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

_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
#: Punctuation at a word's edges, which is not shown; a decimal point inside a
#: number, an apostrophe and a hyphen stay.
_EDGE_PUNCT = ",;:.!?\"“”‘’()"


def _letters(text: str) -> int:
    return max(1, sum(1 for ch in text if ch.isalnum()))


def _shown(word: str) -> str:
    """A word as shown: edge punctuation gone."""
    return word.strip(_EDGE_PUNCT)


def _bad_end(word: str, following: str | None) -> bool:
    """A line should not end here: a small word, a figure, half of a name."""
    last = word.split()[-1]
    if last.lower() in _WEAK_ENDS or _NUMBER.match(last):
        return True
    return bool(following) and word[:1].isupper() and following[:1].isupper()


def _fill(words: list[str], max_chars: int) -> list[str]:
    """Words into lines, each as full as `max_chars` allows."""
    lines: list[list[str]] = []
    cur: list[str] = []
    for word in words:
        if cur and len(" ".join([*cur, word])) > max_chars:
            moved: list[str] = []
            while (
                len(cur) > 1
                and _bad_end(cur[-1], moved[0] if moved else word)
                and len(" ".join(cur[:-1])) >= MIN_FILL * max_chars
            ):
                moved.insert(0, cur.pop())
            # Moving words down must not make the next line too wide.
            if moved and len(" ".join([*moved, word])) > max_chars + FIGURE_SLACK:
                cur.extend(moved)
                moved = []
            lines.append(cur)
            cur = [*moved, word]
        else:
            cur.append(word)
    if cur:
        lines.append(cur)
    # A last line of a word or two is evened out with the one before it.
    if len(lines) >= 2 and len(" ".join(lines[-1])) < SHORT_LAST * max_chars:
        both = [*lines[-2], *lines[-1]]
        best, best_cost = None, float("inf")
        for k in range(1, len(both)):
            head, tail = " ".join(both[:k]), " ".join(both[k:])
            if len(head) > max_chars or len(tail) > max_chars:
                continue
            cost = abs(len(head) - len(tail)) + (max_chars if _bad_end(both[k - 1], both[k]) else 0)
            if cost < best_cost:
                best, best_cost = k, cost
        if best is not None:
            lines[-2:] = [both[:best], both[best:]]
    return [" ".join(line) for line in lines]


def _units(sentence: str, max_chars: int) -> list[str]:
    """A sentence's words as shown, a name kept as one unit, and a spoken figure
    with the word it counts: "four hundred forty thousand dollars" is not cut across two
    lines. A figure takes the next word only when nothing stands between them
    ("one hundred three thousand, beating" keeps "beating" apart)."""
    raw = [w for w in sentence.replace("—", " ").replace("–", " ").split() if _shown(w)]
    out: list[str] = []
    i = 0
    while i < len(raw):
        j = i
        while j < len(raw) and _NUMBER.match(_shown(raw[j])):
            j += 1
        if j == i:
            # A name ("Forsyth County Public Library") is one unit too, cut at
            # a comma: two or more capitalised words in a row.
            while j < len(raw) and _shown(raw[j])[:1].isupper():
                j += 1
                if raw[j - 1][-1] in _EDGE_PUNCT:
                    break
            if j - i >= 2:
                shown = " ".join(_shown(w) for w in raw[i:j])
                # Whole, or word by word — never a name's tail grouped apart.
                if len(shown) <= max_chars + FIGURE_SLACK:
                    out.append(shown)
                else:
                    out.extend(_shown(w) for w in raw[i:j])
                i = j
                continue
            j = i
        if j > i:
            counted = j < len(raw) and raw[j - 1][-1] not in _EDGE_PUNCT
            tries = ([raw[i : j + 1]] if counted else []) + [raw[i:j]]
            for group in tries:
                shown = " ".join(_shown(w) for w in group)
                if len(shown) <= max_chars + FIGURE_SLACK:
                    out.append(shown)
                    i += len(group)
                    break
            else:
                out.extend(_shown(w) for w in raw[i:j])
                i = j
            continue
        out.append(_shown(raw[i]))
        i += 1
    return out


def split_line(text: str, max_chars: int = MAX_CHARS) -> list[str]:
    """A spoken line as the lines shown one after another. PURE.

    A sentence starts a new line; inside one, lines are filled to the width.
    """
    out: list[str] = []
    for sentence in _SENTENCE_END.split(" ".join(text.split())):
        words = _units(sentence, max_chars)
        if words:
            out.extend(_fill(words, max_chars))
    return out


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
