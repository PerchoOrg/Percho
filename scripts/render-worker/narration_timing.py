#!/usr/bin/env python3
"""Where each narration line is spoken, once the real clip lengths are known.

Its own module for the same reason `ken-burns/xfade.py` is: it is arithmetic
that decides whether the film is right, and it should be testable without a
Supabase URL, a Cloudflare token or a TTS call. Importing `worker` costs all
three.

Anchoring each line to its own clip is what keeps narration on the footage it
describes, but on its own it guarantees nothing about the line BEFORE it. While
the model under-wrote its sections there was slack and no line ever reached the
next one's anchor; raising the fill to 92% removed the slack and two lines
started talking over each other (owner 2026-08-21: "before the elementary, tts
overlaps").
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

# A line must finish before the next one starts, with room to breathe.
NARRATION_MIN_GAP_S = 0.35
# How much a line may be sped up to make it fit. Beyond this it starts to sound
# hurried; below it the change is inaudible.
NARRATION_MAX_TEMPO = 1.15
# A film's narration faster than this is rushed (phase868): Milton's v2 came
# back at 170 words a minute, while the films the owner approved run 128-142
# and the scripts are timed for about 138. Such a film is slowed to the target,
# but never past the floor, where the stretch begins to show.
NARRATION_MAX_WPM = 150.0
NARRATION_TARGET_WPM = 140.0
NARRATION_MIN_TEMPO = 0.85
# A pace asked of the voice in words was tried (phase868) and left out: the
# film read in one request came back at 146 words a minute, but read line by
# line at 112 — slower than the cut allows, so every line was sped up and one
# dropped. The tempo above is measured, so it holds whichever way a take goes.
# Float slop only. A line whose last syllable lands this close to the end card
# is not being cut off.
NARRATION_END_TOLERANCE_S = 0.1


class TtsDailyQuota(RuntimeError):
    """A TTS model has no requests left today; waiting a minute will not help."""

    def __init__(self, message: str, model: str = "", retry_after_s: float = 3600.0) -> None:
        super().__init__(message)
        self.model = model
        self.retry_after_s = retry_after_s


#: A spent model is skipped this long when the 429 names no `retryDelay`.
DEFAULT_SPENT_S = 3600.0


def retry_after_s(body: str) -> float:
    """The quota's own `retryDelay` ("3319s"), or an hour when it names none."""
    m = re.search(r'"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"', body)
    return float(m.group(1)) if m else DEFAULT_SPENT_S


def usable_tts_models(
    models: tuple[str, ...], spent_until: dict[str, float], now: float
) -> list[str]:
    """The narration models worth trying now, in order of preference.

    Each Gemini TTS model has its OWN daily quota (`…PerDayPerProjectPerModel`),
    so when the first is spent the next one still answers — owner 2026-11-15:
    "tts用备选的别的model 不要被block". A spent model comes back once the time
    its quota named has passed.
    """
    return [m for m in models if spent_until.get(m, 0.0) <= now]


def is_daily_quota(status: int, body: str) -> bool:
    """Whether a TTS response says the DAILY quota is spent.

    The narration model allows 100 requests a day per project, and a 429 for
    that looks exactly like the per-minute 429 a retry rides out — the status
    is the same and only the body names the quota (`…PerDayPerProjectPerModel`,
    `generate_requests_per_model_per_day`). On 2026-11-15 the worker retried
    each line of a city film for 170 seconds against a quota that would not
    reopen for an hour, and was on its way to shipping a film with no narration
    as the city's newest. Telling the two apart is what lets the assembly fail
    at once instead, with a reason, and leave the previous film in place.
    """
    return status == 429 and ("PerDay" in body or "per_day" in body)


def plan_narration_starts(
    made: list[dict[str, Any]],
    total: float,
    speed_up: Callable[[Any, float, Any], bool],
) -> tuple[list[dict[str, Any]], int, int, int]:
    """Place every line so that none overlaps. Returns (kept, shifted, sped, dropped).

    `made` is a list of {"wav", "start", "dur"}, sorted by start, where `start`
    is the line's anchor — the moment its first clip takes the screen. Mutates
    `start`, `dur` and `wav` in place; `speed_up(src, tempo, dest) -> bool` is
    the atempo re-render, injected so the arithmetic can be tested on its own.

    A line that runs long is sped up, up to NARRATION_MAX_TEMPO, which is
    inaudible at these ratios; if that is not enough the next line starts later
    instead, because arriving half a second late on the right footage beats
    arriving on time underneath someone else.

    A SWEEP, not a scan of neighbours. The version this replaces compared each
    line with the one after it and gave up on `room <= 0` — the case where an
    earlier push has already carried this line past the next anchor, which is
    both the likeliest collision and the worst one. It then did nothing at all:
    no speed-up, and no push for the line it was about to talk over. Bellmoore
    Park's 31-clip cut ended with "Try beloved Breakfast Bar." and "Newtown Dog
    Park is well worth the drive." almost entirely on top of each other (owner
    2026-08-23: "there is overlap of the tts for last two sentences").

    `cursor` is the fix. A line cannot begin before the one before it has
    finished, so an overlap stops being a case to detect and becomes a state
    that cannot be reached.

    The old clamp had the same hole in a quieter form: `min(need, total - dur)`
    could place the next line EARLIER than the collision it was resolving, and
    counted it as shifted either way. A line that cannot finish before the film
    does is now dropped instead — this module already prefers silence to a
    broken line, and half a sentence cut off by the end card is a broken line.
    """
    kept: list[dict[str, Any]] = []
    shifted = sped = dropped = 0
    cursor = 0.0  # the first moment the next line may begin; the whole invariant
    for i, cur in enumerate(made):
        start = max(cur["start"], cursor)
        nxt = made[i + 1] if i + 1 < len(made) else None
        # Deadline: the next line's anchor, or the end of the film.
        deadline = nxt["start"] if nxt else total
        room = deadline - start - (NARRATION_MIN_GAP_S if nxt else 0.0)
        if cur["dur"] > room:
            # `room` can be zero or negative once an earlier line has pushed
            # this one past the anchor it was aiming at. The answer is the same
            # and more urgent: take everything atempo will give.
            wanted = cur["dur"] / room if room > 0 else NARRATION_MAX_TEMPO
            tempo = min(NARRATION_MAX_TEMPO, wanted)
            fast = cur["wav"].with_name(f"{cur['wav'].stem}-fast.wav")
            if tempo > 1.001 and speed_up(cur["wav"], tempo, fast):
                cur["wav"], cur["dur"] = fast, cur["dur"] / tempo
                sped += 1
        if start + cur["dur"] > total + NARRATION_END_TOLERANCE_S:
            # Nowhere left to say it. Silence over these clips, rather than a
            # sentence the end card cuts in half.
            dropped += 1
            continue
        if start > cur["start"] + 0.001:
            shifted += 1
        cur["start"] = start
        kept.append(cur)
        cursor = start + cur["dur"] + NARRATION_MIN_GAP_S
    return kept, shifted, sped, dropped


# ── One request per film (phase510) ─────────────────────────────────────────
#
# A TTS request is one unit of the 100-a-day quota however long its text, so a
# film voiced line by line spends 6-15 and a film voiced in one request spends
# 1. The whole script goes in with `FILM_PAUSE_MARK` between lines; the model
# reads the mark as a pause of a second or more (measured 2026-12-01: 1.1-1.7 s,
# against 0.45-0.65 s for the pauses inside a line), and the audio is cut back
# into lines at those pauses.

#: What goes between two lines of a film-in-one-request script.
FILM_PAUSE_MARK = "\n\n[long pause]\n\n"
#: A between-lines pause must be at least this long…
FILM_PAUSE_MIN_S = 0.9
#: …and this many times the longest pause inside a line.
FILM_PAUSE_MARGIN = 1.3
#: A line's seconds-per-word may differ from the film's median by this factor.
FILM_PACE_TOLERANCE = 1.8


def film_script(lines: list[str]) -> str:
    """The text of a film's narration as one TTS request."""
    return FILM_PAUSE_MARK.join(lines)


def split_film_audio(
    silences: list[tuple[float, float]], total: float, lines: list[str]
) -> list[tuple[float, float]] | None:
    """Where each line sits in a film voiced in one request, or None.

    `silences` are (start, end) of every pause in the audio. The N-1 longest
    are taken as the gaps between N lines. None — the caller then voices the
    film line by line — when the audio does not clearly hold N lines: too few
    pauses, a between-lines pause no longer than one inside a line, or a line
    whose length does not fit its word count (a swallowed or merged line).
    """
    n = len(lines)
    if n == 0:
        return None
    # Leading and trailing silence are not gaps between lines.
    inner = [(s, e) for s, e in silences if s > 0.05 and e < total - 0.05]
    if n == 1:
        return [(0.0, total)]
    if len(inner) < n - 1:
        return None
    by_len = sorted(inner, key=lambda p: p[1] - p[0], reverse=True)
    gaps, rest = by_len[: n - 1], by_len[n - 1 :]
    shortest_gap = min(e - s for s, e in gaps)
    longest_rest = max((e - s for s, e in rest), default=0.0)
    if shortest_gap < FILM_PAUSE_MIN_S or shortest_gap < longest_rest * FILM_PAUSE_MARGIN:
        return None
    gaps.sort()
    bounds = [0.0] + [t for s, e in gaps for t in (s, e)] + [total]
    spans = [(bounds[2 * i], bounds[2 * i + 1]) for i in range(n)]
    paces = sorted(
        (e - s) / max(1, len(line.split())) for (s, e), line in zip(spans, lines)
    )
    median = paces[len(paces) // 2]
    if median <= 0 or paces[0] < median / FILM_PACE_TOLERANCE or paces[-1] > median * FILM_PACE_TOLERANCE:
        return None
    return spans


def narration_line_path(voice: str, text: str) -> str:
    """Where one voiced line is kept in Storage (phase594).

    A line is a building block of its own, like a clip: the same words in the
    same voice are the same file, whichever film or re-cut asks for them. The
    key is the voice and the words only — not the film, the clip index or the
    model — so a picture-only re-assembly finds every line and calls no TTS,
    and an edited script re-voices only the lines that changed.
    """
    words = " ".join(text.split())
    digest = hashlib.sha256(f"{voice}\n{words}".encode()).hexdigest()[:40]
    return f"narration/{voice}/{digest}.wav"


def pace_tempo(words: int, seconds: float) -> float:
    """The tempo a film's narration is played at: 1.0, or slower when rushed.

    `words` and `seconds` are the whole film's — the voice's pace is the
    film's, and one line slowed beside its neighbours would sound like a
    different narrator.
    """
    if words <= 0 or seconds <= 0:
        return 1.0
    wpm = words / seconds * 60
    if wpm <= NARRATION_MAX_WPM:
        return 1.0
    return max(NARRATION_MIN_TEMPO, NARRATION_TARGET_WPM / wpm)


def note_tts_request(ledger: Path, model: str, status: int, spent: bool) -> None:
    """One line a request, so the day's use of a 100-a-day quota can be seen
    before it is gone. The nine workers append to one file, a short line each;
    a line that cannot be written costs the count one, never the film.
    """
    row = {"at": datetime.now(timezone.utc).isoformat(), "model": model, "status": status}
    if spent:
        row["spent"] = True
    try:
        ledger.parent.mkdir(parents=True, exist_ok=True)
        with ledger.open("a") as f:
            f.write(json.dumps(row) + "\n")
    except OSError:
        pass
