"""A city film cut section by section (phase955).

Owner 2026-12-11: 「城市的五个部分可以独立编辑照片和配音和字幕 然后再拼凑在一起
然后再加音乐吗 这样每次修改的成本就很小 并且模块化的视频有可能之后有别的组合的
可能性」, then 「把这个新的模块库的改动在管线里做完」.

A city film is five sections (`CITY_FILM_SECTIONS` in apps/web/lib/cities/
chapters.ts — keep the two in step). Each section's PICTURE — its clips with
their cards burned in, crossfaded — is cut once and kept in Storage under a key
made from what it is made of; a later cut whose section is made of the same
clips and cards downloads it instead of cutting it again. The film is the
sections joined with the same crossfade, so its timeline is the one a
clip-by-clip cut would have; the narration (stored per line since phase594)
and the music are laid over the joined film, as before.

Pure helpers only; the worker does the downloading and cutting.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any

# Bump when the way a section picture is cut changes (encoding, card drawing,
# crossfade): every kept section is then cut again once.
SECTION_CUT_VERSION = 1

# Chapter → section, as `CITY_FILM_SECTIONS` in apps/web/lib/cities/chapters.ts.
SECTION_OF_CHAPTER: dict[str, str] = {
    "overview": "about",
    "signature": "about",
    "history": "about",
    "growth": "about",
    "future": "about",
    "schools": "schools",
    "homes": "homes",
    "commute": "commute",
    "daily": "life",
    "outdoor": "life",
    "downtown": "life",
    "events": "life",
    # An area film's (`AREA_FILM_SECTIONS`, phase1262); its `commute` is the city's.
    "where": "where",
    "budget": "budget",
    "costs": "costs",
    "living": "life",
}


def section_runs(ordered: list[dict[str, Any]]) -> list[tuple[str, list[int]]]:
    """The film's shots as runs of one section each, in film order: (section,
    indices into `ordered`). A shot whose bucket is not a chapter joins the run
    before it (or starts one of its own at the head of the film)."""
    runs: list[tuple[str, list[int]]] = []
    for i, shot in enumerate(ordered):
        section = SECTION_OF_CHAPTER.get(str(shot.get("bucket") or ""))
        if runs and (section is None or runs[-1][0] == section):
            runs[-1][1].append(i)
        else:
            runs.append((section or "other", [i]))
    return runs


def section_key(
    section: str,
    shots: list[dict[str, Any]],
    clips: list[dict[str, Any] | None],
    canvas: tuple[int, int],
    xfade: float,
) -> str:
    """What a section picture is made of, as a key: each shot's photo, the clip
    file that plays it (row, path, when it was last rendered) and its card; the
    canvas and the crossfade. Anything else about the shot (its place label, its
    move name) does not change the picture."""
    parts = {
        "v": SECTION_CUT_VERSION,
        "section": section,
        "canvas": list(canvas),
        "xfade": xfade,
        "shots": [
            {
                "photo": shot.get("photo_id"),
                "callout": shot.get("callout"),
                "clip": (
                    {
                        "id": clip.get("id"),
                        "path": clip.get("storage_path"),
                        "at": clip.get("updated_at"),
                    }
                    if clip
                    else None
                ),
            }
            for shot, clip in zip(shots, clips)
        ],
    }
    blob = json.dumps(parts, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(blob.encode()).hexdigest()[:32]


def section_path(key: str, ext: str) -> str:
    """Where a section picture (mp4) and its note (json) live in `clip-renders`."""
    return f"sections/{key}.{ext}"
