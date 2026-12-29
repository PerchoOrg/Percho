"""Subtitles — the narrator's words, cut into what fits on screen and timed.

Its own module for the same reason `narration_timing.py` is: arithmetic that
decides whether the film is right, testable without a worker environment.

A narration line is a sentence or three, eight to twenty seconds of speech —
too much to show at once. It is shown a line at a time (owner, 2026-12-12:
「尽量一行写满 不用逗号啥的」; 2026-12-20: 「尽量占满一整行 剩余的一行」, and the
face down to 15 pt off `/demos/film-subtitles-v11` so a line holds more):

- a sentence starts a new line; inside one, each line is FILLED as far as the
  card's width goes and the sentence's remainder is its last line. Width is
  measured in the subtitle's own face (`_ADVANCE`), not counted in
  characters, so no line is wider than the card and the phone never has to
  shrink one;
- a line does not end on a small word, between a figure and what it counts,
  or inside a name, and a sentence's last word is not left alone, where a
  little less on the line (or, at most, one more line) avoids it; it prefers
  to end where the script has a comma;
- no commas or full stops in a line's text; a semicolon or colon starts a new
  line. The phone lays the lines again to its own width (phase1451), so each
  one also says whether it starts a sentence and, where the script has commas,
  how it is written with them (owner, 2026-12-29: 「加」);
- a figure the script spells out for the voice is shown in digits (owner,
  2026-12-13: 「数字应该用阿拉伯数字」): "four hundred eight thousand dollars" is
  "$408,000", "forty-four percent" "44%", "nineteenth-century" "19th-century".
  "two and a half" is "2.5", "a hundred and fifty" "150". A lone "one" ("one of the oldest"), "zero"
  ("a zero-entry pool") and "half" stay words.

Each line is given the share of the spoken line's time its SPOKEN letters are
of the whole — "$408,000" takes as long as "four hundred eight thousand
dollars" does to say. Where the voice is known to have paused (`silences`,
measured on the line's own audio) a boundary that falls near a pause is moved
onto it, so a line changes when the voice breathes.

The phone draws these (the words are not in the pixels), so what is returned is
text and seconds on the finished film's clock.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

#: The subtitle face's advance widths, in ems: New York semibold (600), the
#: app's display serif, at 15 pt as the phone draws the line (owner's pick,
#: 2026-12-20, `/demos/film-subtitles-v11`). Measured from the system's
#: `NewYork.ttf` in Chrome at 15 px, optical size included (the same way gave
#: the 19 pt table to 0.003 em); the font's `trak` table adds nothing at 15 pt.
#: A character not listed counts as `_ADVANCE_OTHER`.
_ADVANCE = {
    **dict(zip("0123456789", (0.666, 0.442, 0.524, 0.58, 0.615, 0.563, 0.625, 0.498, 0.625, 0.625))),
    **dict(zip(
        "abcdefghijklmnopqrstuvwxyz",
        (0.58, 0.627, 0.529, 0.641, 0.559, 0.38, 0.584, 0.67, 0.332, 0.317, 0.612, 0.332, 0.991,
         0.67, 0.626, 0.638, 0.628, 0.472, 0.501, 0.389, 0.651, 0.536, 0.834, 0.562, 0.534, 0.495),
    )),
    **dict(zip(
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        (0.699, 0.707, 0.7, 0.776, 0.655, 0.607, 0.768, 0.837, 0.38, 0.348, 0.72, 0.605, 0.943,
         0.779, 0.835, 0.675, 0.835, 0.708, 0.602, 0.687, 0.747, 0.698, 1.082, 0.708, 0.669, 0.623),
    )),
    " ": 0.247, "$": 0.557, "%": 1.004, "&": 0.806, "'": 0.264, "’": 0.28, "-": 0.395,
    ".": 0.28, ",": 0.28, "/": 0.352, "é": 0.559, "ñ": 0.67,
}
_ADVANCE_OTHER = 0.6
#: A line is at most this wide, in ems of the face: the card's lower left
#: beside its round buttons on a 390-wide phone is 246 pt (358 card − 24 left −
#: 88 for the buttons), at 15 pt. Wider phones show the same lines with air.
MAX_EM = 246 / 15
#: A boundary moves onto a measured pause no further away than this.
SNAP_S = 0.6
#: A pause is not taken when it would leave a phrase on screen less than this.
MIN_CUE_S = 0.6
#: What a bad place to end a line costs, and what ending at a comma saves, in
#: the cutter's units (how far a line falls short of the full width, as a share
#: of it, squared): ending on "the" is as bad as a line half empty, a name cut
#: in two or a sentence's last word alone as one 70% empty, and one line more
#: than the fewest as one 45% empty.
_BAD_END_COST = 0.25
_NAME_CUT_COST = 0.5
_LONE_WORD_COST = 0.5
_PAUSE_SAVING = 0.01
_EXTRA_LINE_COST = 0.2
#: Words a phrase should not end on when it is cut between words.
_WEAK_ENDS = frozenset(
    "a an the of in on at to for and or but with by from as its their near over under "
    "about into than that while where is are".split()
)

#: A new line starts where a sentence ends (. ! ?, but not "U.S.", "St." or a
#: middle initial, "Crawford W. Long") and at a semicolon or colon.
_SENTENCE_END = re.compile(
    r"(?<=[.!?])(?<![A-Z]\.[A-Z]\.)(?<!\b[A-Z][a-z]\.)(?<!\b[A-Z]\.)\s+|(?<=[;:])\s+"
)
#: Punctuation at a word's edges, which is not shown; a decimal point inside a
#: number, an apostrophe and a hyphen stay.
_EDGE_PUNCT = ",;:.!?\"“”‘’()"
#: A word ending in one of these is where the voice pauses.
_PAUSE_PUNCT = ",;:"

_ONES = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19,
}
_TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
    "eighty": 80, "ninety": 90,
}
_SCALES = {"hundred": 100, "thousand": 1_000, "million": 1_000_000, "billion": 1_000_000_000}
_CARDINAL = {**_ONES, **_TENS}
#: Ordinals shown in digits: tenth and up ("19th-century"). "first" to "ninth"
#: alone stay words ("Technology Park came first").
_ORDINALS = {
    "tenth": 10, "eleventh": 11, "twelfth": 12, "thirteenth": 13, "fourteenth": 14,
    "fifteenth": 15, "sixteenth": 16, "seventeenth": 17, "eighteenth": 18, "nineteenth": 19,
    "twentieth": 20, "thirtieth": 30, "fortieth": 40, "fiftieth": 50, "sixtieth": 60,
    "seventieth": 70, "eightieth": 80, "ninetieth": 90,
}
_UNIT_ORDINALS = {
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7,
    "eighth": 8, "ninth": 9,
}
#: "the nineteen sixties" is "the 1960s".
_DECADES = {
    "twenties": 20, "thirties": 30, "forties": 40, "fifties": 50, "sixties": 60,
    "seventies": 70, "eighties": 80, "nineties": 90,
}
#: A line should not end on a figure ("$408,000 / homes" is fine, "about 44 /
#: percent" is not — the figure is grouped with what it counts in `_units`).
_FIGURE = re.compile(r"^\$?\d[\d,.]*(%|st|nd|rd|th|s)?$")


@dataclass
class _Word:
    """A word or a figure as shown, what the voice says for it, and whether the
    script pauses after it."""

    shown: str
    spoken: str
    #: The comma, colon or semicolon after it in the script, if any.
    mark: str = ""
    figure: bool = False
    #: The words as shown, with the script's commas between them; "" when that
    #: is `shown`.
    written: str = ""
    #: The first line of a sentence.
    starts: bool = False


def text_width(text: str) -> float:
    """How wide `text` is in the subtitle's face, in ems. PURE."""
    return sum(_ADVANCE.get(ch, _ADVANCE_OTHER) for ch in text)


def _letters(text: str) -> int:
    return max(1, sum(1 for ch in text if ch.isalnum()))


def _shown(word: str) -> str:
    """A word as shown: edge punctuation gone, but "U.S." and an initial
    ("W. Long") keep their dots."""
    core = word.strip(_EDGE_PUNCT)
    return core + "." if re.fullmatch(r"(?:[A-Z]\.)*[A-Z]", core) and word.rstrip(_PAUSE_PUNCT).endswith(".") else core


def _ordinal(n: int) -> str:
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def _value(parts: list[str]) -> int:
    """Spoken number words as a number: "four hundred eight thousand" is
    408000, "twenty-three hundred" 2300, "nineteen sixty-seven" 1967."""
    total = current = 0
    prev: int | None = None
    for part in parts:
        if part == "hundred":
            current, prev = max(current, 1) * 100, None
        elif part in _SCALES:
            total, current, prev = total + max(current, 1) * _SCALES[part], 0, None
        else:
            n = _CARDINAL[part]
            # Two numbers in a row that are not "forty four" are a year said
            # in halves: "nineteen sixty" is 1960.
            if prev is not None and not (prev >= 20 and prev % 10 == 0 and n < 10):
                current = current * 100 + n
            else:
                current += n
            prev = n
    return total + current


def _digits(value: int, scale_word: str | None) -> str:
    if scale_word in ("million", "billion"):
        return f"{value / _SCALES[scale_word]:g} {scale_word}"
    return f"{value:,}"


def _mark(word: str) -> str:
    return word[-1] if word[-1] in _PAUSE_PUNCT else ""


def _and_carries_on(nums: list[str], raw: list[str], j: int) -> bool:
    """Whether raw[j] is the "and" inside a number: "a hundred and fifty", but
    not "between a hundred and two hundred"."""
    if not nums or nums[-1] not in _SCALES or raw[j].lower() != "and" or j + 1 >= len(raw):
        return False
    if _shown(raw[j + 1]).split("-")[0].lower() not in _CARDINAL:
        return False
    after = _shown(raw[j + 2]).lower() if j + 2 < len(raw) and raw[j + 1][-1] not in _EDGE_PUNCT else ""
    return not (nums[-1] == "hundred" and after == "hundred")


def _figures(raw: list[str]) -> list[_Word]:
    """A sentence's words, with each spelled-out figure turned into digits."""
    out: list[_Word] = []
    i = 0
    while i < len(raw):
        word = raw[i]
        core = _shown(word)
        parts = core.lower().split("-")

        # "nineteenth-century", "twenty-first": an ordinal of ten and up.
        ordinal, used = None, 0
        if parts[0] in _ORDINALS:
            ordinal, used = _ORDINALS[parts[0]], 1
        elif parts[0] in _TENS and len(parts) > 1 and parts[1] in _UNIT_ORDINALS:
            ordinal, used = _TENS[parts[0]] + _UNIT_ORDINALS[parts[1]], 2
        if ordinal is not None:
            rest = "-".join(core.split("-")[used:])
            out.append(_Word(_ordinal(ordinal) + (f"-{rest}" if rest else ""), word, _mark(word), True))
            i += 1
            continue

        # Number words, across as many words as run on without punctuation.
        # "forty-six three-story" is 46 and a 3-story: a word from one to nine
        # carries on a figure only after "hundred", "thousand" or "million" —
        # or after a bare "twenty" to "ninety": a script that writes "twenty
        # four hours" without the hyphen was shown "20 four hours" (phase1263).
        nums: list[str] = []
        spoken: list[str] = []
        suffix = ""
        j = i
        if core.lower() == "a" and i + 1 < len(raw) and _shown(raw[i + 1]).lower().split("-")[0] in _SCALES:
            nums.append("one")
            spoken.append(word)
            j += 1
        while j < len(raw):
            if _and_carries_on(nums, raw, j):
                spoken.append(raw[j])
                j += 1
            ps = _shown(raw[j]).split("-")
            k = 0
            while k < len(ps) and (ps[k].lower() in _CARDINAL or ps[k].lower() in _SCALES):
                k += 1
            if k == 0 or (
                nums
                and nums[-1] not in _SCALES
                and nums[-1] not in _TENS
                and _ONES.get(ps[0].lower(), 10) < 10
            ):
                break
            nums.extend(p.lower() for p in ps[:k])
            spoken.append(raw[j])
            j += 1
            if k < len(ps):
                suffix = "-".join(ps[k:])
                break
            if raw[j - 1][-1] in _EDGE_PUNCT:
                break
        if not nums or all(n in _SCALES for n in nums):
            out.append(_Word(core, word, _mark(word)))
            i += 1
            continue
        last = raw[j - 1]
        # "two and a half" is 2.5.
        half = (
            not suffix
            and last[-1] not in _EDGE_PUNCT
            and nums[-1] not in _SCALES
            and [_shown(w).lower() for w in raw[j : j + 3]] == ["and", "a", "half"]
        )
        if half:
            spoken.extend(raw[j : j + 3])
            last = raw[j + 2]
            j += 3
        nxt = _shown(raw[j]).lower() if j < len(raw) and not suffix and last[-1] not in _EDGE_PUNCT else ""
        # "the nineteen sixties"
        if nxt in _DECADES and nums in (["eighteen"], ["nineteen"], ["twenty"]):
            shown = f"{_CARDINAL[nums[0]] * 100 + _DECADES[nxt]}s"
            out.append(_Word(shown, " ".join([*spoken, raw[j]]), _mark(raw[j]), True))
            i = j + 1
            continue
        # A lone "one" is a word ("one of the oldest"), unless it counts, and
        # so is "zero" ("a zero-entry pool"); so is a figure right after
        # another ("46 three-story townhomes").
        after_figure = bool(out) and out[-1].figure and not out[-1].mark
        lone = (nums == ["one"] and not suffix) or nums == ["zero"]
        if (lone and not half and nxt != "percent") or (after_figure and len(spoken) == 1):
            out.append(_Word(core, word, _mark(word)))
            i += 1
            continue
        scale_word = nums[-1] if nums[-1] in ("million", "billion") else None
        value = _value(nums)
        # A year said in halves has no comma: "nineteen ninety-eight" is 1998.
        year = value >= 1_000 and not any(n in _SCALES for n in nums)
        shown = (str(value) if year else _digits(value, scale_word)) + (".5" if half else "")
        if nxt in ("percent", "dollars", "dollar"):
            shown = f"{shown}%" if nxt == "percent" else f"${shown}"
            spoken.append(raw[j])
            last = raw[j]
            j += 1
        if suffix:
            shown += f"-{suffix}"
        out.append(_Word(shown, " ".join(spoken), _mark(last), True))
        i = j
    return out


def _end_cost(word: _Word, following: _Word) -> float:
    """What ending a line between these two costs: a small word or a figure
    left at the end, or a name cut in two ("Autrey Mill / Nature Preserve",
    "Interstate / 85"). Ending where the script has a comma saves a little,
    after a figure too ("Built in 1884,")."""
    last = word.shown.split()[-1]
    if word.mark:
        return -_PAUSE_SAVING
    if last.lower() in _WEAK_ENDS or _FIGURE.match(last):
        return _BAD_END_COST
    if not word.mark and last[:1].isupper() and (following.shown[:1].isupper() or following.figure):
        return _NAME_CUT_COST
    return 0.0


def _join(words: list[_Word]) -> _Word:
    """Words as one line. The script's punctuation is not shown, except a
    comma before a figure: "48 minutes, 72 at rush hour" would read as one
    number without it."""
    shown = " ".join(
        w.shown + (w.mark if w.mark and k + 1 < len(words) and words[k + 1].figure else "")
        for k, w in enumerate(words)
    )
    written = " ".join(
        (w.written or w.shown) + ("," if w.mark == "," and k + 1 < len(words) else "")
        for k, w in enumerate(words)
    )
    return _Word(shown, " ".join(w.spoken for w in words), words[-1].mark, any(w.figure for w in words), written)


def _units(words: list[_Word], max_em: float) -> list[_Word]:
    """Words grouped where a line must not be cut: a figure with the word it
    counts ("33,000 people") when nothing stands between them ("103,000,
    beating" keeps "beating" apart)."""
    out: list[_Word] = []
    i = 0
    while i < len(words):
        w = words[i]
        if w.figure and not w.mark and i + 1 < len(words):
            pair = _join(words[i : i + 2])
            if text_width(pair.shown) <= max_em:
                out.append(pair)
                i += 2
                continue
        out.append(w)
        i += 1
    return out


def _width(units: list[_Word]) -> float:
    return text_width(_join(units).shown)


def _line_cost(units: list[_Word], i: int, j: int, max_em: float) -> float:
    """What laying units[i:j] as one line costs: how far it falls short of the
    full width, and where it ends. The sentence's last line is its remainder
    and costs nothing, unless it is one word left alone. Too wide is
    impossible, unless it is one unit."""
    w = _width(units[i:j])
    if w > max_em and j - i > 1:
        return float("inf")
    if j == len(units):
        return _LONE_WORD_COST if j - i == 1 and i > 0 else 0.0
    return ((max_em - w) / max_em) ** 2 + _end_cost(units[j - 1], units[j])


def _fill(units: list[_Word], max_em: float) -> list[_Word]:
    """Units into lines, each filled as far as it goes and the remainder last:
    the fewest lines that fit, or one more where that keeps a name whole or a
    line off a small word."""
    n = len(units)
    # The fewest lines: fill each as far as it goes. A unit wider than a line
    # (a long name) is a line of its own.
    fewest, cur = 0, 0
    while cur < n:
        end = cur + 1
        while end < n and _width(units[cur : end + 1]) <= max_em:
            end += 1
        fewest, cur = fewest + 1, end
    if fewest == 1:
        return [_join(units)]
    most = fewest + 1

    # best[k][j]: the cheapest way to lay units[:j] on k lines.
    inf = float("inf")
    best = [[inf] * (n + 1) for _ in range(most + 1)]
    back = [[0] * (n + 1) for _ in range(most + 1)]
    best[0][0] = 0.0
    for k in range(1, most + 1):
        for j in range(k, n + 1):
            for i in range(k - 1, j):
                if best[k - 1][i] == inf:
                    continue
                c = best[k - 1][i] + _line_cost(units, i, j, max_em)
                if c < best[k][j]:
                    best[k][j], back[k][j] = c, i
    count = min((fewest, most), key=lambda k: best[k][n] + (k - fewest) * _EXTRA_LINE_COST)
    lines: list[_Word] = []
    j = n
    for k in range(count, 0, -1):
        i = back[k][j]
        lines.append(_join(units[i:j]))
        j = i
    return lines[::-1]


def _phrases(text: str, max_em: float) -> list[_Word]:
    out: list[_Word] = []
    for sentence in _SENTENCE_END.split(" ".join(text.split())):
        raw = [w for w in sentence.replace("—", " ").replace("–", " ").split() if _shown(w)]
        if raw:
            lines = _fill(_units(_figures(raw), max_em), max_em)
            lines[0].starts = True
            # A sentence's end has no mark on screen; a comma at a line's end is
            # kept, since the phone may lay the next words beside it.
            for line in lines[:-1]:
                line.written = (line.written or line.shown) + ("," if line.mark == "," else "")
            out.extend(lines)
    return out


def _extras(phrase: _Word) -> dict[str, Any]:
    """What the phone needs to lay the line again: where a sentence starts, and
    the words with their commas where they have any."""
    return {
        **({"starts": True} if phrase.starts else {}),
        **({"punctuated": phrase.written} if phrase.written and phrase.written != phrase.shown else {}),
    }


def with_extras(texts: list[str], cues: list[dict[str, Any]]) -> list[dict[str, Any]] | None:
    """Stored cues with what phase1451 adds, or None when these spoken lines
    would be cut otherwise now. A line of the script the film had no room to say
    has no cues and is passed over. PURE."""
    out: list[dict[str, Any]] = []
    for text in texts:
        phrases = _phrases(text, MAX_EM)
        said = cues[len(out) : len(out) + len(phrases)]
        if [p.shown for p in phrases] == [c.get("text") for c in said]:
            out.extend(
                {"start_s": c["start_s"], "end_s": c["end_s"], "text": c["text"], **_extras(p)}
                for c, p in zip(said, phrases)
            )
    return out if len(out) == len(cues) else None


def split_line(text: str, max_em: float = MAX_EM) -> list[str]:
    """A spoken line as the lines shown one after another. PURE."""
    return [p.shown for p in _phrases(text, max_em)]


def line_cues(
    text: str,
    start: float,
    dur: float,
    silences: list[tuple[float, float]] | None = None,
    max_em: float = MAX_EM,
) -> list[dict[str, Any]]:
    """One line's phrases with their seconds on the film's clock. PURE.

    `start` and `dur` are where the line was placed and how long it is spoken;
    `silences` are the (start, end) pauses inside the line's own audio, counted
    from the line's first sample.
    """
    phrases = _phrases(text, max_em)
    if not phrases or dur <= 0:
        return []
    total = sum(_letters(p.spoken) for p in phrases)
    bounds = [0.0]
    for phrase in phrases[:-1]:
        bounds.append(bounds[-1] + dur * _letters(phrase.spoken) / total)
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
            "text": phrase.shown,
            **_extras(phrase),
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
