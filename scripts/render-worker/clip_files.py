"""A film's shots are its own (phase1311): which file a shot plays. PURE.

A clip row is one per photo and engine (`photo_clips`), shared by every film
that shows the photo, and until now its file was too: `clips/<photo>-<engine>
.mp4`, written over by whichever film rendered last. Films share photographs —
a school, a grocery, a town's aerial; one is in 37 films — and each film times
its shots to its own lines. So the row belonged to the last film that planned,
and every other film, cut again, came out with that film's lengths and moves.
On 2026-12-25, 3,601 of the 14,308 shots on show stood on a row that had since
been rendered for another film: 537 of 610 films would have changed.

Two things mend it, both here:

  · a rendered file is KEPT under the key it was rendered from
    (`kept_path`): another length or move of the same photo is another file,
    and nothing is written over. `photo_clip_files` lists them.
  · an assembly plays, for each shot, the kept file of the shot's OWN
    variant — its engine, move and length, which the cut stores — and falls
    back to the row's present file only when none was kept (`clip_for_shot`).

A paid Seedance clip is none of this: it has no length of ours in it, is made
once, and is played by every film as before.

`apps/web/lib/poi/clip-files.ts` is the same rule for the web's side (which
kept file `generate` may reuse; what a re-assembly would change), and
`tests/fixtures/clip_lookup_cases.json` holds both to the same answers.
"""

from __future__ import annotations

import hashlib
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

#: The engines this worker renders, whose files are kept by key.
LOCAL_ENGINES = ("kenburns", "depthflow", "footage")


def variant_of_key(render_key: str | None) -> tuple[str, str, str] | None:
    """(engine, move, seconds) out of a render key — `c=…|e=kenburns|m=push_in
    |d=3.50|p=…` — or None when it names no engine or length."""
    parts = dict(p.split("=", 1) for p in (render_key or "").split("|") if "=" in p)
    if "e" not in parts or "d" not in parts:
        return None
    return (parts["e"], parts.get("m") or "-", parts["d"])


def variant_of_shot(shot: dict[str, Any]) -> tuple[str, str, str] | None:
    """(engine, move, seconds) a cut's shot asks for; None when it names no
    length (a shot from before cuts stored one)."""
    seconds = shot.get("duration_s")
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
        return None
    return (shot.get("engine") or "kenburns", shot.get("move") or "-", two_places(seconds))


def two_places(seconds: float) -> str:
    """A length as the render key writes it — JavaScript's `toFixed(2)`, which
    rounds a tie up where Python's own formatting rounds it to even (2.625 is
    "2.63" in a key). The key is written by `renderKey` in generate.ts."""
    return str(Decimal(float(seconds)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def kept_path(photo_id: str, engine: str, render_key: str | None) -> str:
    """Where a local clip's file lives in `clip-renders`: by the key it was
    rendered from, so two lengths of one photo are two files. A row with no
    key (none has been written without one since 2026-08-19) keeps the path
    it always had."""
    if not render_key:
        return f"clips/{photo_id}-{engine}.mp4"
    return f"clips/{photo_id}-{engine}-{hashlib.sha1(render_key.encode()).hexdigest()[:12]}.mp4"


def key_for_render(
    render_key: str | None, engine: str, move: str | None, seconds: float
) -> str | None:
    """The key a render is filed under: the row's, made to say the move and
    length that were in fact rendered.

    They are the same but for one race: a film's `generate` writes its length
    onto a row that is still waiting to be rendered for another film, whose
    key the row keeps. The file is then this film's, and filed under the
    other's key it would be played in the other's place for good. None for a
    row with no key.
    """
    if not render_key:
        return None
    rendered = (engine, move or "-", two_places(seconds))
    if variant_of_key(render_key) == rendered:
        return render_key
    said = {"e": rendered[0], "m": rendered[1], "d": rendered[2]}
    parts = [
        f"{p[0]}={said.pop(p[0])}" if p[:2] in ("e=", "m=", "d=") and p[0] in said else p
        for p in render_key.split("|")
    ]
    # A key that never named one of them gets it at the end.
    return "|".join(parts + [f"{k}={v}" for k, v in said.items()])


def clip_for_shot(
    shot: dict[str, Any],
    ready: list[dict[str, Any]],
    kept: list[dict[str, Any]],
    city: bool,
) -> tuple[dict[str, Any] | None, str]:
    """The clip a shot plays, and how it was found.

    `ready` are the photo's ready rows of `photo_clips`; `kept` its rows of
    `photo_clip_files`. How: "seedance" (a paid clip, AI-first as before),
    "kept" (the shot's own variant), "row" (the row's present file, and it is
    the shot's variant or cannot be told), "drift" (the row's present file,
    rendered for another length or move: the shot's own was never kept),
    "none".
    """
    engine = shot.get("engine") or "kenburns"
    # AI-first: when BOTH a seedance (AI) clip and a local DA+KB clip are
    # ready for the same photo, prefer seedance regardless of what the shot
    # declared (owner 2026-08-17: "有ai 选ai").
    #
    # Not in a city film (phase588). Its Seedance shots are named by the
    # script, three at most, and a clip a community film made later
    # from the same photo is not one of them: re-assembling the eight
    # city films would have turned two more shots into AI clips.
    seedance = (
        next((r for r in ready if r.get("engine") == "seedance"), None)
        if not city or engine == "seedance"
        else None
    )
    if seedance:
        return (seedance if seedance.get("storage_path") else None), "seedance"

    own = next((r for r in ready if r.get("engine") == engine), None)
    wanted = variant_of_shot(shot)
    if wanted and engine in LOCAL_ENGINES:
        mine = [
            k
            for k in kept
            if k.get("engine") == engine
            and k.get("storage_path")
            and variant_of_key(k.get("render_key")) == wanted
        ]
        if mine:
            # The one the row holds now when it is this variant (the newest
            # framing of it); else the last one made.
            pick = next(
                (k for k in mine if own and k.get("render_key") == own.get("render_key")),
                None,
            ) or max(mine, key=lambda k: k.get("made_at") or "")
            return (
                {
                    "id": (own or {}).get("id"),
                    "photo_id": shot.get("photo_id"),
                    "engine": engine,
                    "storage_path": pick["storage_path"],
                    "render_key": pick.get("render_key"),
                    # When the FILE was made, not when the row last changed: a
                    # city film's kept sections are keyed by it (sections.py).
                    "updated_at": pick.get("made_at"),
                },
                "kept",
            )

    # As before this module: the row of the shot's engine, then any ready row.
    row = own or (ready[0] if ready else None)
    if not row or not row.get("storage_path"):
        return None, "none"
    held = variant_of_key(row.get("render_key"))
    drifted = bool(
        wanted
        and held
        and row.get("engine") == engine
        and engine in LOCAL_ENGINES
        and held != wanted
    )
    return row, "drift" if drifted else "row"
