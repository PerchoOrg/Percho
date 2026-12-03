"""A picture-only re-cut keeps the sound of the cut before it (phase613).

Owner 2026-12-03: 「对用旧的音轨就好」. A re-cut that only re-frames shots has
clips of the same lengths in the same order, so the film is as long as it was
and its narration and music line up exactly as before. Voicing it again would
spend a TTS request and replace the take he has heard, for a change nobody
can hear.

The previous cut is fetched from Stream as an MP4 and its audio stream is
copied — not re-encoded — onto the new picture. Anything that makes that
unsafe (no download, no audio in it, a different length) returns None and the
assembly voices and mixes its own, as it always did.
"""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Callable

#: How far apart the two films' lengths may be. A frame is 33 ms; the encoder
#: and the container round by a few frames between one cut and the next.
TOLERANCE_S = 0.25


def fits(old_s: float, new_s: float) -> bool:
    """Are two cuts the same length, to within what encoding moves? PURE."""
    return old_s > 0 and new_s > 0 and abs(old_s - new_s) <= TOLERANCE_S


def _seconds(path: Path, stream: str | None = None) -> float:
    cmd = ["ffprobe", "-v", "error"]
    if stream:
        cmd += ["-select_streams", stream, "-show_entries", "stream=duration"]
    else:
        cmd += ["-show_entries", "format=duration"]
    out = subprocess.run(cmd + ["-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, timeout=30)
    try:
        return float(out.stdout.strip().splitlines()[0])
    except (ValueError, IndexError):
        return 0.0


def keep_sound(uid: str, picture: Path, workdir: Path,
               download: Callable[[str, Path], Path]) -> Path | None:
    """`picture` with the sound track of Stream video `uid`, or None.

    `download(uid, dest)` fetches the old cut. None for every way this can go
    wrong; the caller then makes the sound itself.
    """
    try:
        old = download(uid, workdir / "previous-cut.mp4")
        if _seconds(old, "a:0") <= 0:
            print(f"[kept-sound] {uid} has no sound track", flush=True)
            return None
        old_s, new_s = _seconds(old), _seconds(picture)
        if not fits(old_s, new_s):
            print(f"[kept-sound] lengths differ ({old_s:.2f}s before, {new_s:.2f}s now)", flush=True)
            return None
        out = workdir / "with-kept-sound.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(old),
             "-map", "0:v:0", "-map", "1:a:0", "-c", "copy",
             "-t", f"{new_s:.3f}", "-movflags", "+faststart", str(out)],
            check=True, timeout=300,
        )
        return out if out.exists() and _seconds(out, "a:0") > 0 else None
    except Exception as exc:  # noqa: BLE001 — the film is made the ordinary way
        print(f"[kept-sound] not kept: {exc}", flush=True)
        return None
