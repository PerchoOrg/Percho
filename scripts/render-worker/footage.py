"""A shot cut from an agent's own video (phase457).

Owner 2026-11-29: 「除了照片 我们可以支持agent上传视频形式吗」 → 「加视频支持」.
Every other shot in a film is a still animated (Ken Burns, DepthFlow,
Seedance); an agent's video is already moving, so its shot is a few seconds of
the video itself:

  1. the MP4 from Cloudflare Stream (downloads are switched on per video, and
     take a few seconds to prepare the first time);
  2. the whole video where the plan asks for it (phase559, owner: 「尽量完整
     保留 除非是像素或者抖动的原因需要截取」) — less the half second at each
     end, and less any further seconds at an end that shake far more than the
     rest (`steady_span`); a video longer than the plan's cap gives its
     steadiest stretch of that length instead (`steadiest_start`);
  3. cut, cropped to fill the canvas (a horizontal video loses its sides, as
     every photo does), at 30 fps, with no sound — the film's narration and
     music play over it.

The worker calls `render_footage_clip` for a `photo_clips` row whose engine is
`footage`; the row's photo is the video's middle frame and its
`poi_photos.footage` names the video.
"""

from __future__ import annotations

import subprocess
import time
from pathlib import Path
from typing import Callable

import numpy as np
import requests

#: Frames per second the steadiness is measured at, and their width.
SAMPLE_FPS = 6
SAMPLE_W = 96
#: Seconds kept clear at each end of the video.
EDGE_S = 0.5
#: An end second is shake when it changes this many times more than the video's
#: median second — a walk or a pan changes evenly (five real uploads measured
#: 0.6–1.7x at every second) — and at least SHAKE_FLOOR in absolute terms.
SHAKE_RATIO = 2.0
SHAKE_FLOOR = 8.0
#: Never trimmed for shake to less than this.
MIN_KEPT_S = 3.0


def download_stream_mp4(account: str, token: str, uid: str, dest: Path,
                        wait_s: int = 180) -> Path:
    """The video as an MP4, via Stream's downloads API.

    POST asks for the default download (idempotent: it answers with the one
    already made); it is polled until ready, then fetched.
    """
    api = f"https://api.cloudflare.com/client/v4/accounts/{account}/stream/{uid}/downloads"
    headers = {"Authorization": f"Bearer {token}"}
    r = requests.post(api, headers=headers, timeout=30)
    r.raise_for_status()
    deadline = time.time() + wait_s
    while True:
        default = (r.json().get("result") or {}).get("default") or {}
        if default.get("status") == "ready" and default.get("url"):
            break
        if time.time() > deadline:
            raise RuntimeError(f"stream download for {uid} not ready after {wait_s}s")
        time.sleep(3)
        r = requests.get(api, headers=headers, timeout=30)
        r.raise_for_status()
    with requests.get(default["url"], stream=True, timeout=300) as got:
        got.raise_for_status()
        with dest.open("wb") as f:
            for chunk in got.iter_content(1 << 20):
                f.write(chunk)
    return dest


def probe_duration(src: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
        capture_output=True, text=True, check=True, timeout=30,
    )
    return float(out.stdout.strip())


def frame_changes(src: Path) -> np.ndarray:
    """Mean absolute change between consecutive sampled frames, 0–255.

    ffmpeg hands over small grayscale frames at SAMPLE_FPS (rotation applied,
    as it is when cutting), so the measure sees what the clip will show.
    """
    probe = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(src),
         "-vf", f"fps={SAMPLE_FPS},scale={SAMPLE_W}:-2,format=gray",
         "-f", "rawvideo", "-"],
        capture_output=True, check=True, timeout=300,
    )
    raw = np.frombuffer(probe.stdout, dtype=np.uint8)
    # The height follows the video's shape; recover it from one frame's size.
    size = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(src), "-frames:v", "1",
         "-vf", f"scale={SAMPLE_W}:-2,format=gray", "-f", "rawvideo", "-"],
        capture_output=True, check=True, timeout=60,
    ).stdout
    per = len(size)
    if per == 0 or raw.size < per * 2:
        return np.zeros(0)
    frames = raw[: raw.size - raw.size % per].reshape(-1, per).astype(np.int16)
    return np.abs(np.diff(frames, axis=0)).mean(axis=1)


def steadiest_start(changes: np.ndarray, video_s: float, clip_s: float) -> float:
    """Where the calmest `clip_s` seconds begin, EDGE_S clear of either end.

    `changes[i]` is the change from sampled frame i to i+1. A video too short
    for the edges starts at the edge (or at 0), and the clip takes what there is.
    """
    first = EDGE_S if video_s - 2 * EDGE_S >= clip_s else 0.0
    last = max(first, video_s - clip_s - (EDGE_S if first else 0.0))
    if changes.size == 0 or last <= first:
        return round(first, 2)
    window = max(1, int(round(clip_s * SAMPLE_FPS)))
    best_t, best = first, float("inf")
    t = first
    step = 1.0 / SAMPLE_FPS
    while t <= last + 1e-6:
        i = int(round(t * SAMPLE_FPS))
        seg = changes[i : i + window]
        if seg.size:
            score = float(seg.mean())
            if score < best:
                best, best_t = score, t
        t += step
    return round(best_t, 2)


def steady_span(changes: np.ndarray, video_s: float) -> tuple[float, float]:
    """The video less its edges and less whole seconds of shake at either end.

    Only the ends: a shaky second in the middle cannot be taken out without a
    jump. Returns (start, length).
    """
    start = EDGE_S if video_s > 2 * EDGE_S + 0.5 else 0.0
    end = video_s - start
    if changes.size == 0:
        return round(start, 2), round(end - start, 2)
    limit = max(SHAKE_FLOOR, SHAKE_RATIO * float(np.median(changes)))

    def second(t: float) -> float:
        seg = changes[int(round(t * SAMPLE_FPS)) : int(round((t + 1) * SAMPLE_FPS))]
        return float(seg.mean()) if seg.size else 0.0

    while end - start - 1 >= MIN_KEPT_S and second(start) > limit:
        start += 1
    while end - start - 1 >= MIN_KEPT_S and second(end - 1) > limit:
        end -= 1
    return round(start, 2), round(end - start, 2)


def cut(src: Path, start: float, duration: float, w: int, h: int, out: Path) -> None:
    """`duration` seconds from `start`, filling w×h, 30 fps, silent, H.264."""
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", f"{start:.2f}", "-i", str(src),
         "-t", f"{duration:.2f}",
         "-vf", f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,fps=30,format=yuv420p",
         "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
         "-movflags", "+faststart", str(out)],
        check=True, timeout=300,
    )


def render_footage_clip(
    uid: str,
    duration: float,
    w: int,
    h: int,
    workdir: Path,
    fetch: Callable[[str, Path], Path],
) -> tuple[Path, float]:
    """The clip file and where in the video it starts."""
    src = fetch(uid, workdir / "source.mp4")
    video_s = probe_duration(src)
    clip_s = min(duration, max(0.5, video_s))
    changes = frame_changes(src)
    if video_s - clip_s <= 2 * EDGE_S + 0.1:
        # The plan asked for all of it.
        start, clip_s = steady_span(changes, video_s)
    else:
        start = steadiest_start(changes, video_s, clip_s)
    out = workdir / "clip.mp4"
    cut(src, start, clip_s, w, h, out)
    return out, start


__all__ = [
    "cut",
    "download_stream_mp4",
    "frame_changes",
    "probe_duration",
    "render_footage_clip",
    "steadiest_start",
    "steady_span",
]
