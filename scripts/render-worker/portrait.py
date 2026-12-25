"""The agent's photo, speaking the narration in the corner of their Spotlight (phase475).

Owner 2026-11-29: 「有没有可能用agent头像生成一段视频放在agent card的地方
像是在实时解说？」 — first on Vivian's test Spotlight. A paid feature, on
only where the agent switched it on (`agent_films.portrait`), carried by the
cuts made with it (`tour_assemblies.portrait`).

  1. `narration_track` lays the film's narration lines at their places on one
     silent track as long as the film, so the portrait speaks exactly when the
     film does and rests between lines;
  2. `talking_portrait` hands the agent's photo and that track to HeyGen
     Avatar 6 Turbo through OpenRouter's video API (1080p, $0.05 a second,
     checked 2026-11-29 against /api/v1/videos/models) and waits for the clip;
  3. `overlay_portrait` puts it on the film as a circle with a white ring at
     the top right — under the phone's corner controls, with the card's
     "Ask <name>" tag moved below it — and takes it away before the end card,
     which is the agent's card already.

Each step raises on failure; the worker catches it and the cut goes out
without the portrait.
"""

from __future__ import annotations

import subprocess
import time
from pathlib import Path

import requests

from spend_ledger import note_spend

OPENROUTER = "https://openrouter.ai/api/v1"
MODEL = "heygen/heygen-avatar-6-turbo"
PROMPT = (
    "A friendly local real estate agent narrating a neighborhood tour to camera: "
    "warm, natural, small nods, calm between sentences."
)

#: The circle's diameter and where it sits, as fractions of the canvas width
#: and height: right edge clear by 3%, top at 17% — below the feed card's
#: corner discs. Burned into every portrait cut, so it does not move: the
#: phone lays a clear button over the circle with "Ask <name>" under it
#: (`CardCorner`'s PORTRAIT_* constants, phase500 — owner: 「头像是固定在视频里的
#: 那就改card位置」).
DIAMETER = 0.24
RIGHT = 0.03
TOP = 0.17


def narration_track(placed: list[tuple[Path, float]], total: float, out: Path) -> Path:
    """One mono 24 kHz WAV of `total` seconds with each line at its start."""
    inputs: list[str] = []
    chains: list[str] = []
    for i, (wav, start) in enumerate(placed):
        inputs += ["-i", str(wav)]
        ms = int(round(start * 1000))
        chains.append(f"[{i}:a]aresample=24000,aformat=channel_layouts=mono,adelay={ms}[a{i}]")
    mix = "".join(f"[a{i}]" for i in range(len(placed)))
    graph = ";".join(chains) + f";{mix}amix=inputs={len(placed)}:duration=longest:normalize=0,apad=whole_dur={total:.3f}[out]"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", graph, "-map", "[out]",
         "-t", f"{total:.3f}", "-ar", "24000", "-ac", "1", str(out)],
        check=True, timeout=120,
    )
    return out


def talking_portrait(photo_url: str, audio_url: str, out: Path, api_key: str,
                     wait_s: int = 900, ledger: Path | None = None) -> tuple[Path, float | None]:
    """The talking clip and what it cost, from OpenRouter's video API.

    A paid call: with `ledger`, one line in it whatever comes of the call —
    the cost where OpenRouter gave one (phase1311, `spend_ledger.py`).
    """
    cost: float | None = None
    try:
        clip, cost = _talking_portrait(photo_url, audio_url, out, api_key, wait_s)
    except Exception as exc:
        if ledger is not None:
            note_spend(ledger, "portrait", MODEL, False, error=str(exc))
        raise
    if ledger is not None:
        note_spend(ledger, "portrait", MODEL, True, cost)
    return clip, cost


def _talking_portrait(photo_url: str, audio_url: str, out: Path, api_key: str,
                      wait_s: int) -> tuple[Path, float | None]:
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    r = requests.post(
        f"{OPENROUTER}/videos",
        headers=headers,
        json={
            "model": MODEL,
            "prompt": PROMPT,
            "resolution": "1080p",
            "input_references": [
                {"type": "image_url", "image_url": {"url": photo_url}},
                {"type": "audio_url", "audio_url": {"url": audio_url}},
            ],
        },
        timeout=60,
    )
    if r.status_code >= 400:
        raise RuntimeError(f"portrait submit {r.status_code}: {r.text[:300]}")
    job = r.json()
    poll = job.get("polling_url") or f"{OPENROUTER}/videos/{job['id']}"
    deadline = time.time() + wait_s
    while True:
        s = requests.get(poll, headers=headers, timeout=60)
        s.raise_for_status()
        data = s.json()
        status = data.get("status")
        if status == "completed":
            break
        if status in ("failed", "cancelled", "expired"):
            raise RuntimeError(f"portrait {status}: {str(data.get('error'))[:300]}")
        if time.time() > deadline:
            raise RuntimeError(f"portrait not done after {wait_s}s")
        time.sleep(10)
    urls = data.get("unsigned_urls") or []
    url = urls[0] if urls else f"{OPENROUTER}/videos/{job['id']}/content"
    with requests.get(url, headers=headers if "openrouter.ai" in url else None,
                      stream=True, timeout=300) as got:
        got.raise_for_status()
        with out.open("wb") as f:
            for chunk in got.iter_content(1 << 20):
                f.write(chunk)
    cost = (data.get("usage") or {}).get("cost")
    return out, cost if isinstance(cost, (int, float)) else None


def overlay_portrait(video: Path, portrait: Path, w: int, h: int, until_s: float,
                     out: Path) -> Path:
    """`video` with the portrait as a ringed circle, top right, until `until_s`."""
    d = int(round(w * DIAMETER)) // 2 * 2
    ring = max(4, d // 40)
    x = w - d - int(round(w * RIGHT))
    y = int(round(h * TOP))
    inner = d - 2 * ring
    # The portrait cropped to a centred square on the face's side of the
    # frame, scaled, masked to a circle; laid on a white disc a ring wider.
    graph = (
        f"[1:v]crop='min(iw,ih)':'min(iw,ih)':'(iw-min(iw,ih))/2':0,"
        f"scale={inner}:{inner},format=rgba,"
        f"geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':"
        f"a='if(lte(hypot(X-{inner / 2},Y-{inner / 2}),{inner / 2 - 0.5}),255,0)'[face];"
        f"color=c=white:s={d}x{d},format=rgba,"
        f"geq=r=255:g=255:b=255:a='if(lte(hypot(X-{d / 2},Y-{d / 2}),{d / 2 - 0.5}),235,0)'[disc];"
        f"[disc][face]overlay={ring}:{ring}[badge];"
        f"[0:v][badge]overlay={x}:{y}:enable='lt(t,{until_s:.3f})':shortest=0:eof_action=pass[v]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video), "-i", str(portrait),
         "-filter_complex", graph, "-map", "[v]", "-an",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", str(out)],
        check=True, timeout=900,
    )
    return out


__all__ = ["narration_track", "overlay_portrait", "talking_portrait"]
