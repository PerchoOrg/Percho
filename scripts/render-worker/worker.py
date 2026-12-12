#!/usr/bin/env python3
"""
Percho render worker (Phase 71, 2026-07-05).

Long-running poller that:
  1. SELECTs one queued render_jobs row (optimistic lock: UPDATE where
     status='queued').
  2. Downloads the listing's photos from Supabase Storage.
  3. Runs scripts/ken-burns/generate.py with a listing overlay JSON
     built from the listing row.
  4. Uploads the rendered MP4 to Cloudflare Stream (simple upload
     endpoint — fine for <200MB).
  5. Updates listing_videos.cf_video_id + status='ready', and
     render_jobs.status='done'.

Uses the Supabase service role key (bypasses RLS) via direct PostgREST
calls, so no supabase-py dependency. Env is read from .env.local via a
minimal parser (no python-dotenv dependency).

Run manually:  python3 scripts/render-worker/worker.py
Systemd unit:  scripts/render-worker/percho-render-worker.service
"""

from __future__ import annotations

import array
import base64
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import wave
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ken-burns"))
from xfade import crossfade_offsets, crossfade_total  # type: ignore  # noqa: E402
from narration_timing import (  # type: ignore  # noqa: E402
    TtsDailyQuota,
    film_script,
    pace_tempo,
    is_daily_quota,
    plan_narration_starts,
    retry_after_s,
    split_film_audio,
    narration_line_path,
    usable_tts_models,
)
from photo_selector import build_plan  # type: ignore  # noqa: E402
from photo_tagger import MODEL as TAGGER_MODEL, tag_listing_photos  # type: ignore  # noqa: E402
# The home tour's plan step decides engine and camera move per surface, the
# same way generate.py does for a whole film — see process_plan_job.
from depthflow_modes import pick_engines, plan_moves  # type: ignore  # noqa: E402
from hero_prompt import choose_hero_prompt, fallback_hero, looks_aerial  # type: ignore  # noqa: E402
from storage_retry import with_retry  # type: ignore  # noqa: E402
from callouts import burn_callout  # type: ignore  # noqa: E402
from film_timeline import played_timeline  # type: ignore  # noqa: E402
from captions import film_narration, line_cues  # type: ignore  # noqa: E402
import footage  # type: ignore  # noqa: E402
import kept_sound  # type: ignore  # noqa: E402
import portrait  # type: ignore  # noqa: E402
import spotlight  # type: ignore  # noqa: E402
import sections  # type: ignore  # noqa: E402


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


MODEL_NAME = TAGGER_MODEL

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".env.local"
BGM_DIR = Path(__file__).resolve().parent / "bgm"
GENERATE_SCRIPT = REPO_ROOT / "scripts" / "ken-burns" / "generate.py"
# System interpreter, not whatever PATH resolves "python3" to. generate.py's
# caption renderer needs `playwright` from the system dist-packages; a venv
# python (e.g. when the worker is started by hand from an activated shell) has
# no playwright and every render dies at the caption step. See render().
# On EC2 this was /usr/bin/python3 (system 3.12 with all deps installed via
# --break-system-packages). On the Mac mini the render deps live in the
# .venv-render venv instead — pin the interpreter so the worker behaves the
# same however it is started.
PYTHON_BIN = str(REPO_ROOT / ".venv-render/bin/python3")
# Interpreter for the DepthFlow engine (torch + a depth model). Separate
# from PYTHON_BIN because generate.py and the caption renderer must keep
# running on the stdlib/playwright interpreter.
DEPTHFLOW_PYTHON = os.environ.get(
    "DEPTHFLOW_PYTHON", str(REPO_ROOT / ".venv-depthflow/bin/python")
)

POLL_IDLE_SEC = 5
PHOTO_BUCKET = "listing-photos"

# Phase 71.7: threshold at which we render an additional 1920x1080 landscape
# version of the video for the fullscreen toggle. If ≥80% of the listing's
# photos are landscape (width > height), horizontal photos would waste ~30%
# of the vertical canvas as blur letterbox — a landscape render fills the
# frame properly. Below this threshold the portrait video works fine and we
# skip the extra 30-60s CPU + upload.
LANDSCAPE_THRESHOLD = 0.8

# 2026-07-28 card redesign: the feed card's media block is 1:1, so the listing
# tour is rendered square. FMLS source photos are ~1024x686; a 1080x1080 canvas
# upscales 1.57x vs 2.80x for the old 1080x1920 portrait canvas — the least-
# upscaling shape available. Ken Burns is pan-lr only so each photo's full HEIGHT
# survives (owner's rule: "如果pan 视频能不能保持原本照片的高度 只做左右剪裁").
SQUARE_EDGE = 1080

# 2026-08-19: the COMMUNITY tour's canvas. Must equal CANVAS_W/CANVAS_H in
# apps/web/lib/poi/tour-orchestrator/scheduler.ts, which carries the full
# reasoning: 0.685 is the feed card's real aspect on every iPhone from the 13
# mini up, and the card plays with fit="cover", so a 9:16 render was losing 17%
# of its height (38% on an SE) along with the place label at the bottom.
TOUR_CANVAS_W = 1080
TOUR_CANVAS_H = 1576


def probe_dims(path: Path) -> tuple[int, int] | None:
    """(width, height) of an image via ffprobe, or None if it can't be read.

    listing_photos.width/height is NULL for 2388 of 2588 rows, so the shot
    planner cannot get a photo's shape from the database. The files are already
    on disk here and already ffprobed for orientation, so read it locally.
    """
    try:
        out = subprocess.run(
            [
                "ffprobe", "-v", "error", "-select_streams", "v:0",
                "-show_entries", "stream=width,height",
                "-of", "csv=p=0", str(path),
            ],
            capture_output=True, text=True, check=True, timeout=15,
        )
        w_str, h_str = out.stdout.strip().split(",")[:2]
        return int(w_str), int(h_str)
    except Exception:
        return None


def probe_orientation(path: Path) -> str:
    """Return 'landscape' | 'portrait' | 'square' for an image via ffprobe."""
    try:
        out = subprocess.run(
            [
                "ffprobe", "-v", "error", "-select_streams", "v:0",
                "-show_entries", "stream=width,height",
                "-of", "csv=p=0", str(path),
            ],
            capture_output=True, text=True, check=True, timeout=15,
        )
        w_str, h_str = out.stdout.strip().split(",")[:2]
        w, h = int(w_str), int(h_str)
        if w > h:
            return "landscape"
        if h > w:
            return "portrait"
        return "square"
    except Exception:
        # If probing fails, treat as portrait (matches source-photo default).
        return "portrait"


def photos_are_mostly_landscape(photo_paths: list[Path]) -> bool:
    if not photo_paths:
        return False
    landscape_count = sum(1 for p in photo_paths if probe_orientation(p) == "landscape")
    return (landscape_count / len(photo_paths)) >= LANDSCAPE_THRESHOLD


# ── env loading ─────────────────────────────────────────────────────────

def load_env(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


load_env(ENV_PATH)

# photo_tagger.MODEL binds at import (line 43), before load_env ran above —
# re-point it so GEMINI_MODEL from .env.local actually applies. Without this
# the worker calls the default gemini-2.5-flash, which 404s for the current
# API key: every photo errors → ai_tags null → build_plan collapses to a
# 1-clip video (all error dicts land in the "other" quota, max 1).
import photo_tagger
photo_tagger.MODEL = os.environ.get("GEMINI_MODEL", photo_tagger.MODEL)
MODEL_NAME = photo_tagger.MODEL

SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
SERVICE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
CF_ACCOUNT = os.environ["CLOUDFLARE_ACCOUNT_ID"]
CF_TOKEN = os.environ["CLOUDFLARE_STREAM_API_TOKEN"]

REST = f"{SUPABASE_URL}/rest/v1"
STORAGE = f"{SUPABASE_URL}/storage/v1"
SB_HEADERS = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json",
}


# ── Supabase helpers (service role — bypass RLS) ────────────────────────

def sb_get(table: str, params: dict[str, str]) -> list[dict[str, Any]]:
    r = requests.get(f"{REST}/{table}", headers=SB_HEADERS, params=params, timeout=30)
    r.raise_for_status()
    return r.json()


def sb_patch(table: str, params: dict[str, str], body: dict[str, Any]) -> list[dict[str, Any]]:
    headers = {**SB_HEADERS, "Prefer": "return=representation"}
    r = requests.patch(f"{REST}/{table}", headers=headers, params=params, json=body, timeout=30)
    r.raise_for_status()
    return r.json()


def sb_post(table: str, body: dict[str, Any]) -> list[dict[str, Any]]:
    """Insert one row via PostgREST. Phase 92: used by the community-video
    publish sidecar so bucket renders land in `community_videos`."""
    headers = {**SB_HEADERS, "Prefer": "return=representation"}
    r = requests.post(f"{REST}/{table}", headers=headers, json=body, timeout=30)
    r.raise_for_status()
    return r.json()


# Network blips worth retrying along with a 429 burst (see storage_retry.py).
_TRANSIENT = (requests.ConnectionError, requests.Timeout)


def storage_download(bucket: str, path: str, dest: Path) -> None:
    # Service role can read from any bucket regardless of RLS.
    url = f"{STORAGE}/object/{bucket}/{path}"
    r = with_retry(
        f"GET {bucket}/{path}",
        lambda: requests.get(url, headers=SB_HEADERS, stream=True, timeout=60),
        transient=_TRANSIENT,
    )
    with r:
        r.raise_for_status()
        with dest.open("wb") as f:
            for chunk in r.iter_content(chunk_size=1 << 15):
                f.write(chunk)


def storage_signed_url(bucket: str, path: str, expires_s: int) -> str:
    """A time-limited URL to a private object, for a provider to fetch it."""
    r = requests.post(
        f"{STORAGE}/object/sign/{bucket}/{path}",
        headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
        json={"expiresIn": expires_s},
        timeout=30,
    )
    r.raise_for_status()
    return f"{STORAGE}{r.json()['signedURL']}"


def storage_upload(bucket: str, path: str, src: Path, content_type: str = "image/jpeg") -> None:
    """Upsert a file into Storage. Used by the enhance pass, which must be
    re-runnable: a second enhance of the same photo overwrites in place rather
    than orphaning the first JPEG."""
    url = f"{STORAGE}/object/{bucket}/{path}"
    headers = {
        "apikey": SERVICE_KEY,
        "Authorization": f"Bearer {SERVICE_KEY}",
        "Content-Type": content_type,
        "x-upsert": "true",
    }

    def send(method: str) -> requests.Response:
        # Re-opened per attempt: a retry must send the whole file again.
        with src.open("rb") as f:
            return requests.request(method, url, headers=headers, data=f, timeout=120)

    r = with_retry(f"POST {bucket}/{path}", lambda: send("POST"), transient=_TRANSIENT)
    if r.status_code == 409:  # some Storage versions reject POST-over-existing
        r = with_retry(f"PUT {bucket}/{path}", lambda: send("PUT"), transient=_TRANSIENT)
    if not r.ok:
        raise RuntimeError(f"storage upload failed {r.status_code}: {r.text[:300]}")


# ── Cloudflare Stream ───────────────────────────────────────────────────

def cf_upload(mp4: Path, meta: dict[str, str]) -> str:
    """Simple (non-tus) upload. Returns cf video uid."""
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT}/stream"
    with mp4.open("rb") as f:
        files = {"file": (mp4.name, f, "video/mp4")}
        data = {"meta": json.dumps(meta)}
        r = requests.post(
            url,
            headers={"Authorization": f"Bearer {CF_TOKEN}"},
            files=files,
            data=data,
            timeout=600,
        )
    if not r.ok:
        raise RuntimeError(f"CF Stream upload failed: {r.status_code} {r.text[:500]}")
    body = r.json()
    if not body.get("success"):
        raise RuntimeError(f"CF Stream upload not successful: {body}")
    return body["result"]["uid"]


# ── job pipeline ────────────────────────────────────────────────────────

def claim_job() -> dict[str, Any] | None:
    """Optimistic lock: pick oldest queued row, UPDATE if still queued.

    `step=render` only. `render_jobs` carries three kinds of work since
    2026-08-21 — the legacy whole-film render, and the home tour's `tag` and
    `plan` steps, which produce no video. Without this filter a tag job would
    be handed to `process_job`, which would try to render a film from it and
    fail on the null video_row_id.
    """
    rows = sb_get(
        "render_jobs",
        {
            "select": "id,listing_id,video_row_id,attempts,orientations,engine,run_id",
            "status": "eq.queued",
            "step": "eq.render",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    job = rows[0]
    updated = sb_patch(
        "render_jobs",
        {"id": f"eq.{job['id']}", "status": "eq.queued"},
        {"status": "running", "attempts": job["attempts"] + 1},
    )
    if not updated:
        # Someone else grabbed it — try again next tick.
        return None
    return job


def format_price(price: int | None) -> str:
    if not price:
        return ""
    return f"${price:,}"


def format_specs(beds: Any, baths: Any, sqft: Any) -> str:
    parts: list[str] = []
    if beds:
        parts.append(f"{beds} bd")
    if baths:
        parts.append(f"{baths} ba")
    if sqft:
        parts.append(f"{int(sqft):,} sqft")
    return " · ".join(parts)


DEFAULT_BGM_VIBE = "acoustic"


def pick_bgm(vibe: str = DEFAULT_BGM_VIBE) -> Path | None:
    """A random reviewed .mp3 from `vibe`, or None if that bucket is empty.

    Only tracks that passed review are on disk at all — `pull-bgm.sh` skips
    anything the state sidecar lists as rejected or pending — so choosing at
    random here is choosing among things a human already approved.

    `vibe` is a parameter as of 2026-08-20, when generation made the other
    three buckets fillable again (owner: "good background music with different
    types for different vibe"). Nothing passes one yet, so every render still
    gets warm-acoustic exactly as before; an unknown or empty vibe falls back
    to it rather than rendering silent.
    """
    for name in (vibe, DEFAULT_BGM_VIBE):
        bucket = BGM_DIR / name
        if not bucket.exists():
            continue
        tracks = sorted(bucket.glob("*.mp3"))
        if tracks:
            return random.choice(tracks)
    return None


#: How long two tracks overlap where a film's music changes — `BGM_SWITCH_FADE_S`
#: in apps/web/lib/bgm/select.ts, which chose the moment.
BGM_SWITCH_FADE_S = 3.0


def join_bgm(first: Path, second: Path, at_s: float, workdir: Path) -> Path | None:
    """`first` until `at_s`, crossfading into `second` from its start (phase868).

    The newer tracks run 85-89 s and a city film about two minutes, so a city
    film's plan may name two. Each is levelled before the join so the change is
    of tune, not of volume; the bed is levelled again in `mux_audio`. None on
    any failure — the film then plays the first track, looped, as before.
    """
    if at_s <= BGM_SWITCH_FADE_S:
        return None
    out = workdir / "bgm-joined.wav"
    half = BGM_SWITCH_FADE_S / 2
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(first), "-i", str(second),
             "-filter_complex",
             f"[0:a]atrim=0:{at_s + half:.3f},loudnorm=I=-16[a];"
             f"[1:a]loudnorm=I=-16[b];"
             f"[a][b]acrossfade=d={BGM_SWITCH_FADE_S}:c1=tri:c2=tri[o]",
             "-map", "[o]", "-ar", "48000", str(out)],
            check=True, capture_output=True, timeout=180,
        )
        return out
    except Exception as exc:  # noqa: BLE001 — one track looped is still a film
        print(f"[bgm] join failed: {exc}", flush=True)
        return None


# ── narration ───────────────────────────────────────────────────────────────
#
# The script is written by the plan step (lib/poi/tour-orchestrator/narration.ts)
# and arrives on the assembly row as `narration`. It is spoken HERE because this
# is the only place the real timeline exists: clip lengths come from ffprobe on
# the rendered files, laid out with crossfades. Segments are anchored to clip
# INDICES for that reason — the plan's seconds are an estimate.

TTS_MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-3.1-flash-tts-preview")
#: The models narration falls back to, in order, when the one before has spent
#: its daily quota (100 requests each). All three take the same prebuilt voice
#: names, so the narrator keeps their voice; a film is voiced by ONE of them.
TTS_MODELS: tuple[str, ...] = tuple(
    dict.fromkeys(
        (TTS_MODEL, "gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts")
    )
)
#: model → epoch seconds until which its daily quota is spent. Per process.
_TTS_SPENT_UNTIL: dict[str, float] = {}

# Levels, measured rather than judged. Gemini TTS returns about -20 dB mean and
# the music bed sits at -15.7, so summing them leaves the words underneath the
# music and inaudible — the first cut of this played as music-only with the
# narration technically present. Normalising each line to -14 LUFS and dropping
# the bed to roughly -29 dB puts the voice ~10 dB clear.
VO_LOUDNORM = "loudnorm=I=-14:TP=-1.5:LRA=11"
# The bed is normalised rather than scaled, because the warm-acoustic bucket
# spans 12.6 dB (-11.4 to -24.0 across its tracks) and pick_bgm chooses at
# random. A fixed multiplier left the same narration clearly above the music on
# one track and fighting it on another.
MUSIC_BED_LOUDNORM = "loudnorm=I=-26:TP=-6:LRA=11"
# Music-only tours keep the level they have always had; nothing about them
# changed here.
MUSIC_VOL_ALONE = 0.55
STEREO_48K = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo"


def clip_start_times(durs: list[float], xfade: float) -> list[float]:
    """When each clip actually begins on the finished timeline.

    Same derivation the on-screen place labels use: a crossfade overlaps the
    outgoing clip, so clip i starts one transition after the offset that
    introduced it.
    """
    offsets = crossfade_offsets(durs, xfade)
    return [0.0] + [offsets[i - 1] + xfade for i in range(1, len(durs))]


# A city film speaks a line every few seconds — thirteen to fifteen TTS calls
# in under a minute, which is over the preview model's per-minute rate limit.
# The first cut lost three lines to 429 (2026-11-15); with waits of 5-10-20-30s
# the third still lost one, because 65s of retrying can end just short of the
# window reopening. The last two waits make sure it cannot.
TTS_RETRY_DELAYS_S: tuple[float, ...] = (5, 10, 20, 30, 45, 60)


def _tts_post(text: str, voice: str, model: str, timeout: float = 120) -> requests.Response:
    r = requests.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        headers={
            "x-goog-api-key": os.environ["GEMINI_API_KEY"],
            "content-type": "application/json",
        },
        json={
            "contents": [{"parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}
                },
            },
        },
        timeout=timeout,
    )
    if is_daily_quota(r.status_code, r.text):
        raise TtsDailyQuota(
            f"{model}'s daily request quota is spent",
            model=model,
            retry_after_s=retry_after_s(r.text),
        )
    return r


def tts_line(text: str, voice: str, out_wav: Path, model: str = TTS_MODEL) -> bool:
    """Speak one line. False on a failure a film can live with — narration is
    never worth a tour. A spent DAILY quota is not one of those: every line
    after it would fail the same way, so it is raised and fails the assembly.
    """
    try:
        resp = with_retry(
            "tts",
            lambda: _tts_post(text, voice, model),
            transient=_TRANSIENT,
            delays=TTS_RETRY_DELAYS_S,
        )
        resp.raise_for_status()
        parts = resp.json()["candidates"][0]["content"]["parts"]
        b64 = next(p["inlineData"]["data"] for p in parts if p.get("inlineData"))
    except TtsDailyQuota:
        raise
    except Exception as exc:  # noqa: BLE001 — any failure falls back to music
        print(f"[narration] tts failed: {exc}", flush=True)
        return False

    pcm = out_wav.with_suffix(".pcm")
    pcm.write_bytes(base64.b64decode(b64))
    # The API returns headerless 24 kHz mono PCM.
    subprocess.run(
        ["ffmpeg", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1",
         "-i", str(pcm), str(out_wav)],
        check=True, capture_output=True, timeout=60,
    )
    return out_wav.exists()


#: A take whose last 60 ms are louder than this was cut off mid-word: the
#: model stopped before it finished (phase810 — Echelon's last line ended on
#: "…Ace Hardware and Pub", at about −15 dBFS). A finished take ends in quiet.
TAKE_END_MAX_DBFS = -35.0


def _ends_cut(wav: Path) -> bool:
    """Whether a take stops while still speaking."""
    try:
        with wave.open(str(wav)) as w:
            rate, width, frames = w.getframerate(), w.getsampwidth(), w.getnframes()
            if width != 2 or frames == 0:
                return False
            n = min(frames, max(1, int(rate * 0.06)))
            w.setpos(frames - n)
            tail = array.array("h", w.readframes(n))
    except Exception:  # noqa: BLE001 — unreadable is not proof of a cut
        return False
    if not tail:
        return False
    rms = math.sqrt(sum(x * x for x in tail) / len(tail))
    return 20 * math.log10(max(rms, 1.0) / 32768.0) > TAKE_END_MAX_DBFS


def tts_line_whole(text: str, voice: str, out_wav: Path, model: str) -> bool:
    """`tts_line`, asked once more when the take stops mid-word."""
    if not tts_line(text, voice, out_wav, model):
        return False
    if _ends_cut(out_wav):
        print("[narration] a take stopped mid-word; voicing it again", flush=True)
        tts_line(text, voice, out_wav, model)
    return True


def _silences(wav: Path, min_s: float = 0.4) -> list[tuple[float, float]]:
    """(start, end) of every pause of `min_s` or more in a narration wav."""
    err = subprocess.run(
        ["ffmpeg", "-i", str(wav), "-af", f"silencedetect=noise=-38dB:d={min_s}",
         "-f", "null", "-"],
        capture_output=True, text=True, timeout=120,
    ).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", err)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
    return list(zip(starts, ends))


def tts_film(
    lines: list[tuple[int, str]], voice: str, workdir: Path, model: str
) -> dict[int, Path] | None:
    """Speak a whole film in ONE request and cut it back into its lines.

    One request is one unit of the daily quota whatever its length, so this is
    1 where line-by-line is 6-15 (phase510). `lines` are (clip index, text).
    None when the request fails or the audio does not clearly hold every line
    (`split_film_audio`) — the caller then voices the film line by line, as
    before. A spent daily quota is raised, as in `tts_line`.
    """
    texts = [t for _, t in lines]
    whole = workdir / "vo-film.wav"
    try:
        resp = with_retry(
            "tts",
            lambda: _tts_post(film_script(texts), voice, model, timeout=300),
            transient=_TRANSIENT,
            delays=TTS_RETRY_DELAYS_S,
        )
        resp.raise_for_status()
        parts = resp.json()["candidates"][0]["content"]["parts"]
        b64 = next(p["inlineData"]["data"] for p in parts if p.get("inlineData"))
        pcm = whole.with_suffix(".pcm")
        pcm.write_bytes(base64.b64decode(b64))
        subprocess.run(
            ["ffmpeg", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1",
             "-i", str(pcm), str(whole)],
            check=True, capture_output=True, timeout=60,
        )
        spans = split_film_audio(_silences(whole), _wav_seconds(whole), texts)
        if spans is None:
            print("[narration] one-request audio did not split into its lines", flush=True)
            return None
        out: dict[int, Path] = {}
        # The model can stop before the last word (phase810); only the last line
        # meets the end of the audio, so only it is voiced again, alone.
        last_cut = _ends_cut(whole)
        for (idx, text), (start, end) in zip(lines, spans):
            if last_cut and idx == lines[-1][0]:
                wav = workdir / f"vo-{idx}.wav"
                print("[narration] the film's audio stopped mid-word; its last line again, alone", flush=True)
                if not tts_line_whole(text, voice, wav, model):
                    return None
                out[idx] = wav
                continue
            wav = workdir / f"vo-{idx}.wav"
            # A breath of silence either side, so a cut never clips a consonant.
            a, b = max(0.0, start - 0.05), end + 0.05
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", f"{a:.3f}", "-to", f"{b:.3f}",
                 "-i", str(whole), "-af", "silenceremove=start_periods=1:start_threshold=-45dB",
                 str(wav)],
                check=True, capture_output=True, timeout=60,
            )
            out[idx] = wav
        return out
    except TtsDailyQuota:
        raise
    except Exception as exc:  # noqa: BLE001 — fall back to line by line
        print(f"[narration] one-request tts failed: {exc}", flush=True)
        return None


def _wav_seconds(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True, timeout=15,
    )
    return float(out.stdout.strip())


def _speed_up(src: Path, tempo: float, dest: Path) -> bool:
    """Re-render a line at `tempo` — faster above 1, slower below. Pitch is preserved by atempo."""
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(src),
             "-filter:a", f"atempo={tempo:.4f}", str(dest)],
            check=True, capture_output=True, timeout=60,
        )
        return dest.exists()
    except Exception as exc:  # noqa: BLE001 — keep the original on failure
        print(f"[narration] atempo failed: {exc}", flush=True)
        return False


#: Voiced lines are kept here, one file a line (`narration_line_path`).
NARRATION_BUCKET = "clip-renders"


def _narration_cached(voice: str, text: str, wav: Path) -> bool:
    """Fetch a line voiced before. False when it never was, or cannot be read."""
    try:
        storage_download(NARRATION_BUCKET, narration_line_path(voice, text), wav)
        return _wav_seconds(wav) > 0
    except Exception:  # noqa: BLE001 — a miss is the ordinary case
        wav.unlink(missing_ok=True)
        return False


def _narration_keep(voice: str, text: str, wav: Path) -> None:
    """Keep a newly voiced line. A failed upload costs a later TTS call, not the film."""
    try:
        storage_upload(NARRATION_BUCKET, narration_line_path(voice, text), wav, "audio/wav")
    except Exception as exc:  # noqa: BLE001
        print(f"[narration] line not kept: {exc}", flush=True)


def render_narration(
    narration: dict[str, Any],
    starts: list[float],
    workdir: Path,
    total: float,
    replicated_voice: str | None = None,
    cues: list[dict[str, Any]] | None = None,
) -> list[tuple[Path, float]]:
    """Synthesise each segment and place it. Overruns are resolved in
    `narration_timing.plan_narration_starts`, where the true durations are
    finally known — the plan can only estimate them.

    `replicated_voice` (phase440): an agent's own voice for their Spotlight —
    every line on the one model that speaks a replicated voice, no fallback
    chain (another model would be a different narrator).

    `cues` (phase990), when given, is filled with the subtitles of what was
    placed: each line cut into phrases and timed on the film's clock
    (`captions.line_cues`). Percho's own voices only — a Spotlight's film
    shows none.
    """
    voice = replicated_voice or narration.get("voice") or "Kore"
    made: list[dict[str, Any]] = []
    if replicated_voice:
        for seg in narration.get("segments") or []:
            text = (seg.get("text") or "").strip()
            idx = seg.get("startClip")
            if not text or not isinstance(idx, int) or not (0 <= idx < len(starts)):
                continue
            wav = workdir / f"vo-{idx}.wav"
            if spotlight.tts_replicated(text, replicated_voice, wav):
                made.append({"wav": wav, "start": starts[idx], "dur": _wav_seconds(wav)})
        made.sort(key=lambda m: m["start"])
        kept, _shifted, _sped, _dropped = plan_narration_starts(made, total, _speed_up)
        print(f"[narration] {len(kept)} line(s) in the agent's voice", flush=True)
        return [(m["wav"], m["start"]) for m in kept]
    # One model voices the whole film. When the one in use runs out mid-film,
    # the film starts over on the next — two models reading alternate lines
    # would be two slightly different narrators.
    model = ""
    lines: list[tuple[int, str]] = []
    for seg in narration.get("segments") or []:
        text = (seg.get("text") or "").strip()
        idx = seg.get("startClip")
        if text and isinstance(idx, int) and 0 <= idx < len(starts):
            lines.append((idx, text))
    # Lines voiced before are read back, not voiced again (phase594): a re-cut
    # that changes only the picture — a figure's place, the end card — is the
    # same words in the same voice, and used to spend the day's TTS quota on a
    # second take of a film nobody had asked to re-voice.
    text_of = dict(lines)
    kept_lines: list[dict[str, Any]] = []
    missing: list[tuple[int, str]] = []
    for idx, text in lines:
        wav = workdir / f"vo-{idx}.wav"
        if _narration_cached(voice, text, wav):
            kept_lines.append(
                {"wav": wav, "start": starts[idx], "dur": _wav_seconds(wav), "idx": idx}
            )
        else:
            missing.append((idx, text))
    if kept_lines:
        print(f"[narration] {len(kept_lines)}/{len(lines)} line(s) voiced before", flush=True)
    lines = missing
    made = []
    how = "one request"
    if lines:
        for model in usable_tts_models(TTS_MODELS, _TTS_SPENT_UNTIL, time.time()):
            made = []
            try:
                # The whole film in one request first: 1 of the day's 100, not 6-15.
                film = tts_film(lines, voice, workdir, model)
                if film is not None:
                    made = [
                        {"wav": wav, "start": starts[idx], "dur": _wav_seconds(wav), "idx": idx}
                        for idx, wav in film.items()
                    ]
                    break
                how = "line by line"
                for idx, text in lines:
                    wav = workdir / f"vo-{idx}.wav"
                    if tts_line_whole(text, voice, wav, model):
                        made.append(
                            {"wav": wav, "start": starts[idx], "dur": _wav_seconds(wav), "idx": idx}
                        )
                break
            except TtsDailyQuota as spent:
                _TTS_SPENT_UNTIL[model] = time.time() + spent.retry_after_s
                print(f"[narration] {spent}; voicing the film on the next model", flush=True)
        else:
            raise TtsDailyQuota(
                "every narration model's daily quota is spent — assemble again after they reset"
            )
        for m in made:
            _narration_keep(voice, text_of[m["idx"]], m["wav"])
    else:
        model, how = "no model", "every line voiced before"
    made = kept_lines + made

    # A rushed take is slowed as a whole (phase868): the same voice reads one
    # film at 138 words a minute and the next at 170.
    tempo = pace_tempo(
        sum(len(text_of[m["idx"]].split()) for m in made if m.get("idx") in text_of),
        sum(m["dur"] for m in made),
    )
    if tempo < 1.0:
        for m in made:
            slow = m["wav"].with_name(f"{m['wav'].stem}-paced.wav")
            if _speed_up(m["wav"], tempo, slow):
                m["wav"], m["dur"] = slow, m["dur"] / tempo
        print(f"[narration] rushed take slowed to {tempo:.2f}x", flush=True)

    made.sort(key=lambda m: m["start"])
    kept, shifted, sped, dropped = plan_narration_starts(made, total, _speed_up)

    note = ""
    if sped or shifted or dropped:
        note = f" ({sped} sped up, {shifted} shifted, {dropped} dropped)"
    print(
        f"[narration] {len(kept)}/{len(narration.get('segments') or [])} line(s) "
        f"in voice {voice} on {model}, {how}{note}",
        flush=True,
    )
    if cues is not None:
        for m in kept:
            text = text_of.get(m.get("idx", -1))
            if text:
                # Short pauses too: a phrase changes where the voice breathes.
                cues.extend(line_cues(text, m["start"], m["dur"], _silences(m["wav"], 0.18)))
    return [(m["wav"], m["start"]) for m in kept]


def mux_audio(
    video: Path,
    bgm: Path | None,
    placed: list[tuple[Path, float]],
    total: float,
    workdir: Path,
) -> Path:
    """Music under narration, each line at its own anchor.

    Returns the input untouched when there is nothing to add.
    """
    if not bgm and not placed:
        return video
    out = workdir / "tour_audio.mp4"
    cmd: list[str] = ["ffmpeg", "-y", "-i", str(video)]
    filters: list[str] = []

    bgm_idx = None
    if bgm:
        bgm_idx = 1
        cmd += ["-stream_loop", "-1", "-i", str(bgm)]
        fade_start = max(0.0, total - 2.0)
        level = MUSIC_BED_LOUDNORM if placed else f"volume={MUSIC_VOL_ALONE}"
        filters.append(
            f"[{bgm_idx}:a]atrim=0:{total:.3f},{level},"
            f"afade=t=out:st={fade_start:.3f}:d=2,{STEREO_48K}[bg]"
        )

    vo_labels: list[str] = []
    for n, (wav, start) in enumerate(placed):
        i = (bgm_idx or 0) + 1 + n
        cmd += ["-i", str(wav)]
        ms = int(round(start * 1000))
        filters.append(f"[{i}:a]{VO_LOUDNORM},{STEREO_48K},adelay={ms}|{ms}[d{n}]")
        vo_labels.append(f"[d{n}]")

    if vo_labels:
        # Segments never overlap, so sum them; amix's default normalize would
        # divide every line by the number of lines instead.
        filters.append(
            f"{''.join(vo_labels)}amix=inputs={len(vo_labels)}:duration=longest:"
            f"normalize=0,apad=whole_dur={total:.3f}[vo]"
        )
        if bgm:
            filters.append("[vo]asplit=2[vo1][vosc]")
            # sidechaincompress stops at the shorter input, which truncated the
            # music the first time this ran; apad restores the full length.
            filters.append(
                "[bg][vosc]sidechaincompress=threshold=0.03:ratio=12:"
                f"attack=15:release=350,apad=whole_dur={total:.3f}[duck]"
            )
            filters.append(
                "[duck][vo1]amix=inputs=2:duration=first:normalize=0,"
                "alimiter=limit=0.95[a]"
            )
        else:
            filters.append("[vo]alimiter=limit=0.95[a]")
    else:
        filters.append("[bg]anull[a]")

    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "0:v:0", "-map", "[a]",
        "-t", f"{total:.3f}",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        str(out),
    ]
    subprocess.run(cmd, check=True, cwd=str(REPO_ROOT), timeout=600)
    return out


def build_overlay(listing: dict[str, Any], photo_count: int) -> dict[str, Any]:
    address = listing.get("address") or ""
    city = listing.get("city") or ""
    state = listing.get("state") or ""
    neighborhood = listing.get("neighborhood") or ""
    location_line = neighborhood
    if city:
        location_line = f"{neighborhood} · {city}" if neighborhood else city
    if state and state not in location_line:
        location_line = f"{location_line}, {state}" if location_line else state

    # No text overlays anywhere — user wants a fully clean video (Phase 71.5).
    show_on: list[int] = []

    return {
        "price_display": format_price(listing.get("price")),
        "specs": format_specs(listing.get("beds"), listing.get("baths"), listing.get("sqft")),
        "address": address,
        "neighborhood": location_line,
        "show_on_clips": show_on,
    }


def process_job(job: dict[str, Any]) -> None:
    listing_id = job["listing_id"]
    video_row_id = job["video_row_id"]
    workdir = Path(tempfile.mkdtemp(prefix=f"render-{job['id'][:8]}-"))
    print(f"[job {job['id']}] workdir={workdir}", flush=True)

    try:
        # 1. Fetch listing details.
        listings = sb_get(
            "listings",
            {
                "select": "id,address,city,state,neighborhood,price,beds,baths,sqft,ai_style",
                "id": f"eq.{listing_id}",
            },
        )
        if not listings:
            raise RuntimeError(f"listing {listing_id} not found")
        listing = listings[0]

        # 2. Fetch photos in sort order (with id + dimensions for tagger).
        #    Phase 95: also pull `ai_tags`/`tagged_at` so we can reuse prior
        #    vision labels and avoid re-billing the vision model on repeat renders.
        photos = sb_get(
            "listing_photos",
            {
                "select": "id,storage_path,sort_order,width,height,ai_tags,tagged_at,"
                          "enhanced_path,enhanced_status",
                "listing_id": f"eq.{listing_id}",
                "order": "sort_order.asc",
            },
        )
        if len(photos) < 3:
            raise RuntimeError(f"only {len(photos)} photos, need >=3")

        # 3. Download photos. Filename encodes sort_order + photo id so the
        #    Phase 93 shot planner (which references photos by sort_order or
        #    id) can match them back inside generate.py's --shot-plan loader.
        photo_paths: list[Path] = []
        photo_records: list[dict[str, Any]] = []
        for p in photos:
            path = p["storage_path"]
            # 2026-08-03: read the ENHANCED file when an admin approved it.
            # `storage_path` stays the provenance record either way, so the
            # photo_records entry below still points at the original row.
            read_path = approved_enhanced_path(p) or path
            sort_i = int(p.get("sort_order") or 0)
            pid = p["id"]
            ext = Path(read_path).suffix or ".jpg"
            dest = workdir / f"{sort_i:03d}_{pid}{ext}"
            storage_download(PHOTO_BUCKET, read_path, dest)
            photo_paths.append(dest)
            probed = probe_dims(dest)
            photo_records.append({
                "probe_w": probed[0] if probed else None,
                "probe_h": probed[1] if probed else None,
                "id": pid,
                "sort_order": sort_i,
                "local_path": str(dest),
                "storage_path": path,
                "width": p.get("width"),
                "height": p.get("height"),
                # Phase 95: pre-loaded ai_tags (may be None). Used below to
                # skip re-tagging already-labeled photos.
                "cached_ai_tags": p.get("ai_tags"),
                "tagged_at": p.get("tagged_at"),
            })
            print(f"[job {job['id']}] downloaded {dest.name}", flush=True)

        # 3b. Decide orientation. Phase 75 (2026-07-07): strictly one-or-the-
        # other. ≥80% horizontal photos → landscape only (feed uses it with
        # object-contain letterbox, fullscreen fills). Otherwise portrait
        # only (no fullscreen button in feed). Prior to phase 75 we always
        # rendered portrait and optionally added landscape on top — that
        # double-render wasted CF Stream storage/encode for every landscape
        # listing because 74.17 made the feed use the landscape uid whenever
        # available. Owner: "两种情况下，都只有一个视频".
        want_landscape = photos_are_mostly_landscape(photo_paths)
        landscape_ratio = sum(1 for p in photo_paths if probe_orientation(p) == "landscape") / len(photo_paths)
        # 2026-07-28: the feed card is 1:1, so the tour is always rendered SQUARE
        # regardless of source orientation — the square canvas is the least-
        # upscaling shape for both landscape and portrait FMLS photos, and the
        # card no longer letterboxes anything. `want_landscape` /
        # `landscape_ratio` are still computed because they're logged below and
        # used by the shot planner's framing decisions.
        # 2026-08-03: TWO renders, one per surface. Owner: "需要分一个 ios 一个 web".
        #
        # Since 2026-07-28 we rendered SQUARE only, because the mobile feed card's
        # media block is 1:1. But web (`/browse`, `/v/...`) plays a 9:16 or 16:9
        # card and its loaders never even SELECT cf_video_id_square — so a
        # square-only listing (5122 Lower Creek Street) has literally no uid web
        # can read and the video just doesn't play there.
        #
        # One asset cannot serve both without letterboxing one of them, so:
        #   square    -> cf_video_id_square    -> iOS feed card
        #   landscape -> cf_video_id_landscape -> web
        # Web gets landscape rather than portrait because every production FMLS
        # photo set is horizontal; portrait would blur-letterbox ~30% of frame.
        # The job may target ONE surface (the admin's two buttons), so an iOS
        # re-render leaves the web asset alone. NULL/absent = render both.
        requested = job.get("orientations") or None
        orientations = list(requested) if requested else ["square", "landscape"]
        # NULL = kenburns, so every job queued before the engine column existed
        # renders exactly as it did before.
        engine = job.get("engine") or "kenburns"
        print(
            f"[job {job['id']}] landscape_ratio={landscape_ratio:.2f} "
            f"orientations={orientations} engine={engine}",
            flush=True,
        )

        # 4. Write overlay JSON.
        overlay = build_overlay(listing, len(photos))
        overlay_path = workdir / "overlay.json"
        overlay_path.write_text(json.dumps(overlay, indent=2))

        # 4b. Phase 93: vision-driven shot plan for listing home tours.
        #    Runs Gemini 2.5 Flash on every photo, then photo_selector picks
        #    the 8-14 best in narrative order. Any failure (missing API key,
        #    network, bad JSON) falls back to the legacy "all photos in
        #    sort_order" path — the video still ships.
        #
        #    Phase 95: results are now persisted to `listing_photos.ai_tags`
        #    and `listings.ai_style`. Photos with `tagged_at IS NOT NULL`
        #    reuse the cached tags — repeat renders of the same listing do
        #    zero vision calls unless new photos are uploaded.
        shot_plan_path: Path | None = None
        listing_captions_path: Path | None = None
        try:
            # NOTE: there is deliberately NO api-key gate here.
            #
            # This used to be `if not os.environ.get("ANTHROPIC_API_KEY"): raise`,
            # which was correct when photo_tagger POSTed api.anthropic.com. The
            # tagger was ported to Bedrock (instance role, no key material) but
            # this gate was left behind, so on the EC2 host the vision block
            # raised immediately, the fail-open except swallowed it, and EVERY
            # render silently fell back to the legacy full-length path — no shot
            # plan, no pacing curve, no captions.
            # A gate on a credential the code no longer uses is worse than no
            # gate: it looks like a safety check and is actually a kill switch.
            # The tagger now reads GEMINI_API_KEY (migrated off Bedrock
            # 2026-08-08); a missing key raises RuntimeError inside
            # tag_listing_photos and lands in the fail-open except below.

            # Split cached vs. needs-tagging.
            need_tag = [p for p in photo_records if not p.get("tagged_at")]
            cached_tagged: list[dict[str, Any]] = []
            for p in photo_records:
                if p.get("tagged_at") and isinstance(p.get("cached_ai_tags"), dict):
                    row = dict(p["cached_ai_tags"])
                    row["id"] = p["id"]
                    row["_id"] = p["id"]
                    row["sort_order"] = p["sort_order"]
                    row["_sort_order"] = p["sort_order"]
                    cached_tagged.append(row)

            newly_tagged: list[dict[str, Any]] = []
            style_info: dict[str, Any] | None = None
            if need_tag:
                print(
                    f"[job {job['id']}] tagging {len(need_tag)} new photos w/ Gemini vision "
                    f"(reusing {len(cached_tagged)} cached)",
                    flush=True,
                )
                tag_result = tag_listing_photos(need_tag, listing)
                newly_tagged = tag_result["photos"]
                style_info = tag_result["style"]

                # Persist per-photo results. `ai_score` = quality * hero_score
                # (POI convention). Any per-photo call that errored has
                # `{"error": ...}` in the tag dict — we still stamp
                # `tagged_at` so we don't infinitely retry a broken frame,
                # but leave `ai_tags` null.
                now = _now_iso()
                for r in newly_tagged:
                    pid = r.get("id")
                    if not pid:
                        continue
                    if "error" in r:
                        # Mark as attempted so the next render doesn't retry
                        # the same broken frame. `ai_tags` stays null.
                        sb_patch(
                            "listing_photos",
                            {"id": f"eq.{pid}"},
                            {
                                "tagged_at": now,
                                "ai_model": MODEL_NAME,
                            },
                        )
                        continue
                    ai_tags = {
                        k: v for k, v in r.items()
                        if not k.startswith("_") and k not in ("id", "sort_order")
                    }
                    q = float(r.get("quality") or 0.0)
                    hs = float(r.get("hero_score") or 0.0)
                    ai_score = round(q * hs, 2)
                    sb_patch(
                        "listing_photos",
                        {"id": f"eq.{pid}"},
                        {
                            "ai_tags": ai_tags,
                            "ai_score": ai_score,
                            "ai_model": MODEL_NAME,
                            "tagged_at": now,
                        },
                    )

            # Style: prefer freshly-computed (based on new hero photos), else
            # fall back to cached listing.ai_style, else default.
            if style_info is None:
                cached_style = listing.get("ai_style") if isinstance(listing, dict) else None
                style_info = cached_style if isinstance(cached_style, dict) else {
                    "style": "modern",
                    "confidence": 0.0,
                }
            elif style_info and isinstance(style_info, dict):
                # Persist listing-level style aggregation.
                sb_patch(
                    "listings",
                    {"id": f"eq.{listing_id}"},
                    {"ai_style": style_info},
                )

            tagged = cached_tagged + newly_tagged
            valid_tags = [r for r in tagged if r.get("room_type") and not r.get("error")]
            if not valid_tags:
                raise RuntimeError(
                    f"zero valid vision tags ({len(tagged)} attempted) — "
                    "legacy render instead of a degenerate 1-clip video"
                )
            style = style_info.get("style", "modern")
            # The planner sizes the short beats around how much of a photo a
            # clip can reveal, which needs the photo's shape. The DB column is
            # NULL for most rows, so use what we probed off the local file.
            dims_by_id = {
                r["id"]: (r.get("probe_w"), r.get("probe_h"))
                for r in photo_records
            }
            for t in tagged:
                pw, ph = dims_by_id.get(t.get("id"), (None, None))
                if pw and ph:
                    t["width"], t["height"] = pw, ph
            plan = build_plan(tagged, style, listing_id)
            # 2026-08-01 — NO on-screen text on the listing tour at all.
            #
            # The owner's read: a caption band on the swipe card's video is a
            # wall between the buyer and the house ("不够沉浸"). The video is now
            # a purely visual object; the WORDS moved to Explore, where the
            # buyer opts into reading and gets a caption per photo over the FULL
            # photo set (not just the 8-14 clips the planner picked).
            #
            # `shot["caption"]` is deliberately NOT set: generate.py reads it as
            # `v2_cap` for its ffmpeg drawtext fallback, so leaving it unset is
            # what turns that path off. `captions.json` is not written either,
            # so the HTML→PNG band never renders. Both caption systems are off
            # by absence of input, not by a flag — see `--captions` below.
            #
            # `caption_for_shot` (photo_selector) is no longer imported here —
            # this was its only caller. It still lives in photo_selector.py,
            # where `build_plan` and the Explore gallery's room labels can use
            # it; nothing in the renderer calls it now.
            shot_plan_path = workdir / "shot_plan.json"
            shot_plan_path.write_text(json.dumps({
                "plan": plan,
                "listing": listing,
                "style": style_info,
            }, indent=2))

            # The Phase 100 LISTING caption band used to be built here, writing
            # `captions.json` with one {kicker, txt} per clip. It is GONE
            # (2026-08-01) — see the note above. `listing_captions_path` stays
            # None for the whole listing path, so `--captions` is never passed
            # and generate.py renders no PNG band. The LISTING archetype in
            # `overlay.html` is now unreached from this pipeline; it is left in
            # place rather than deleted so the decision is reversible in one
            # line, and because `overlay.html` still serves 6 bucket archetypes.
            print(
                f"[job {job['id']}] shot plan: style={style} "
                f"clips={len(plan)} (of {len(tagged)} tagged)",
                flush=True,
            )

            # Persist WHICH photos got used, so the admin photo table can answer
            # "is this photo in the video?". The plan is otherwise thrown away
            # with the temp workdir. Clear the whole listing first, then stamp
            # the chosen ones, so a photo dropped by a re-render stops claiming
            # it is in the tour.
            try:
                sb_patch(
                    "listing_photos",
                    {"listing_id": f"eq.{listing_id}"},
                    {"used_in_video_at": None, "used_clip_index": None},
                )
                stamped_at = _now_iso()
                for clip_i, shot in enumerate(plan):
                    pid = shot.get("id")
                    if not pid:
                        continue
                    sb_patch(
                        "listing_photos",
                        {"id": f"eq.{pid}"},
                        {"used_in_video_at": stamped_at, "used_clip_index": clip_i},
                    )
            except Exception:
                # Provenance only — never fail a good render over bookkeeping.
                traceback.print_exc()
        except Exception as e:  # noqa: BLE001
            print(f"[job {job['id']}] shot plan disabled: {e} — falling back to legacy path", flush=True)
            shot_plan_path = None
            listing_captions_path = None

        # 5. Run generate.py — one orientation only (see 3b).
        bgm_choice = pick_bgm()

        def render(orientation: str, out_path: Path) -> None:
            cmd = [
                # Explicit interpreter, NOT bare "python3".
                #
                # generate.py shells out to scripts/caption-render/render.py with
                # `sys.executable`, and that script needs `playwright`, which is
                # installed in the SYSTEM dist-packages only. A bare "python3"
                # resolves through PATH, so whoever launched the worker decides
                # the interpreter: under systemd that's /usr/bin/python3 (fine),
                # but launched from a shell with a venv active it's the venv
                # python, which has no playwright — caption rendering dies and
                # the whole render fails with a bare ffmpeg exit 1.
                # Pin it so the worker behaves the same however it is started.
                PYTHON_BIN,
                str(GENERATE_SCRIPT),
                "--photos",
                str(workdir),
                "--output",
                str(out_path),
                "--listing-overlay",
                str(overlay_path),
            ]
            # 2026-07-28: "square" is a resolution, not one of generate.py's two
            # --orientation choices, so it goes through --resolution (which
            # overrides --orientation). The feed card's media block is 1:1.
            if orientation == "square":
                cmd += ["--resolution", f"{SQUARE_EDGE}x{SQUARE_EDGE}",
                        # Pan only. Left/right travel preserves 100% of each
                        # source photo's HEIGHT — the owner's constraint. A zoom
                        # would crop top/bottom.
                        "--zoom-mode", "pan-lr"]
            else:
                cmd += ["--orientation", orientation]
            # Always explicit: generate.py's own default is kenburns (the only
            # engine that needs nothing but ffmpeg), while the product default
            # is whatever the API route wrote on the row.
            cmd += ["--engine", engine]
            if engine in ("depthflow", "mixed"):
                cmd += ["--depthflow-python", DEPTHFLOW_PYTHON]
            if bgm_choice:
                cmd += ["--bgm", str(bgm_choice)]
            if shot_plan_path is not None:
                cmd += ["--shot-plan", str(shot_plan_path)]
            if listing_captions_path is not None:
                cmd += ["--captions", str(listing_captions_path)]
            print(f"[job {job['id']}] running ({orientation}): {' '.join(cmd)}", flush=True)
            subprocess.run(cmd, check=True, cwd=str(REPO_ROOT))
            if not out_path.exists():
                raise RuntimeError(f"generate.py did not produce {out_path.name}")

        # Render + upload each orientation. A failure in either aborts the job
        # (the except below marks render_jobs failed), so we never leave a row
        # claiming ready with only half its uids.
        uids: dict[str, str] = {}
        for orientation in orientations:
            out_path = workdir / f"out_{orientation}.mp4"
            render(orientation, out_path)
            uids[orientation] = cf_upload(
                out_path,
                meta={
                    "name": f"{listing.get('address', 'Listing')} — home tour ({orientation})",
                    "listing_id": listing_id,
                    "orientation": orientation,
                },
            )
            print(f"[job {job['id']}] uploaded {orientation} to CF: {uids[orientation]}", flush=True)

        # 7. Update listing_videos: write ONLY the columns we actually rendered.
        #
        # Do NOT null the others. A single-surface job (the admin's per-surface
        # buttons) renders e.g. square only, and blanking cf_video_id_landscape
        # would destroy the web asset the other button just produced — the exact
        # opposite of splitting the two surfaces.
        #
        # For a full rebuild (`orientations` unset -> both), the API route has
        # already deleted the old row + its CF assets, so there is no stale uid to
        # clear here either.
        col_for = {
            "portrait": "cf_video_id",
            "landscape": "cf_video_id_landscape",
            "square": "cf_video_id_square",
        }
        patch_body: dict[str, Any] = {
            "external_url": None,
            "status": "ready",
        }
        for orient, uid in uids.items():
            patch_body[col_for[orient]] = uid
        sb_patch(
            "listing_videos",
            {"id": f"eq.{video_row_id}"},
            patch_body,
        )

        # 8. Mark job done.
        sb_patch("render_jobs", {"id": f"eq.{job['id']}"}, {"status": "done", "error": None})
        print(f"[job {job['id']}] done", flush=True)

    except Exception as e:
        err = f"{type(e).__name__}: {e}"
        print(f"[job {job['id']}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch("render_jobs", {"id": f"eq.{job['id']}"}, {"status": "failed", "error": err[:1000]})
        except Exception:
            traceback.print_exc()
        try:
            sb_patch("listing_videos", {"id": f"eq.{video_row_id}"}, {"status": "error"})
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── bucket-video pipeline (Phase 76.6, 2026-07-14) ──────────────────────


BUCKET_LABELS = {
    # Legacy 4 (pre-Phase-85 buckets, kept for old rows in DB).
    "walkable": "Walkable",
    "daily_drive": "Daily drive",
    "lifestyle": "Lifestyle",
    "commute": "Commute",
    # Phase 85: canonical 14 from lib/poi/types.ts INTENT_BUCKETS,
    # plus "amenities" (phase56) — the community's own facilities.
    "amenities": "Community Amenities",
    "schools": "Schools",
    "healthcare": "Healthcare",
    "dining": "Dining",
    "fitness": "Fitness & Wellness",
    "shopping": "Shopping",
    "daily_errands": "Daily Errands",
    "pets": "Pets",
    "nightlife": "Nightlife",
    "outdoor": "Outdoors & Parks",
    "transit": "Transit & Commute",
    "work_hubs": "Work Hubs",
    "kids": "Kids & Family",
    "asian_community": "Asian Community",
    "faith": "Faith Communities",
}


# Phase 85: 14 nearby buckets → 6 video-template archetypes.
# See lib/poi/types.ts INTENT_BUCKETS for the canonical bucket list.
# Archetypes drive caption layout in scripts/ken-burns/generate.py.
# Phase 89.1: Google Places `type` → human-readable label.
# Canonical copy of the label map (the web app no longer carries one).
# Falls back to bucket_label when nothing matches — do NOT invent generic
# labels like "Point of Interest" here.
POI_TYPE_LABEL = {
    # schools
    "primary_school": "Elementary School",
    "secondary_school": "High School",
    "school": "School",
    "university": "University",
    # dining
    "restaurant": "Restaurant",
    "cafe": "Cafe",
    "bakery": "Bakery",
    "meal_takeaway": "Takeout",
    "meal_delivery": "Delivery",
    # nightlife
    "bar": "Bar",
    "night_club": "Nightclub",
    "movie_theater": "Movie Theater",
    # shopping
    "shopping_mall": "Shopping Mall",
    "department_store": "Department Store",
    "clothing_store": "Clothing Store",
    # outdoor
    "park": "Park",
    "campground": "Campground",
    "tourist_attraction": "Attraction",
    # fitness
    "gym": "Gym",
    "spa": "Spa",
    # kids
    "amusement_park": "Amusement Park",
    "aquarium": "Aquarium",
    "zoo": "Zoo",
    "library": "Library",
    # daily_errands
    "supermarket": "Supermarket",
    "grocery_store": "Grocery Store",
    "pharmacy": "Pharmacy",
    "convenience_store": "Convenience Store",
    # faith
    "church": "Church",
    "mosque": "Mosque",
    "synagogue": "Synagogue",
    "hindu_temple": "Hindu Temple",
    # healthcare
    "hospital": "Hospital",
    "doctor": "Doctor",
    "dentist": "Dentist",
    # pets
    "veterinary_care": "Veterinary Clinic",
    "pet_store": "Pet Store",
    # transit
    "subway_station": "Subway Station",
    "train_station": "Train Station",
    "transit_station": "Transit Station",
    "airport": "Airport",
    "bus_station": "Bus Station",
}


def poi_type_label(primary_type, types, fallback):
    """Return the most-specific human label for a POI, else fallback."""
    if primary_type and primary_type in POI_TYPE_LABEL:
        return POI_TYPE_LABEL[primary_type]
    for t in types or []:
        if t in POI_TYPE_LABEL:
            return POI_TYPE_LABEL[t]
    return fallback


CAPTION_ARCHETYPE_MAP = {
    "schools": "TRUST",
    "healthcare": "TRUST",
    "amenities": "LIFESTYLE",
    "dining": "LIFESTYLE",
    "fitness": "LIFESTYLE",
    "shopping": "UTILITY",
    "daily_errands": "UTILITY",
    "pets": "UTILITY",
    "nightlife": "NARRATIVE",
    "outdoor": "MAP",
    "transit": "MAP",
    "work_hubs": "MAP",
    "kids": "MAGAZINE",
    "asian_community": "MAGAZINE",
    "faith": "MAGAZINE",
}


def claim_bucket_job() -> dict[str, Any] | None:
    """Pick oldest pending generated_videos row (scope in {intent_bucket,
    community_intent_bucket, listing_intent_bucket}) and flip to 'processing'
    atomically. Phase 92 (2026-07-15) added community-scoped rows; Phase 101
    (2026-07-16) added listing_intent_bucket — same render path as the legacy
    intent_bucket scope (both anchor on a listing), same listing_pois table.

    Same optimistic-lock pattern as claim_job(): filter status='pending' on
    both SELECT and PATCH so a concurrent worker cannot double-claim.
    """
    rows = sb_get(
        "generated_videos",
        {
            "select": "id,listing_id,community_id,scope,intent_bucket,input_photo_ids",
            "scope": "in.(intent_bucket,community_intent_bucket,listing_intent_bucket)",
            "status": "eq.pending",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    job = rows[0]
    updated = sb_patch(
        "generated_videos",
        {"id": f"eq.{job['id']}", "status": "eq.pending"},
        {"status": "processing"},
    )
    if not updated:
        return None
    return job


def process_bucket_job(job: dict[str, Any]) -> None:
    video_id = job["id"]
    scope = job.get("scope") or "intent_bucket"
    is_community = scope == "community_intent_bucket"
    listing_id = job.get("listing_id")
    community_id = job.get("community_id")
    bucket = job["intent_bucket"]
    input_photo_ids: list[str] = job.get("input_photo_ids") or []
    workdir = Path(tempfile.mkdtemp(prefix=f"bucket-{video_id[:8]}-"))
    owner_desc = f"community={community_id}" if is_community else f"listing={listing_id}"
    print(
        f"[bucket-job {video_id}] scope={scope} {owner_desc} bucket={bucket} "
        f"photos={len(input_photo_ids)} workdir={workdir}",
        flush=True,
    )

    try:
        if len(input_photo_ids) < 3:
            raise RuntimeError(f"only {len(input_photo_ids)} input photos, need >=3")

        if is_community and not community_id:
            raise RuntimeError("community_intent_bucket scope but community_id is null")
        if not is_community and not listing_id:
            raise RuntimeError("intent_bucket scope but listing_id is null")

        # 1. Resolve poi_photos rows (with POI join for captions).
        id_list = ",".join(input_photo_ids)
        photo_rows = sb_get(
            "poi_photos",
            {
                "select": "id,storage_path,poi_id,enhanced_path,enhanced_status,enhanced_at,enhanced_meta,width_px,height_px,outpainted_path,outpaint_status,outpainted_at,ai_tags,"
                          "pois!inner(display_name,primary_type,types)",
                "id": f"in.({id_list})",
            },
        )
        by_id = {p["id"]: p for p in photo_rows}
        # Distance source depends on scope: community_pois vs listing_pois.
        # Fetch once, index by poi_id.
        distinct_poi_ids: list[str] = list(
            {p["poi_id"] for p in photo_rows if p.get("poi_id")}
        )
        distance_by_poi: dict[str, float] = {}
        if distinct_poi_ids:
            dist_table = "community_pois" if is_community else "listing_pois"
            owner_filter = (
                {"community_id": f"eq.{community_id}"}
                if is_community
                else {"listing_id": f"eq.{listing_id}"}
            )
            lp_rows = sb_get(
                dist_table,
                {
                    "select": "poi_id,distance_m",
                    **owner_filter,
                    "poi_id": f"in.({','.join(distinct_poi_ids)})",
                },
            )
            for r in lp_rows:
                if r.get("distance_m") is not None:
                    distance_by_poi[r["poi_id"]] = float(r["distance_m"])
        missing = [pid for pid in input_photo_ids if pid not in by_id]
        if missing:
            raise RuntimeError(
                f"{len(missing)} input photo ids not found in poi_photos: {missing[:3]}"
            )
        # Owner 2026-08-17: tagger-unusable photos never enter the video pool.
        # Belt-and-braces: generated_videos.input_photo_ids was curated before
        # insert, but a stale job (enqueued pre-filter) must not render unusable
        # frames either.
        unusable = [
            pid
            for pid in input_photo_ids
            if (
                (by_id[pid].get("ai_tags") or {}).get("usable") is False
            )
        ]
        if unusable:
            raise RuntimeError(
                f"{len(unusable)} unusable photos in job: {unusable[:3]}"
            )

        # 2. Download in the exact order the server action selected them.
        photo_paths: list[Path] = []
        for i, pid in enumerate(input_photo_ids, start=1):
            # Same approved-enhanced rule as the listing path.
            path = approved_enhanced_path(by_id[pid]) or by_id[pid]["storage_path"]
            ext = Path(path).suffix or ".jpg"
            dest = workdir / f"{i:02d}-photo{ext}"
            storage_download(PHOTO_BUCKET, path, dest)
            photo_paths.append(dest)
            print(f"[bucket-job {video_id}] downloaded {dest.name}", flush=True)

        # 3. Bucket orientation — Phase 92 (2026-07-15) fix: previously
        # hard-coded portrait, which forced landscape POI photos (dining
        # storefronts, wide-angle shopping shots) into a 9:16 canvas via blur
        # letterbox. Users read this as "stretched / weird band". Now: if
        # photos are majority landscape, render 16:9 output natively — same
        # policy the listing worker uses (see LANDSCAPE_THRESHOLD, line 313).
        orientation = (
            "landscape" if photos_are_mostly_landscape(photo_paths) else "portrait"
        )
        print(
            f"[bucket-job {video_id}] orientation={orientation} "
            f"(landscape_count={sum(1 for p in photo_paths if probe_orientation(p) == 'landscape')}/{len(photo_paths)})",
            flush=True,
        )

        # 4. Overlay — reuse the listing overlay builder but override the
        # neighborhood line with the bucket label so the video reads e.g.
        # "Daily drive". Overlays are hidden anyway (71.5), but the JSON is
        # still logged for provenance. Phase 92: community-scoped jobs pull
        # from `communities` instead — no address/price, just the name.
        if is_community:
            comms = sb_get(
                "communities",
                {"select": "id,name,city,state", "id": f"eq.{community_id}"},
            )
            if not comms:
                raise RuntimeError(f"community {community_id} not found")
            community = comms[0]
            listing = {
                "address": community.get("name") or "",
                "city": community.get("city") or "",
                "state": community.get("state") or "",
                "neighborhood": community.get("name") or "",
                "price": None,
                "beds": None,
                "baths": None,
                "sqft": None,
            }
        else:
            listings = sb_get(
                "listings",
                {
                    "select": "id,address,city,state,neighborhood,price,beds,baths,sqft",
                    "id": f"eq.{listing_id}",
                },
            )
            if not listings:
                raise RuntimeError(f"listing {listing_id} not found")
            listing = listings[0]
        overlay = build_overlay(listing, len(photo_paths))
        overlay["neighborhood"] = BUCKET_LABELS.get(bucket, bucket)
        overlay["show_on_clips"] = []
        overlay_path = workdir / "overlay.json"
        overlay_path.write_text(json.dumps(overlay, indent=2))

        # 4b. Phase 85: per-clip captions from POI display names + distance.
        # One entry per input photo, in the same order the photos were downloaded.
        # Optional narrative "beat" from generated_videos.narrative overrides
        # the default name-only caption when present.
        vid_rows = sb_get(
            "generated_videos",
            {"select": "narrative", "id": f"eq.{video_id}"},
        )
        narrative_beats_by_poi: dict[str, str] = {}
        narrative_caption_fields_by_poi: dict[str, dict] = {}
        if vid_rows and vid_rows[0].get("narrative"):
            for scene in (vid_rows[0]["narrative"].get("scenes") or []):
                pid = scene.get("poi_id")
                beat = scene.get("beat")
                if pid and beat:
                    narrative_beats_by_poi[pid] = beat
                # Phase 89.2: per-scene caption_fields (why/quote/title/chapter)
                cf = scene.get("caption_fields")
                if pid and isinstance(cf, dict) and cf:
                    narrative_caption_fields_by_poi[pid] = cf

        def _fmt_distance_mi(m: float | None) -> float | None:
            if m is None:
                return None
            return round(m / 1609.34, 1)

        def _fmt_drive_min(m: float | None) -> str:
            if m is None:
                return ""
            mi = m / 1609.34
            # crude: assume 25 mph average = 2.4 min/mi in suburbs
            mins = max(1, int(round(mi * 2.4)))
            return f"{mins} min"

        archetype = CAPTION_ARCHETYPE_MAP.get(bucket, "TRUST")
        bucket_label = BUCKET_LABELS.get(bucket, bucket)

        # Phase 88: build per-clip caption metadata in the new schema
        # consumed by scripts/caption-render/overlay.html. Fields depend on
        # archetype; unfilled narrative fields (why/quote/title/etc.) fall
        # back to hardcoded placeholders until Phase 89 LLM populates them.
        captions = []
        for i, pid in enumerate(input_photo_ids, start=1):
            row = by_id[pid]
            poi = row.get("pois") or {}
            poi_id = row.get("poi_id")
            dist_m = distance_by_poi.get(poi_id) if poi_id else None
            dist_mi = _fmt_distance_mi(dist_m)
            drive = _fmt_drive_min(dist_m)
            beat = narrative_beats_by_poi.get(poi_id, "") if poi_id else ""
            # Phase 89.2: LLM-authored caption fields (why/quote/title/chapter)
            cf = narrative_caption_fields_by_poi.get(poi_id, {}) if poi_id else {}
            poi_name = (poi.get("display_name") or "").strip()
            # Phase 89.1: Map google_places.types → human label; fallback to bucket_label.
            type_label = poi_type_label(
                poi.get("primary_type"), poi.get("types"), bucket_label
            )

            entry: dict = {
                "clip": i,
                "poi": poi_name,
                "type": type_label,
                "dist": dist_mi,
                "drive": drive,
            }
            if archetype == "TRUST":
                # Placeholder badges — Phase 89.3 GreatSchools / GoodRx / etc.
                entry["badges"] = [{"t": bucket_label, "c": "gold"}]
            elif archetype == "LIFESTYLE":
                # Phase 89.2: LLM `why` overrides; fall back to POI name (never fabricate).
                entry["why"] = cf.get("why") or poi_name or bucket_label
                entry["chapter"] = f"{i:02d} / {len(input_photo_ids):02d}"
            elif archetype == "NARRATIVE":
                # Phase 89.2: LLM `quote` overrides; fall back to POI name.
                entry["quote"] = cf.get("quote") or poi_name
            elif archetype == "MAGAZINE":
                entry["section"] = "The Neighborhood"
                # Phase 89.2: LLM `chapter` overrides roman-numeral placeholder.
                entry["chapter"] = (
                    f"Chapter {cf['chapter']}"
                    if cf.get("chapter")
                    else f"Chapter {['I','II','III','IV','V','VI'][min(i-1,5)]}"
                )
                # Phase 89.2: LLM `title` overrides; fall back to POI name.
                entry["title"] = cf.get("title") or poi_name
                entry["credit"] = f"{type_label.upper()} · {dist_mi or '—'} MI · {(drive or '—').upper()}"
            elif archetype == "MAP":
                entry["mode"] = "Drive"
                entry["time"] = drive
            # UTILITY needs no extras — {poi, type, dist, drive} is enough
            captions.append(entry)

        captions_path = workdir / "captions.json"
        captions_path.write_text(json.dumps({
            "archetype": archetype,
            "bucket": bucket,
            "bucket_label": bucket_label,
            "clips": captions,
        }, indent=2))

        # 5. Render.
        bgm_choice = pick_bgm()
        out_path = workdir / f"bucket_{bucket}.mp4"
        cmd = [
            PYTHON_BIN, str(GENERATE_SCRIPT),
            "--photos", str(workdir),
            "--output", str(out_path),
            "--orientation", orientation,
            "--listing-overlay", str(overlay_path),
            "--captions", str(captions_path),
        ]
        if bgm_choice:
            cmd += ["--bgm", str(bgm_choice)]
        print(f"[bucket-job {video_id}] running: {' '.join(cmd)}", flush=True)
        subprocess.run(cmd, check=True, cwd=str(REPO_ROOT))
        if not out_path.exists():
            raise RuntimeError(f"generate.py did not produce {out_path.name}")

        # 6. Upload to CF Stream.
        cf_meta: dict[str, str] = {
            "name": (
                f"{community['name']} — {BUCKET_LABELS.get(bucket, bucket)}"
                if is_community
                else f"{listing.get('address', 'Listing')} — {BUCKET_LABELS.get(bucket, bucket)}"
            ),
            "scope": scope,
            "intent_bucket": bucket,
        }
        if is_community and community_id:
            cf_meta["community_id"] = community_id
        elif listing_id:
            cf_meta["listing_id"] = listing_id
        cf_uid = cf_upload(out_path, meta=cf_meta)
        print(f"[bucket-job {video_id}] uploaded to CF: {cf_uid}", flush=True)

        # 7. Duration via ffprobe.
        try:
            probe = subprocess.run(
                [
                    "ffprobe", "-v", "error", "-show_entries",
                    "format=duration", "-of", "csv=p=0", str(out_path),
                ],
                capture_output=True, text=True, check=True, timeout=15,
            )
            duration_s: float | None = round(float(probe.stdout.strip()), 2)
        except Exception:
            duration_s = None

        # 8. Ready.
        sb_patch(
            "generated_videos",
            {"id": f"eq.{video_id}"},
            {
                "status": "ready",
                "cf_stream_uid": cf_uid,
                "duration_s": duration_s,
                "error": None,
            },
        )

        # Phase 92 (2026-07-15): community-scoped jobs also publish into
        # `community_videos` so the neighborhood-shared reader path
        # (listing feed nearbyVideos, browse feed) can pick them up. Per
        # §Phase 91 owner rule, allow multiple history rows per (community,
        # bucket) — the newest ready one becomes primary, prior primaries
        # get demoted to is_primary=false (still queryable as history).
        if is_community and community_id:
            community_name = community["name"] if is_community else ""
            try:
                # Demote any prior primary for this (community, bucket).
                sb_patch(
                    "community_videos",
                    {
                        "community_id": f"eq.{community_id}",
                        "intent_bucket": f"eq.{bucket}",
                        "is_primary": "eq.true",
                    },
                    {"is_primary": False},
                )
                # Insert this render as the new primary. NOTE column names:
                # community_videos uses `cf_video_id` (not cf_stream_uid) and
                # `duration_sec` (not duration_s) — see supabase/migrations/
                # 0001_init.sql:174 and 20260715204205.
                sb_post(
                    "community_videos",
                    {
                        "community_id": community_id,
                        "intent_bucket": bucket,
                        "cf_video_id": cf_uid,
                        "duration_sec": int(duration_s) if duration_s else None,
                        "status": "ready",
                        "is_primary": True,
                        "kind": "poi",
                        "title": f"{community['name']} — {BUCKET_LABELS.get(bucket, bucket)}",
                    },
                )
            except Exception:
                # Never fail the whole job just because the sidecar publish
                # slipped — generated_videos.status='ready' already reflects
                # the successful render. Log so we notice.
                traceback.print_exc()

        print(f"[bucket-job {video_id}] done", flush=True)

    except Exception as e:
        err = f"{type(e).__name__}: {e}"
        print(f"[bucket-job {video_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch(
                "generated_videos",
                {"id": f"eq.{video_id}"},
                {"status": "failed", "error": err[:1000]},
            )
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── outpainting to 9:16 (2026-08-19) ────────────────────────────────────
#
# A community tour renders 1080x1920 and the centre crop was discarding a
# median 63% of every frame — on Aberdeen's clubhouse it removed the stone
# tower and left a tree as the subject. Resolution was never the problem
# (median source 4000x3024); the aspect ratio was.
#
# Two steps, because one does not work. Handing a 2.16:1 panorama straight to
# the model leaves it filling 74% of the output and it regenerates the whole
# scene. Cropping to 3:4 first, with real pixels, leaves ~25% to invent and
# measured drift against the source fell from 34/255 to 7.4.
#
# Same queue shape as enhance, and it runs BEFORE it: outpaint fixes framing
# and returns 768x1376, then Real-ESRGAN takes that to the canvas.

OUTPAINT_MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-3.1-flash-image")
OUTPAINT_TIMEOUT_SEC = 120
# Matches OUTPAINT_MIN_CROP_LOSS in apps/web/lib/poi/outpaint.ts. A 3:4
# portrait loses 0.25 and is left alone; a square (0.44) is worth fixing.
OUTPAINT_MIN_CROP_LOSS = 0.35

FILL_HINT = {
    "landscape": "more open sky above, more of the same ground cover below",
    "storefront": "more sky and roofline above, more of the pavement or forecourt below",
    "interior": "more ceiling and lighting above, more of the same floor below",
    "aerial": "more of the same terrain above and below",
    "food": "more of the table surface above and below",
}


def crop_loss(w: int, h: int) -> float:
    """Fraction of the frame a centre crop to the CANVAS throws away.

    Measured against the canvas, not against outpainting's own 9:16 target: this
    number decides whether to spend a generation, so it has to answer "how much
    does the film actually lose", and the 0.685 canvas discards far less than
    9:16 did. A 3:4 portrait now loses 9% (was 25%) and a square 31% (was 44%),
    so both fall under OUTPAINT_MIN_CROP_LOSS and are left alone.
    """
    if not (w > 0 and h > 0):
        return 0.0
    aspect, target = w / h, TOUR_CANVAS_W / TOUR_CANVAS_H
    return 1 - target / aspect if aspect > target else 1 - aspect / target


def claim_outpaint_job() -> dict[str, Any] | None:
    rows = sb_get(
        "poi_photos",
        {
            "select": "id,storage_path,width_px,height_px,ai_tags",
            "outpaint_status": "eq.queued",
            "order": "id.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    row = rows[0]
    # No `updated_at` here: poi_photos has no such column, unlike the tables
    # the other claim helpers touch. Including it 400s the whole PATCH
    # ("Could not find the 'updated_at' column"), which looks like the queue
    # never being claimed rather than like an error.
    updated = sb_patch(
        "poi_photos",
        {"id": f"eq.{row['id']}", "outpaint_status": "eq.queued"},
        {"outpaint_status": "processing"},
    )
    return row if updated else None


def process_outpaint(row: dict[str, Any]) -> None:
    photo_id = row["id"]
    workdir = Path(tempfile.mkdtemp(prefix=f"outpaint-{photo_id[:8]}-"))
    try:
        from PIL import Image

        w, h = row.get("width_px") or 0, row.get("height_px") or 0
        loss = crop_loss(w, h)
        if loss <= OUTPAINT_MIN_CROP_LOSS:
            # Already close enough to 9:16 — nothing to gain, and every call
            # costs money (owner 2026-08-19: skip photos already in good shape).
            sb_patch("poi_photos", {"id": f"eq.{photo_id}"}, {
                "outpaint_status": "skipped",
                "outpaint_meta": {"crop_loss": round(loss, 3), "reason": "already well framed"},
                "outpainted_at": _now_iso(),
            })
            print(f"[outpaint {photo_id}] skipped — {loss:.0%} loss", flush=True)
            return

        src = workdir / "src.jpg"
        storage_download(PHOTO_BUCKET, row["storage_path"], src)

        # Step 1: real pixels only — crop to 3:4 about the centre.
        im = Image.open(src).convert("RGB")
        target_w = min(im.width, round(im.height * 3 / 4))
        left = max(0, (im.width - target_w) // 2)
        crop = im.crop((left, 0, left + target_w, im.height))
        crop_path = workdir / "crop.jpg"
        crop.save(crop_path, quality=95)

        category = (row.get("ai_tags") or {}).get("primary_category")
        hint = FILL_HINT.get(category, "whatever plausibly continues the scene above and below")
        prompt = (
            "Outpaint this photograph to a 9:16 vertical frame. The supplied image must "
            "remain the centre of the result, unchanged and uncropped. Generate ONLY the "
            f"strips above and below it: {hint}. Match the existing grain, focus, light "
            "and colour exactly. Do not alter, move, restyle or re-render anything already "
            "in the photograph — in particular, reproduce any sign, lettering or logo "
            "exactly as it appears or leave it out of the new areas entirely. "
            "Add no text, no people, no vehicles."
        )
        b64 = base64.b64encode(crop_path.read_bytes()).decode()
        resp = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{OUTPAINT_MODEL}:generateContent",
            json={
                "contents": [{"role": "user", "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                ]}],
                "generationConfig": {"imageConfig": {"aspectRatio": "9:16"}},
            },
            headers={
                "x-goog-api-key": os.environ["GEMINI_API_KEY"],
                "content-type": "application/json",
            },
            timeout=OUTPAINT_TIMEOUT_SEC,
        )
        if not resp.ok:
            raise RuntimeError(f"outpaint HTTP {resp.status_code}: {resp.text[:200]}")
        payload = resp.json()

        parts = (payload.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        inline = next((p.get("inlineData") or p.get("inline_data") for p in parts
                       if p.get("inlineData") or p.get("inline_data")), None)
        if not inline:
            raise RuntimeError("model returned no image")

        out_path = workdir / "out.png"
        out_path.write_bytes(base64.b64decode(inline["data"]))
        out_im = Image.open(out_path)

        dest = f"outpainted/{Path(row['storage_path']).with_suffix('.png')}"
        storage_upload(PHOTO_BUCKET, dest, out_path)

        usage = payload.get("usageMetadata", {})
        sb_patch("poi_photos", {"id": f"eq.{photo_id}"}, {
            "outpainted_path": dest,
            "outpaint_status": "ready",
            "outpaint_meta": {
                "model": OUTPAINT_MODEL,
                "width": out_im.width,
                "height": out_im.height,
                "crop_loss_before": round(loss, 3),
                "output_tokens": usage.get("candidatesTokenCount"),
            },
            "outpaint_error": None,
            "outpainted_at": _now_iso(),
        })
        print(f"[outpaint {photo_id}] ready {out_im.width}x{out_im.height} "
              f"(was {w}x{h}, {loss:.0%} would have been cropped)", flush=True)
    except Exception as exc:  # noqa: BLE001
        traceback.print_exc()
        sb_patch("poi_photos", {"id": f"eq.{photo_id}"}, {
            "outpaint_status": "failed",
            "outpaint_error": f"{type(exc).__name__}: {exc}"[:500],
            "outpainted_at": _now_iso(),
        })
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── photo enhancement (2026-08-03) ──────────────────────────────────────
#
# No new queue table: `{listing,poi}_photos.enhanced_status` IS the queue
# ('queued' → 'processing' → 'ready'), claimed with the same optimistic-lock
# PATCH the render queues use. A separate enhance_jobs table would duplicate the
# state that has to live on the photo row anyway (the admin UI reads it there).
#
# Enhanced files land next to the original in the same bucket under
# `enhanced/<original path>`, so bucket policy and cleanup are unchanged.

ENHANCE_SCRIPT = Path(__file__).resolve().parent / "enhance.py"
ENHANCE_TABLES = ("listing_photos", "poi_photos")
# Cap on one claimed group. Exposure matching wants the whole listing, but a
# 60-photo listing at ~90 s/photo on CPU would hold the queue for 90 minutes and
# starve any render job queued behind it.
# ponytail: fixed cap. Make it adaptive only if a real listing exceeds it often.
ENHANCE_GROUP_MAX = 24
ENHANCE_TIMEOUT_SEC = 300     # per photo in the group

# Map pins painted out of the enhanced file (phase963.2, owner: 「以后检测到针
# 就用同样的方法修复」). LaMa needs torch, which `.venv-render` does not have, so
# `unpin.py` runs in its own venv; see its docstring for the setup.
UNPIN_SCRIPT = Path(__file__).resolve().parent / "unpin.py"
LAMA_PYTHON = os.environ.get("PERCHO_LAMA_PYTHON") or str(REPO_ROOT / ".venv-lama/bin/python3")
UNPIN_TIMEOUT_SEC = 120       # per photo with pins

# Words laid over a photo — a news graphic's headline, a web address, a corner
# logo — cut off or painted out after the pins (phase971, owner: 「发现有文字主动
# 去除文字」). Same venv; see `untext.py`.
UNTEXT_SCRIPT = Path(__file__).resolve().parent / "untext.py"


def _enhance_select(table: str) -> str:
    """Columns to claim with, per table.

    The reframe columns exist ONLY on `poi_photos` — outpainting is a
    community-tour feature and `20260819100000_poi_photos_outpaint.sql` altered
    that table alone. Asking `listing_photos` for them is a PostgREST 400, and
    because `listing_photos` is first in `ENHANCE_TABLES` that 400 raised before
    `poi_photos` was ever polled: it killed the enhance loop for BOTH tables
    from phase71 until this fix, with photos sitting in `queued` and no error
    recorded against any of them.
    """
    cols = ["id", "storage_path", "enhanced_preset"]
    if table == "poi_photos":
        cols += ["outpainted_path", "outpaint_status", "ai_tags", "subject_box", "enhanced_meta"]
    if table == "listing_photos":
        cols += ["listing_id"]
    return ",".join(cols)


def pins_to_remove(row: dict[str, Any], source: str) -> list[list[float]]:
    """The tagger's map pins on this photo, when they can be painted out of
    the file being enhanced. PURE.

    The boxes are on the ORIGINAL photo (the tagger reads `storage_path`), and
    the enhancer only scales it, so they hold on its output. A reframed source
    is a different picture: its pins are left alone.
    """
    if source != row.get("storage_path"):
        return []
    tags = row.get("ai_tags")
    pins = tags.get("pins") if isinstance(tags, dict) else None
    if not isinstance(pins, list):
        return []
    return [b for b in pins if isinstance(b, list) and len(b) == 4]


def unpin_files(pairs: list[tuple[Path, list[list[float]]]]) -> tuple[list[int], str | None]:
    """Paint the pins out of each enhanced file, in place. Returns pins removed
    per file and, when it could not run, why: the photo is still enhanced, with
    its pins, and the reason goes in its meta."""
    if not pairs:
        return [], None
    if not Path(LAMA_PYTHON).exists():
        return [0] * len(pairs), f"no LaMa python at {LAMA_PYTHON}"
    proc = subprocess.run(
        [LAMA_PYTHON, "-W", "ignore", str(UNPIN_SCRIPT), "--json",
         json.dumps({"pairs": [[str(p), boxes] for p, boxes in pairs]})],
        capture_output=True, text=True, timeout=UNPIN_TIMEOUT_SEC * len(pairs),
    )
    if proc.returncode != 0:
        return [0] * len(pairs), f"unpin.py failed: {(proc.stderr or proc.stdout)[-300:]}"
    return json.loads(proc.stdout.strip().splitlines()[-1]), None


def text_to_remove(row: dict[str, Any], source: str) -> list[list[float]]:
    """The tagger's boxes of words laid over this photo, when they can be taken
    out of the file being enhanced — as `pins_to_remove`. PURE."""
    if source != row.get("storage_path"):
        return []
    tags = row.get("ai_tags")
    text = tags.get("text") if isinstance(tags, dict) else None
    if not isinstance(text, list):
        return []
    return [b for b in text if isinstance(b, list) and len(b) == 4]


def box_after_crop(box: Any, crop: list[float]) -> list[float] | None:
    """A subject box [x, y, w, h] (0-1) on the full photo, on the band of rows
    `crop` = [top, bottom] (0-1) that `untext.py` kept; None when the box is
    not a box or falls outside the band. PURE."""
    if not (isinstance(box, list) and len(box) == 4 and all(isinstance(v, (int, float)) for v in box)):
        return None
    x, y, w, h = (float(v) for v in box)
    top, bottom = crop
    span = bottom - top
    if span <= 0:
        return None
    y0 = max(0.0, (y - top) / span)
    y1 = min(1.0, (y + h - top) / span)
    if y1 <= y0:
        return None
    return [round(x, 4), round(y0, 4), round(w, 4), round(y1 - y0, 4)]


def box_before_crop(row: dict[str, Any]) -> Any:
    """The subject box on the full photo. A photo enhanced again was cropped
    before, and its `subject_box` is on that crop: the box kept from the first
    time is the one to start from. PURE."""
    meta = row.get("enhanced_meta")
    kept = meta.get("text_removed") if isinstance(meta, dict) else None
    if isinstance(kept, dict) and "subject_box_before" in kept:
        return kept["subject_box_before"]
    return row.get("subject_box")


def untext_files(pairs: list[tuple[Path, list[list[float]]]]) -> tuple[list[dict[str, Any]], str | None]:
    """Take the words out of each enhanced file, in place — as `unpin_files`.
    Per file what `untext.py` did; when it could not run, why."""
    if not pairs:
        return [], None
    if not Path(LAMA_PYTHON).exists():
        return [{}] * len(pairs), f"no LaMa python at {LAMA_PYTHON}"
    proc = subprocess.run(
        [LAMA_PYTHON, "-W", "ignore", str(UNTEXT_SCRIPT), "--json",
         json.dumps({"pairs": [[str(p), boxes] for p, boxes in pairs]})],
        capture_output=True, text=True, timeout=UNPIN_TIMEOUT_SEC * len(pairs),
        cwd=str(UNTEXT_SCRIPT.parent),
    )
    if proc.returncode != 0:
        return [{}] * len(pairs), f"untext.py failed: {(proc.stderr or proc.stdout)[-300:]}"
    return json.loads(proc.stdout.strip().splitlines()[-1]), None


def claim_enhance_job() -> tuple[str, list[dict[str, Any]]] | None:
    """Claim a GROUP of queued photos. Returns (table, rows).

    A group is one listing's queued photos (poi_photos have no listing, so they
    come one at a time). Grouping is not an optimisation — exposure matching
    targets the MEDIAN brightness of the listing, which is unknowable one photo at
    a time. It also amortises the 66 MB Real-ESRGAN model load across the group.
    """
    for table in ENHANCE_TABLES:
        select = _enhance_select(table)
        rows = sb_get(
            table,
            {
                "select": select,
                "enhanced_status": "eq.queued",
                "order": "id.asc",
                "limit": "1",
            },
        )
        if not rows:
            continue
        first = rows[0]
        group = [first]
        if table == "listing_photos" and first.get("listing_id"):
            group = sb_get(table, {
                "select": select,
                "enhanced_status": "eq.queued",
                "listing_id": f"eq.{first['listing_id']}",
                "order": "id.asc",
                "limit": str(ENHANCE_GROUP_MAX),
            }) or group
        claimed = []
        for row in group:
            if sb_patch(
                table,
                {"id": f"eq.{row['id']}", "enhanced_status": "eq.queued"},
                {"enhanced_status": "processing"},
            ):
                claimed.append(row)
        if claimed:
            return table, claimed
    return None


def process_enhance_job(table: str, rows: list[dict[str, Any]]) -> None:
    """Enhance one claimed group. Each row's DB state is updated independently so
    one bad photo fails alone instead of failing its listing-mates."""
    if isinstance(rows, dict):          # tolerate the old single-row call shape
        rows = [rows]
    preset = rows[0].get("enhanced_preset") or "default"
    workdir = Path(tempfile.mkdtemp(prefix=f"enhance-{rows[0]['id'][:8]}-"))
    print(f"[enhance {table}] group of {len(rows)} preset={preset}", flush=True)

    try:
        srcs, dests, ok_rows, sources = [], [], [], []
        for row in rows:
            try:
                # Upscale the REFRAMED file when outpainting produced one:
                # the model returns 768x1376 and the canvas is 1080x1920, so
                # this pass is what closes the gap. Enhancing the original
                # instead would upscale a frame the render is not going to use.
                source = (
                    row["outpainted_path"]
                    if row.get("outpaint_status") == "ready" and row.get("outpainted_path")
                    else row["storage_path"]
                )
                ext = Path(source).suffix or ".jpg"
                src = workdir / f"{row['id']}{ext}"
                storage_download(PHOTO_BUCKET, source, src)
                srcs.append(src)
                dests.append(workdir / f"{row['id']}-out.jpg")
                ok_rows.append(row)
                sources.append(source)
            except Exception as exc:  # noqa: BLE001
                _fail_enhance(table, row["id"], exc)

        if not ok_rows:
            return

        proc = subprocess.run(
            [PYTHON_BIN, str(ENHANCE_SCRIPT), "--group-json",
             json.dumps({"preset": preset,
                         "pairs": [[str(s), str(d)] for s, d in zip(srcs, dests)]})],
            capture_output=True, text=True, timeout=ENHANCE_TIMEOUT_SEC * len(ok_rows),
        )
        if proc.returncode != 0:
            raise RuntimeError(f"enhance.py failed: {proc.stderr[-500:] or proc.stdout[-500:]}")
        metas = json.loads(proc.stdout.strip().splitlines()[-1])

        pinned = [
            (i, pins_to_remove(row, source))
            for i, (row, source) in enumerate(zip(ok_rows, sources))
        ]
        pinned = [(i, pins) for i, pins in pinned if pins and dests[i].exists()]
        removed, unpin_error = unpin_files([(dests[i], pins) for i, pins in pinned])
        for (i, _), n in zip(pinned, removed):
            metas[i] = {**metas[i], "pins_removed": n,
                        **({"pins_error": unpin_error} if unpin_error else {})}
            print(f"[enhance {table}/{ok_rows[i]['id']}] pins removed: {n}"
                  f"{' — ' + unpin_error if unpin_error else ''}", flush=True)

        worded = [
            (i, text_to_remove(row, source))
            for i, (row, source) in enumerate(zip(ok_rows, sources))
        ]
        worded = [(i, boxes) for i, boxes in worded if boxes and dests[i].exists()]
        done, untext_error = untext_files([(dests[i], boxes) for i, boxes in worded])
        # A crop moves the subject: its box is put on the rows kept.
        boxes_after: dict[int, list[float] | None] = {}
        for (i, _), r in zip(worded, done):
            crop = r.get("crop") if isinstance(r, dict) else None
            note = {**(r if isinstance(r, dict) else {}),
                    **({"error": untext_error} if untext_error else {})}
            if crop:
                before = box_before_crop(ok_rows[i])
                boxes_after[i] = box_after_crop(before, crop)
                note["subject_box_before"] = before
                metas[i] = {**metas[i], "height": round(metas[i].get("height", 0) * (crop[1] - crop[0]))}
            metas[i] = {**metas[i], "text_removed": note}
            print(f"[enhance {table}/{ok_rows[i]['id']}] text: {json.dumps(note)}", flush=True)

        for k, (row, dest, meta) in enumerate(zip(ok_rows, dests, metas)):
            try:
                if not dest.exists():
                    raise RuntimeError("enhance.py produced no output")
                dest_path = f"enhanced/{Path(row['storage_path']).with_suffix('.jpg')}"
                storage_upload(PHOTO_BUCKET, dest_path, dest)
                sb_patch(table, {"id": f"eq.{row['id']}"}, {
                    "enhanced_path": dest_path,
                    # 'approved', not 'ready'.
                    #
                    # The 2026-08-03 migration made approval a manual gate and
                    # this wrote 'ready' to respect it. The owner removed the
                    # manual step on 2026-08-17 ("no per-photo manual action")
                    # and the auto-approve went into a React effect in
                    # PhotoTable — which only runs while that page is OPEN.
                    #
                    # So a photo enhanced by the pipeline stayed at 'ready'
                    # forever unless someone happened to be looking at it, and
                    # `approved_enhanced_path` only reads approved files. 866 of
                    # 1,000 listing photos had never been enhanced at all, and
                    # of the 75 on 5122 Lower Creek Street only 2 were approved
                    # when its clips were rendered (owner 2026-08-21).
                    #
                    # Approving here is the same decision the UI already makes;
                    # it just no longer depends on a browser tab.
                    "enhanced_status": "approved",
                    "enhanced_preset": preset,
                    "enhanced_meta": {**meta, "bytes": dest.stat().st_size},
                    "enhanced_at": _now_iso(),
                    "enhanced_error": None,
                    **({"subject_box": boxes_after[k]} if k in boxes_after else {}),
                })
                # Says what was written. The row goes to 'approved' now, and a
                # log line still claiming 'ready' sends the next person looking
                # for a promotion step that no longer exists.
                print(f"[enhance {table}/{row['id']}] approved "
                      f"{meta.get('width')}x{meta.get('height')} {meta.get('chain')}", flush=True)
            except Exception as exc:  # noqa: BLE001
                traceback.print_exc()
                _fail_enhance(table, row["id"], exc)
    except Exception as exc:  # noqa: BLE001
        traceback.print_exc()
        for row in rows:
            _fail_enhance(table, row["id"], exc)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def _fail_enhance(table: str, photo_id: str, exc: Exception) -> None:
    try:
        sb_patch(table, {"id": f"eq.{photo_id}"}, {
            "enhanced_status": "failed",
            "enhanced_error": str(exc)[:500],
            "enhanced_at": _now_iso(),
        })
    except Exception:
        traceback.print_exc()


def wide_enough_to_travel(row: dict[str, Any]) -> bool:
    """Does the un-reframed photo already fill the canvas, with room to move?

    Two conditions, and both are about the CANVAS being 0.685 rather than 9:16:

      - it clears MAX_UPSCALE, so it is sharp enough without help, and
      - it is WIDER than the canvas, so a cover crop overflows horizontally and
        `cover_travel` has somewhere to sweep.

    Reframing to 9:16 (0.558) satisfies neither on this canvas. It is NARROWER
    than the frame, so the cover crop overflows vertically instead and the
    travel axis flips to 'y' — measured on Aberdeen, 8 of 27 clips were planned
    as horizontal pans with literally zero horizontal room, every one of them a
    reframed photo. Their originals are 1.33-2.16 wide and need at most 1.35x
    upscale; several downscale. Owner 2026-08-19 saw it coming from the spec
    alone: "if we cut the original pic to 2:3 to fit into the ios card, then how
    do we do the effect such as pan, there is no more room right?"
    """
    w, h = row.get("width_px") or 0, row.get("height_px") or 0
    meta = row.get("enhanced_meta") or {}
    if row.get("enhanced_status") == "approved" and meta.get("width"):
        w, h = meta["width"], meta["height"]
    if not (w > 0 and h > 0):
        return False
    upscale = max(TOUR_CANVAS_W / w, TOUR_CANVAS_H / h) * 1.1  # ZOOM_HEADROOM
    return upscale <= 2.0 and (w / h) > (TOUR_CANVAS_W / TOUR_CANVAS_H)


def approved_enhanced_path(row: dict[str, Any]) -> str | None:
    """The path a render should actually read for this photo row.

    Preference order is enhanced → outpainted → original, EXCEPT that the
    reframe is skipped entirely when the original is already wide enough to
    fill the canvas and pan across it (`wide_enough_to_travel`). Reframing is
    the fallback for a photo that cannot fill the frame — Lambert High's 512px
    facade — not the default it was while the canvas was 9:16.

    Enhanced still requires approval — that gate is unchanged. Outpainted does
    not: where it IS used, it is the only thing standing between a 512px source
    and no clip at all, and the photo table can still reject the photo outright.

    Callers fall back to `storage_path`.
    """
    enhanced = row.get("enhanced_status") == "approved" and row.get("enhanced_path")
    reframed = (
        row.get("outpaint_status") == "ready"
        and row.get("outpainted_path")
        and not wide_enough_to_travel(row)
    )

    # An enhanced file only wins if it was made FROM the reframed one. Both
    # derived files can exist and the order they were produced in decides:
    # enhancement ran on Aberdeen's photos before outpainting existed, so a
    # naive "enhanced first" rule handed the render an upscaled CROP and the
    # reframe was never read — 15 reframed photos, zero of them on screen.
    if enhanced and reframed:
        enhanced_at = row.get("enhanced_at") or ""
        outpainted_at = row.get("outpainted_at") or ""
        return str(row["enhanced_path"] if enhanced_at > outpainted_at else row["outpainted_path"])
    if enhanced:
        return str(row["enhanced_path"])
    if reframed:
        return str(row["outpainted_path"])
    return None


# ── photo clip (photo_clips depthflow/kenburns, 2026-08-17) ─────────────
#
# The community-tour pipeline enqueues per-photo clips in `photo_clips`
# with engine seedance|depthflow|kenburns. seedance rows are consumed by
# scripts/seedance-worker (OpenRouter, paid). depthflow/kenburns rows are
# consumed HERE — a single photo rendered locally by generate.py, uploaded
# to the ai-videos bucket as clips/<photo_id>.mp4 (same path shape the
# seedance worker uses), then the row flips to ready.
#
# Priority: above photo enhancement (owner clicked Generate and is
# watching), below the bigger interactive render jobs.

def claim_photo_clip(
    engines: tuple[str, ...] = ("depthflow", "kenburns", "footage"),
) -> dict[str, Any] | None:
    """Claim the oldest pending photo_clips row of one of `engines`."""
    rows = sb_get(
        "photo_clips",
        {
            "select": "id,photo_id,engine,duration_s,status,move",
            "status": "eq.pending",
            "or": "(" + ",".join(f"engine.eq.{e}" for e in engines) + ")",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    row = rows[0]
    updated = sb_patch(
        "photo_clips",
        {"id": f"eq.{row['id']}", "status": "eq.pending"},
        {"status": "processing", "updated_at": _now_iso()},
    )
    if not updated:
        return None
    return row


def process_photo_clip(row: dict[str, Any]) -> None:
    clip_id = row["id"]
    photo_id = row["photo_id"]
    engine = row.get("engine") or "kenburns"
    workdir = Path(tempfile.mkdtemp(prefix=f"clip-{clip_id[:8]}-"))
    print(f"[clip {clip_id}] photo={photo_id} engine={engine}", flush=True)

    try:
        if engine == "footage":
            # An agent's video (phase457): the shot is cut from the video the
            # row's photo stands for, not drawn from the photo.
            rows = sb_get("poi_photos", {"select": "footage", "id": f"eq.{photo_id}", "limit": "1"})
            uid = ((rows[0] if rows else {}).get("footage") or {}).get("cf_video_id")
            if not uid:
                raise RuntimeError(f"poi_photo {photo_id} names no video")
            out_path, start = footage.render_footage_clip(
                uid,
                float(row.get("duration_s") or 4.0),
                TOUR_CANVAS_W,
                TOUR_CANVAS_H,
                workdir,
                lambda u, dest: footage.download_stream_mp4(CF_ACCOUNT, CF_TOKEN, u, dest),
            )
            storage_path = f"clips/{photo_id}-footage.mp4"
            storage_upload("clip-renders", storage_path, out_path, content_type="video/mp4")
            sb_patch(
                "photo_clips",
                {"id": f"eq.{clip_id}"},
                {"status": "ready", "storage_path": storage_path, "error": None, "updated_at": _now_iso()},
            )
            print(f"[clip {clip_id}] footage ready — {uid} from {start:.1f}s", flush=True)
            return

        # 1. Fetch the photo (respect approved enhancement like other renders).
        photos = sb_get(
            "poi_photos",
            {
                "select": "id,storage_path,enhanced_path,enhanced_status,enhanced_at,enhanced_meta,width_px,height_px,outpainted_path,outpaint_status,outpainted_at,subject_box,subject_box_by,subject_box_source,subject_box_kind",
                "id": f"eq.{photo_id}",
                "limit": "1",
            },
        )
        if not photos:
            raise RuntimeError(f"poi_photo {photo_id} not found")
        p = photos[0]
        read_path = approved_enhanced_path(p) or p["storage_path"]
        # The box is drawn on the original (phase600). An enhanced copy has the
        # same framing; a reframed one has been cropped and extended, and the
        # box no longer says where anything is.
        # The model's box is applied too, not only one a person has ruled on
        # (phase644, owner: 「绿线应该是默认的」 — every film); a hand-drawn or
        # approved box replaces the model's in `subject_box`.
        subject_box = (
            p.get("subject_box")
            if read_path != p.get("outpainted_path")
            else None
        )
        # How hard it is kept (phase602, generate.py `sweeps`): a person's box
        # is shown whole; a sign's lettering is panned across when it is too
        # wide; a building or a playground is aimed at and never panned.
        subject_keep = (
            "always" if p.get("subject_box_source") == "manual"
            else "text" if p.get("subject_box_kind") == "text"
            else "place"
        )
        ext = Path(read_path).suffix or ".jpg"
        # Filename MUST be the photo UUID: generate.py --shot-plan matches
        # plan entries by sort_order prefix OR filename stem against the
        # plan's `id` field. A plain `photo.jpg` matches neither, so the
        # plan "matched zero photos" and every DA+KB clip failed with
        # CalledProcessError (owner 2026-08-17, failed from Re-render all).
        src = workdir / f"{photo_id}{ext}"
        storage_download(PHOTO_BUCKET, read_path, src)
        print(f"[clip {clip_id}] downloaded {read_path}", flush=True)

        # 2. Render one clip with generate.py.
        duration = float(row.get("duration_s") or 3.0)
        out_path = workdir / "clip.mp4"
        cmd = [
            PYTHON_BIN,
            str(GENERATE_SCRIPT),
            "--photos", str(workdir),
            "--output", str(out_path),
            "--duration-per-photo", str(duration),
            "--engine", engine,
            # Owner 2026-08-17: every clip must fill the frame, no black bars.
            # The explicit canvas + --cover-crop below is what makes a photo of
            # any shape fill it edge-to-edge (the fit-inside blur-letterbox path
            # would pad with black bands). DepthFlow gets the same aspect up
            # front in render_parallax so its parallax travel isn't cropped away
            # by the cover crop.
            "--resolution", f"{TOUR_CANVAS_W}x{TOUR_CANVAS_H}",
            "--cover-crop",
        ]
        # Owner 2026-08-17: "DA+KB 每张图片的效果都是zoom in - fix it 应该有很多种效果".
        # Without a shot plan, generate.py falls back to pick_mode(i, 'auto') =
        # [zoom-in, zoom-out] for every clip. The move now comes from the tour
        # Scheduler, which picks it from the photo's subject AND the neighbouring
        # clip — something a single-clip render cannot see. Rows planned before
        # the orchestrator (2026-08-17) have no move and keep the old per-photo
        # rotation: deterministic, varied, but blind to its neighbours.
        # Every name here must be one kenburns_filter_v2 actually implements.
        # This list used to end "zoom-in", "zoom-out" — v1 names with no branch
        # in the v2 filter, so 2 of these 9 rendered as a slow push-in whatever
        # they claimed (owner 2026-08-17: a planned zoom-out came out pushing
        # in). Keep it in sync with KEN_BURNS_MOVES in
        # apps/web/lib/poi/tour-orchestrator/scheduler.ts.
        POI_CLIP_MODES = [
            "push_in", "push_in_slow", "pull_back", "pan_lr", "pan_rl",
            "push_pan_lr", "push_pan_rl", "tilt_td",
        ]
        mode = (row.get("move") or "").strip() or \
            POI_CLIP_MODES[int(photo_id[:8], 16) % len(POI_CLIP_MODES)]
        shot_plan_path = workdir / "clip_shot_plan.json"
        shot_plan_path.write_text(json.dumps({"plan": [{
            "id": photo_id,
            "sort_order": 0,
            "room_type": None,
            "is_master": False,
            "subject_label": None,
            "subject_bbox": subject_box,
            "subject_keep": subject_keep if subject_box else False,
            "ai_caption": "",
            "hero_score": 0.5,
            "quality": 0.5,
            "duration_s": duration,
            "mode": mode,
            "is_hero": True,
        }]}))
        cmd += ["--shot-plan", str(shot_plan_path)]
        if engine == "depthflow":
            cmd += ["--depthflow-python", DEPTHFLOW_PYTHON]
        print(f"[clip {clip_id}] running: {' '.join(cmd)}", flush=True)
        subprocess.run(cmd, check=True, cwd=str(REPO_ROOT), timeout=600)
        if not out_path.exists():
            raise RuntimeError("generate.py produced no output")

        # 3. Upload to the clip-renders bucket (LOCAL render output, NOT the
        #    paid ai-videos bucket). Path includes the engine so a seedance
        #    and a depthflow/kenburns clip of the same photo never collide.
        storage_path = f"clips/{photo_id}-{engine}.mp4"
        storage_upload("clip-renders", storage_path, out_path, content_type="video/mp4")
        print(f"[clip {clip_id}] uploaded {storage_path}", flush=True)

        sb_patch(
            "photo_clips",
            {"id": f"eq.{clip_id}"},
            {
                "status": "ready",
                "storage_path": storage_path,
                "error": None,
                "updated_at": _now_iso(),
            },
        )
        print(f"[clip {clip_id}] ready", flush=True)
        try:
            recut_films_after(clip_id, photo_id)
        except Exception:  # noqa: BLE001 — the clip is ready either way
            traceback.print_exc()
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: {e}"
        print(f"[clip {clip_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch(
                "photo_clips",
                {"id": f"eq.{clip_id}"},
                {"status": "failed", "error": err[:500], "updated_at": _now_iso()},
            )
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── a re-drawn subject box re-cuts the films that show the photo (phase600) ──
#
# Someone marks the subject on a photo (`poi_photos.subject_box`); the box
# route sets the photo's local clips back to pending with `recut_on_ready`.
# A clip takes a minute to render and the route cannot wait for it, so the
# re-assembly is queued here, by the one process that knows the clip is done.
#
# The re-assembly is the narrow one `reassemble-community-tours.ts` makes: the
# shipped cut copied verbatim — same shots, same order, same narration and
# music — so nothing is re-planned and no paid engine is called. Narration
# lines are read back from the store (phase594).


def newest_per_film(rows: list[dict[str, Any]], fk: str) -> list[dict[str, Any]]:
    """The newest of `rows` for each film. PURE.

    A film is a place's own (`agent_film_id` null) or one agent's Spotlight of
    it; city assemblies have no such column and are one film per city.
    """
    newest: dict[tuple[Any, Any], dict[str, Any]] = {}
    for r in sorted(rows, key=lambda r: r.get("created_at") or "", reverse=True):
        newest.setdefault((r.get(fk), r.get("agent_film_id")), r)
    return list(newest.values())


def _busy_clips(photo_ids: list[str]) -> list[dict[str, Any]]:
    """The local clips of these photos that are still on their way."""
    busy: list[dict[str, Any]] = []
    for at in range(0, len(photo_ids), 50):
        busy += sb_get(
            "photo_clips",
            {
                "select": "id",
                "photo_id": f"in.({','.join(photo_ids[at : at + 50])})",
                "status": "in.(pending,processing)",
                "engine": "in.(kenburns,depthflow,footage)",
            },
        )
    return busy


def release_held_recuts(clip_id: str, photo_id: str) -> None:
    """A film's re-cut that was written and is waiting for its clips (phase611).

    The owner's Re-cut on the Explore page writes the new cut straight away —
    shots removed, narration mended — as a `held` assembly, and sends the
    re-framed photos' clips here. When the last of them is ready the row turns
    `pending` and is assembled like any other; while others are still
    rendering they are handed the flag, as below.
    """
    held: list[tuple[str, dict[str, Any]]] = []
    for table, _fk, _owner in ASSEMBLY_TABLES:  # community films and city films
        held += [
            (table, r)
            for r in sb_get(
                table,
                {
                    "select": "id,ordered_clips",
                    "status": "eq.held",
                    "ordered_clips": "cs." + json.dumps([{"photo_id": photo_id}]),
                    "limit": "20",
                },
            )
        ]
    for table, row in held:
        wanted = [c.get("photo_id") for c in row.get("ordered_clips") or [] if c.get("photo_id")]
        busy = _busy_clips(wanted)
        if busy:
            for at in range(0, len(busy), 50):
                ids = ",".join(b["id"] for b in busy[at : at + 50])
                sb_patch("photo_clips", {"id": f"in.({ids})"}, {"recut_on_ready": True})
            print(f"[clip {clip_id}] held re-cut {row['id']}: {len(busy)} clip(s) still rendering", flush=True)
            continue
        sb_patch(
            table,
            {"id": f"eq.{row['id']}", "status": "eq.held"},
            {"status": "pending", "updated_at": _now_iso()},
        )
        print(f"[clip {clip_id}] held re-cut {row['id']} released", flush=True)


def recut_films_after(clip_id: str, photo_id: str) -> None:
    flagged = sb_patch(
        "photo_clips",
        {"id": f"eq.{clip_id}", "recut_on_ready": "eq.true"},
        {"recut_on_ready": False},
    )
    if not flagged:
        return
    release_held_recuts(clip_id, photo_id)
    for table, fk, _owner in ASSEMBLY_TABLES:
        spotlight_cols = ",agent_film_id,narration_voice,portrait" if table == "tour_assemblies" else ""
        holding = sb_get(
            table,
            {
                "select": f"id,{fk},run_id,created_at,cf_stream_uid,ordered_clips,photos_dropped,narration,bgm{spotlight_cols}",
                "status": "eq.ready",
                "ordered_clips": "cs." + json.dumps([{"photo_id": photo_id}]),
                "order": "created_at.desc",
                "limit": "200",
            },
        )
        for row in newest_per_film(holding, fk):
            film = {fk: f"eq.{row[fk]}"}
            if table == "tour_assemblies":
                film["agent_film_id"] = (
                    f"eq.{row['agent_film_id']}" if row.get("agent_film_id") else "is.null"
                )
            # Only the film on show. A later cut that dropped the photo has
            # nothing to gain from this clip.
            latest = sb_get(table, {"select": "id", "status": "eq.ready", **film,
                                    "order": "created_at.desc", "limit": "1"})
            if not latest or latest[0]["id"] != row["id"]:
                continue
            # A talking portrait is bought again by every assembly (HeyGen,
            # $0.05 a second). That is the agent's to ask for, not a box's.
            if row.get("portrait"):
                print(f"[clip {clip_id}] {table} {row['id']} not re-cut: it carries a paid portrait", flush=True)
                continue
            if sb_get(table, {"select": "id", "status": "in.(pending,held)", **film, "limit": "1"}):
                continue  # a queued cut will pick this clip up
            # An assembly skips a shot whose clip is not ready, so a film is
            # not cut while another of its clips is still on its way. That
            # clip is handed the flag and queues the cut when it lands.
            wanted = [c.get("photo_id") for c in row.get("ordered_clips") or [] if c.get("photo_id")]
            busy: list[dict[str, Any]] = []
            for at in range(0, len(wanted), 50):
                busy += sb_get(
                    "photo_clips",
                    {
                        "select": "id",
                        "photo_id": f"in.({','.join(wanted[at : at + 50])})",
                        "status": "in.(pending,processing)",
                        "engine": "in.(kenburns,depthflow,footage)",
                    },
                )
            if busy:
                for at in range(0, len(busy), 50):
                    ids = ",".join(b["id"] for b in busy[at : at + 50])
                    sb_patch("photo_clips", {"id": f"in.({ids})"}, {"recut_on_ready": True})
                print(f"[clip {clip_id}] {table} {row['id']}: {len(busy)} clip(s) still rendering, "
                      f"the last one queues the cut", flush=True)
                continue
            body = {k: row[k] for k in (fk, "run_id", "ordered_clips", "photos_dropped", "narration", "bgm")}
            if table == "tour_assemblies":
                body["agent_film_id"] = row.get("agent_film_id")
                body["narration_voice"] = row.get("narration_voice")
            # The same cut with re-framed clips: its sound is the old one's.
            body["audio_from"] = row.get("cf_stream_uid")
            body["status"] = "pending"
            made = sb_post(table, body)
            print(f"[clip {clip_id}] re-cut queued: {table} {made[0]['id'] if made else '?'} "
                  f"(from {row['id']})", flush=True)


# ── tour_assemblies: final concat of approved photo clips (2026-08-17) ─────
# The TourPipeline Assemble step computes the final shot list (every POI 1-2
# photos, ready clips only) and the owner approves it; this worker downloads
# the ready clips, concatenates with crossfade, uploads to Cloudflare Stream,
# and marks the assembly ready. Same claim/process pattern as bucket jobs.

# An assembly this old and still "processing" belongs to a worker that is gone.
# Nothing reclaimed them: the claim below only looks at `pending`, so a restart
# mid-render orphaned the row forever and the admin sat on "processing…" with no
# error and nothing coming (owner 2026-08-21: "5 · Assemble processing… for 20
# mins"). A restart is not rare — every deploy of this file is one.
#
# Fifteen minutes is comfortably past a real render, which runs in about three.
ASSEMBLY_STALE_MIN = 15

# Community films and, since phase318, city films: (table, owning FK, owner
# table). The two tables are column-for-column mirrors, so one claim and one
# process function serve both; the row remembers which table it came from.
ASSEMBLY_TABLES: tuple[tuple[str, str, str], ...] = (
    ("tour_assemblies", "community_id", "communities"),
    ("city_tour_assemblies", "city_id", "cities"),
)


def requeue_stale_assemblies() -> None:
    """Hand orphaned assemblies back to the queue. Runs at startup."""
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=ASSEMBLY_STALE_MIN)).isoformat()
    for table, _fk, _owner in ASSEMBLY_TABLES:
        stale = sb_get(
            table,
            {"select": "id", "status": "eq.processing", "updated_at": f"lt.{cutoff}"},
        )
        for row in stale or []:
            sb_patch(
                table,
                {"id": f"eq.{row['id']}", "status": "eq.processing"},
                {"status": "pending", "updated_at": _now_iso()},
            )
            print(f"[assembly {row['id']}] requeued — left processing by a stopped worker", flush=True)


def claim_assembly() -> dict[str, Any] | None:
    for table, fk, owner in ASSEMBLY_TABLES:
        rows = sb_get(
            table,
            {
                # `agent_film_id` (phase440) exists on community assemblies only.
                "select": f"id,{fk},run_id,ordered_clips,narration,bgm,audio_from,status,place:{owner}(name)"
                + (",agent_film_id,narration_voice,portrait" if table == "tour_assemblies" else ""),
                "status": "eq.pending",
                "order": "created_at.asc",
                "limit": "1",
            },
        )
        if not rows:
            continue
        row = rows[0]
        updated = sb_patch(
            table,
            {"id": f"eq.{row['id']}", "status": "eq.pending"},
            {"status": "processing", "updated_at": _now_iso()},
        )
        if not updated:
            continue
        row["_table"] = table
        row["_owner_id"] = row.get(fk)
        row["_kind"] = "city" if table == "city_tour_assemblies" else "community"
        return row
    return None


# Bold face for the place labels. The list in ken-burns/generate.py is
# Linux-only (dejavu, liberation) and this worker runs on the Mac mini, where
# neither exists — which is why its caption filter silently returns "" here.
# SF Pro first — `fonts.ui` in the mobile theme is "System", which on iOS is
# SF Pro, so the COMMUNITY badge on the card is set in it. The place card is
# meant to be the same object; in Arial it read as a different one (owner
# 2026-08-20: "the font should be consistent with community tag on the top left
# of the card"). SFNS.ttf is variable, so the weight is picked by axis below.
LABEL_FONTS = (
    "/System/Library/Fonts/SFNS.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Helvetica.ttc",
    "/Library/Fonts/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
)


def _label_font() -> str | None:
    return next((f for f in LABEL_FONTS if os.path.exists(f)), None)


# NOTE (2026-09-05, phase174): the place card USED to be burned in here.
#
# `_render_label_png` drew an opaque white pill — the feed card's COMMUNITY
# badge, with the POI name and its distance — and `_label_overlay` pinned one
# per place across the finished timeline. It is gone, and the phone draws that
# label itself now (`CommunityFace`, top-left).
#
# Why it could not stay: the pill was scaled from a FIXED reference card width
# (`CARD_REF_WIDTH_PT = 361`) while the card plays the film with `fit="cover"`,
# so its on-screen size followed the video's crop rather than the card. It could
# not sit on the COMMUNITY badge's line on any device, and it owned the corner
# the sound/save control wants — owner 2026-09-05: "this is not aligned with top
# left community label, and it pushes the sound and saved icons below".
#
# The data it drew still ships: `ordered_clips[].label` / `label_distance` are
# written by `tour-steps/shots.ts` and read by `lib/feed/tour-segments.ts`, so
# the phone gets the same names and distances off the same rows.
#
# An assembly rendered before today still has the pill IN the pixels; those five
# films were re-assembled (phase174) rather than left to show two labels.

# ── end card ────────────────────────────────────────────────────────────────

END_CARD_S = 3.0
END_CARD_FADE = 0.6


def tour_clip(c: dict[str, Any], by_photo: dict[str, list[dict[str, Any]]],
              row: dict[str, Any]) -> dict[str, Any] | None:
    """The ready clip a shot plays, or None when it has none."""
    engine = c.get("engine") or "kenburns"
    candidates = by_photo.get(c.get("photo_id"), [])
    # AI-first: when BOTH a seedance (AI) clip and a local DA+KB clip are
    # ready for the same photo, prefer seedance regardless of what the shot
    # declared (owner 2026-08-17: "有ai 选ai"). Fall back to the shot's
    # engine, then any ready row.
    #
    # Not in a city film (phase588). Its Seedance shots are named by the
    # script, three at most, and a clip a community film made later
    # from the same photo is not one of them: re-assembling the eight
    # city films would have turned two more shots into AI clips.
    seedance = (
        next((r for r in candidates if r["engine"] == "seedance"), None)
        if row.get("_kind") != "city" or engine == "seedance"
        else None
    )
    ready = (
        seedance
        or next((r for r in candidates if r["engine"] == engine), None)
        or (candidates[0] if candidates else None)
    )
    return ready if ready and ready.get("storage_path") else None


def fetch_clip(assembly_id: str, i: int, c: dict[str, Any], ready: dict[str, Any] | None,
               workdir: Path) -> Path | None:
    """A shot's clip downloaded, its card drawn over it; None when it has no
    ready clip."""
    if ready is None:
        # Shot has no ready clip yet (never generated or still pending) —
        # skip it instead of failing the whole assembly. The user generates
        # missing clips in the photos panel; a re-run picks them up.
        print(
            f"[assembly {assembly_id}] SKIP photo {c.get('photo_id')} "
            f"(engine={c.get('engine') or 'kenburns'}) — no ready clip",
            flush=True,
        )
        return None
    path = ready["storage_path"]
    bucket = (
        "ai-videos"
        if (ready.get("engine") or "kenburns") == "seedance"
        else "clip-renders"
    )
    dest = workdir / f"{i:02d}.mp4"
    storage_download(bucket, path, dest)
    # A city film's facts (phase326): one figure or place name, drawn
    # over the clip it belongs to. A callout that cannot be drawn is
    # not worth the film — the clip plays without it.
    callout = c.get("callout")
    if callout:
        plain = workdir / f"{i:02d}-plain.mp4"
        dest.rename(plain)
        try:
            burn_callout(
                plain, callout, dest, workdir / f"callout-{i:02d}",
                TOUR_CANVAS_W, TOUR_CANVAS_H,
            )
        except Exception as exc:  # noqa: BLE001 — the film matters more
            print(f"[assembly {assembly_id}] callout failed, clip plays plain: {exc}", flush=True)
            plain.rename(dest)
    print(f"[assembly {assembly_id}] downloaded {bucket}/{path}", flush=True)
    return dest


def probe_seconds(p: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(p)],
        capture_output=True, text=True, check=True, timeout=15,
    )
    return float(out.stdout.strip())


def xfade_concat(paths: list[Path], durs: list[float], out_path: Path,
                 scale_to: list[int], xfade: float, tag: str) -> None:
    """Clips joined with a crossfade, at the canvas size, picture only.

    The filter graph is built here rather than by generate.py because these
    clips arrive at two different resolutions (seedance 496x864, local DA+KB
    1080x1920) and have to be normalised first; the OFFSETS come from the
    shared helper, which is the part that was wrong when this was a hand copy
    (see xfade.py).
    """
    inputs = []
    for p in paths:
        inputs += ["-i", str(p)]
    offsets = crossfade_offsets(durs, xfade)
    filters: list[str] = []
    # xfade requires every input at one resolution, and clips arrive at two:
    # Seedance renders 496x864 (0.574) and the local DA+KB chain renders the
    # canvas. Normalise to the CANVAS, not to the largest input — a fixed
    # target is what lets a Seedance clip be reused across a canvas change.
    #
    # COVER-crop (increase + crop), not the fit-inside pad this used to do.
    # Padding was invisible while the canvas was 0.5625 and Seedance 0.574,
    # but against the 0.685 canvas that same filter would pillarbox every
    # Seedance clip with ~16% black down each side. Cropping instead is also
    # what keeps the owner's rule (2026-08-19: "for photos with seedance
    # clips, never call it again!!!! always re-use") affordable — an aspect
    # change costs zero Seedance calls.
    for i in range(len(paths)):
        filters.append(
            f"[{i}:v]fps=30,scale={scale_to[0]}:{scale_to[1]}:"
            f"force_original_aspect_ratio=increase,"
            f"crop={scale_to[0]}:{scale_to[1]},setsar=1[s{i}]"
        )
    prev = "[s0]"
    for i in range(1, len(paths)):
        name = f"x{i}"
        filters.append(
            f"{prev}[s{i}]xfade=transition=fade:duration={xfade}:"
            f"offset={offsets[i-1]:.3f}[{name}]"
        )
        prev = f"[{name}]"
    vf = ";".join(filters) + f";{prev}format=yuv420p"
    cmd = [
        "ffmpeg", "-y",
        *inputs,
        "-filter_complex", vf,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-movflags", "+faststart",
        str(out_path),
    ]
    print(f"[{tag}] running: {' '.join(cmd)}", flush=True)
    subprocess.run(cmd, check=True, cwd=str(REPO_ROOT), timeout=600)
    if not out_path.exists():
        raise RuntimeError("concat produced no output")


def cut_city_sections(
    assembly_id: str,
    ordered: list[dict[str, Any]],
    by_photo: dict[str, list[dict[str, Any]]],
    workdir: Path,
    xfade: float,
    scale_to: list[int],
) -> tuple[Path, list[float], list[int], list[str], Path]:
    """A city film's picture cut section by section (phase955, see sections.py).

    Each section's picture is looked up by what it is made of; one already cut
    is downloaded, one not yet cut is cut from its clips and kept. The film is
    the sections joined with the same crossfade, so the clip durations it
    returns give the same timeline a clip-by-clip cut would.
    Returns the picture, every played clip's duration, the played shots'
    indices into `ordered`, the skipped photos and the first section's file.
    """
    city_row = {"_kind": "city"}
    pictures: list[Path] = []
    section_durs: list[float] = []
    durs: list[float] = []
    played_idx: list[int] = []
    skipped: list[str] = []
    for n, (section, idxs) in enumerate(sections.section_runs(ordered)):
        shots = [ordered[i] for i in idxs]
        clips = [tour_clip(c, by_photo, city_row) for c in shots]
        key = sections.section_key(section, shots, clips, (scale_to[0], scale_to[1]), xfade)
        picture = workdir / f"section-{n:02d}.mp4"
        note_path = workdir / f"section-{n:02d}.json"
        note: dict[str, Any] | None = None
        try:
            storage_download("clip-renders", sections.section_path(key, "json"), note_path)
            storage_download("clip-renders", sections.section_path(key, "mp4"), picture)
            note = json.loads(note_path.read_text())
            print(f"[assembly {assembly_id}] section {section} kept ({key})", flush=True)
        except Exception:  # noqa: BLE001 — not cut yet (or unreadable): cut it
            note = None
        if note is None:
            paths: list[Path] = []
            played: list[int] = []
            for k, (i, c, clip) in enumerate(zip(idxs, shots, clips)):
                dest = fetch_clip(assembly_id, i + 1, c, clip, workdir)
                if dest is None:
                    skipped.append(c.get("photo_id", ""))
                    continue
                paths.append(dest)
                played.append(k)
            if not paths:
                continue
            local = [probe_seconds(p) for p in paths]
            xfade_concat(paths, local, picture, scale_to, xfade,
                         f"assembly {assembly_id} section {section}")
            note = {"durs": local, "played": played}
            note_path.write_text(json.dumps(note))
            storage_upload("clip-renders", sections.section_path(key, "mp4"), picture,
                           content_type="video/mp4")
            storage_upload("clip-renders", sections.section_path(key, "json"), note_path,
                           content_type="application/json")
            print(f"[assembly {assembly_id}] section {section} cut and kept ({key})", flush=True)
        else:
            skipped += [
                shots[k].get("photo_id", "") for k in range(len(shots)) if k not in note["played"]
            ]
        durs += note["durs"]
        played_idx += [idxs[k] for k in note["played"]]
        pictures.append(picture)
        section_durs.append(crossfade_total(note["durs"], xfade))
    if len(durs) < 2:
        raise RuntimeError(
            f"need >=2 ready clips, got {len(durs)} (missing: {', '.join(skipped[:5]) or 'none'})"
        )
    out_path = workdir / "tour.mp4"
    if len(pictures) == 1:
        shutil.copyfile(pictures[0], out_path)
    else:
        xfade_concat(pictures, section_durs, out_path, scale_to, xfade,
                     f"assembly {assembly_id} sections")
    return out_path, durs, played_idx, skipped, pictures[0]


def process_assembly(row: dict[str, Any]) -> None:
    assembly_id = row["id"]
    ordered = row.get("ordered_clips") or []
    print(f"[assembly {assembly_id}] {len(ordered)} clips", flush=True)
    # Seconds per stage, printed on the ready line (phase524): the batch saw
    # ~170s per assembly and nothing said where it went.
    t_mark = time.monotonic()
    timings: dict[str, float] = {}

    def lap(stage: str) -> None:
        nonlocal t_mark
        now = time.monotonic()
        timings[stage] = round(now - t_mark, 1)
        t_mark = now

    workdir = Path(tempfile.mkdtemp(prefix=f"assembly-{assembly_id[:8]}-"))
    try:
        if len(ordered) < 2:
            raise RuntimeError(f"need >=2 clips, got {len(ordered)}")
        # Download every ready clip (seedance → ai-videos bucket, DA+KB → clip-renders).
        # The web route does NOT join photo_clips into ordered_clips (the shots carry
        # only photo_id/engine), so resolve storage paths here: photo_clips ready rows
        # keyed by photo_id — seedance → ai-videos, depthflow/kenburns → clip-renders.
        clip_paths: list[Path] = []
        played_idx: list[int] = []  # index into `ordered` of each clip_paths entry
        skipped: list[str] = []
        by_photo = {}
        # Ask for the clips of THESE photos, not the first page of every ready
        # clip in the table.
        #
        # This was `status=eq.ready&limit=200` with no filter and no order. The
        # table passed 200 rows on 2026-08-19 (226 ready), so 26 of them fell
        # outside the page — and any shot whose clip was among them was skipped
        # as "no ready clip" even though the clip existed and was ready. A
        # 29-clip tour assembled as 19 clips and 36s instead of 83.5s. The bug
        # was invisible until the table crossed the limit, and it would have
        # got worse with every render.
        wanted = [c.get("photo_id") for c in ordered if c.get("photo_id")]
        for chunk_start in range(0, len(wanted), 50):  # keep the URL sane
            chunk = wanted[chunk_start : chunk_start + 50]
            rows = sb_get(
                "photo_clips",
                {
                    "select": "id,photo_id,engine,storage_path,status,updated_at",
                    "status": "eq.ready",
                    "photo_id": f"in.({','.join(chunk)})",
                    "limit": str(len(chunk) * 4),  # a photo has at most a few engines
                },
            )
            for r in rows:
                by_photo.setdefault(r["photo_id"], []).append(r)
        xfade = 0.5
        scale_to = [TOUR_CANVAS_W, TOUR_CANVAS_H]
        # A city film is cut section by section (phase955): each section's
        # picture is kept and reused while its clips and cards are unchanged.
        city_cut = row.get("_kind") == "city"
        if city_cut:
            out_path, durs, played_idx, skipped, first_clip = cut_city_sections(
                assembly_id, ordered, by_photo, workdir, xfade, scale_to
            )
        else:
            for i, c in enumerate(ordered, start=1):
                dest = fetch_clip(assembly_id, i, c, tour_clip(c, by_photo, row), workdir)
                if dest is None:
                    skipped.append(c.get("photo_id", ""))
                    continue
                clip_paths.append(dest)
                played_idx.append(i - 1)
            if len(clip_paths) < 2:
                raise RuntimeError(
                    f"need >=2 ready clips, got {len(clip_paths)} (missing: {', '.join(skipped[:5]) or 'none'})"
                )
            durs = [probe_seconds(p) for p in clip_paths]
            first_clip = clip_paths[0]
        total = crossfade_total(durs, xfade)
        end_card_s = 0.0

        # AN AGENT'S SPOTLIGHT (phase440): their card at the end. Nothing rides
        # over the clips since phase442 — the phone draws the agent's button on
        # the card instead (owner: 「名片放到右上角爱心下面一行 可点击按钮」).
        # Percho's own films have no agent_film_id and skip this.
        agent = (
            spotlight.load_agent(sb_get, row["agent_film_id"])
            if row.get("agent_film_id")
            else None
        )
        avatar = (
            spotlight.fetch_avatar(agent.get("photo_url"), workdir / "avatar.img")
            if agent
            else None
        )

        # No place labels are drawn into the film any more (phase174) — the
        # phone draws them over the video instead. See the note above
        # `_label_font`.

        # THE END CARD.
        #
        # It used to be built AFTER the label chain and had to be, because the
        # last label's span ran to `total` and would have been worn across the
        # card. With the labels gone it simply follows the xfade chain.
        lap("download")
        community_name = (row.get("place") or {}).get("name") or ""
        hero = workdir / "hero.png"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(first_clip),
             "-frames:v", "1", str(hero)],
            check=False, timeout=60,
        )
        card_png = workdir / "end_card.png"
        # Percho's own films end on the film (phase812; owner 2026-12-08: 「网页也去掉
        # 和 app 一样播完就结束 模块化视频本身和结尾部分 根据具体需求再组合 解耦声音和最后
        # 一页的内容」): one file, its sound fading inside it; the phone draws the
        # page after it and a shared file joins its own closing page. Only an
        # agent's Spotlight still carries its card in the film.
        card_made = bool(agent and agent["show_name"]) and spotlight.render_agent_end_card(
            agent, community_name, avatar, hero, scale_to[0], scale_to[1], card_png,
            _label_font(),
        )
        # The card is no longer cut into the picture here (phase678). The film
        # is made WITHOUT it — the BODY, whose music and narration end inside
        # it — and the card is joined on afterwards (`append_end_card`). The
        # phone plays the body and draws its own last page (owner 2026-12-04:
        # 「你把最后一页的声音cut掉了 … 应该把最后这个页面抽出来单独拼接」);
        # the web and shared files keep the card, as before.
        if card_made:
            end_card_s = END_CARD_S - END_CARD_FADE
            print(f"[assembly {assembly_id}] end card for {community_name}", flush=True)
        body_s = total

        if not city_cut:
            out_path = workdir / "tour.mp4"
            xfade_concat(clip_paths, durs, out_path, scale_to, xfade, f"assembly {assembly_id}")
        lap("concat")

        # Owner 2026-08-17: "assemble要加音乐" — mux a warm-acoustic BGM track
        # (same library + fade + volume as listing/bucket renders, generate.py
        # mux_bgm). Silent if the bucket is empty.
        #
        # Narration rides on top of it when the plan wrote one, ducking the
        # music under each line. Owner 2026-08-20, on music alone: "tts is much
        # better than pure music, with more information".
        # The plan's pick if it made one, otherwise the worker's own.
        #
        # Choosing here used to mean a uniform random draw from the folder,
        # which is how the loudest, most dynamic track in the library landed
        # under the first narrated cut. The planner now decides (owner
        # 2026-08-20: "planner to decide"), and this honours that decision —
        # falling back only when the chosen file is not on disk, which happens
        # when it was approved after this worker's last sync.
        # A picture-only re-cut (phase613): the previous cut's sound, copied.
        # When that cannot be had the film is voiced and mixed as below.
        # The previous cut's sound fits the WHOLE film (body and card), so it is
        # matched against the body with the card joined on, silent.
        kept = None
        if row.get("audio_from"):
            whole_pic = (
                append_end_card(out_path, card_png, body_s, workdir / "whole-picture.mp4")
                if card_made
                else out_path
            )
            kept = kept_sound.keep_sound(
                row["audio_from"], whole_pic, workdir,
                lambda u, dest: footage.download_stream_mp4(CF_ACCOUNT, CF_TOKEN, u, dest),
            )
            if kept:
                print(f"[assembly {assembly_id}] sound kept from {row['audio_from']}: "
                      "no voice model, no new mix", flush=True)
        planned_bgm = (row.get("bgm") or {}).get("path")
        bgm = None
        if planned_bgm:
            candidate = BGM_DIR / planned_bgm
            if candidate.exists():
                bgm = candidate
            else:
                print(
                    f"[assembly {assembly_id}] planned track {planned_bgm} not synced yet;"
                    " falling back",
                    flush=True,
                )
        if bgm is None:
            bgm = pick_bgm()
        # A film longer than one track plays a second from a chapter on (phase868).
        nxt = (row.get("bgm") or {}).get("next") or {}
        if bgm is not None and planned_bgm and nxt.get("path"):
            second = BGM_DIR / nxt["path"]
            joined = (
                join_bgm(bgm, second, float(nxt.get("at_s") or 0), workdir)
                if second.exists()
                else None
            )
            if joined is not None:
                print(f"[assembly {assembly_id}] music changes to {second.name} "
                      f"at {float(nxt.get('at_s') or 0):.1f}s", flush=True)
                bgm = joined
        placed: list[tuple[Path, float]] = []
        narration = row.get("narration") or {}
        cues: list[dict[str, Any]] = []
        if narration.get("segments") and not kept:
            placed = render_narration(
                narration,
                clip_start_times(durs, xfade),
                workdir,
                total,
                replicated_voice=spotlight.voice_for(agent, row.get("narration_voice")),
                cues=cues,
            )
        # The agent's photo speaking the narration, top right (phase475) —
        # only on a cut of a Spotlight that asked for it. Any failure leaves
        # the cut without it rather than without a film.
        if row.get("portrait") and agent and agent.get("photo_url") and placed:
            try:
                track = portrait.narration_track(placed, total, workdir / "portrait-track.wav")
                track_path = f"portrait/{assembly_id}.wav"
                storage_upload("agent-uploads", track_path, track, content_type="audio/wav")
                clip, cost = portrait.talking_portrait(
                    agent["photo_url"],
                    storage_signed_url("agent-uploads", track_path, 3600),
                    workdir / "portrait.mp4",
                    os.environ["OPENROUTER_API_KEY"],
                )
                until = total
                out_path = portrait.overlay_portrait(
                    out_path, clip, scale_to[0], scale_to[1], until, workdir / "with-portrait.mp4"
                )
                print(f"[assembly {assembly_id}] talking portrait on (cost {cost})", flush=True)
            except Exception as exc:  # noqa: BLE001 — the film matters more
                print(f"[assembly {assembly_id}] portrait failed, cut goes out without it: {exc}", flush=True)
                # Say so on the row: a cut labelled with a portrait it does not
                # carry would be played as the portrait version (phase484).
                row["portrait"] = False
                sb_patch(row.get("_table", "tour_assemblies"), {"id": f"eq.{assembly_id}"}, {"portrait": False})
        lap("narration")
        if (bgm or placed) and not kept:
            print(
                f"[assembly {assembly_id}] muxing "
                f"{bgm.name if bgm else 'no music'} + {len(placed)} narration line(s)",
                flush=True,
            )
            out_path = mux_audio(out_path, bgm, placed, total, workdir)

        # The two files: the body (the phone's) and the whole film (the web's,
        # a shared file's) — the same file when there is no card.
        if kept:
            whole_path = kept
            body_path = (
                trim_with_fade(out_path, kept, body_s, workdir / "body.mp4") if card_made else kept
            )
        else:
            body_path = out_path
            whole_path = (
                append_end_card(out_path, card_png, body_s, workdir / "whole.mp4")
                if card_made
                else out_path
            )
        if card_made:
            total = body_s + end_card_s
        out_path = whole_path

        # Upload to CF Stream.
        cf_meta = {
            "name": f"{row.get('_kind', 'community')}-tour-{row.get('_owner_id')}",
            "scope": f"{row.get('_kind', 'community')}_tour_assemble",
            "tour_assembly_id": assembly_id,
        }
        lap("mux")
        cf_uid = cf_upload(out_path, meta=cf_meta)
        body_uid = (
            cf_upload(body_path, meta={**cf_meta, "name": f"{cf_meta['name']}-body"})
            if body_path != out_path
            else cf_uid
        )
        lap("upload")
        print(f"[assembly {assembly_id}] uploaded to CF: {cf_uid} (body {body_uid})", flush=True)

        sb_patch(
            row.get("_table", "tour_assemblies"),
            {"id": f"eq.{assembly_id}"},
            {
                "status": "ready",
                "cf_stream_uid": cf_uid,
                "body_stream_uid": body_uid,
                "video_url": streamIframeUrl(cf_uid),
                "error": None,
                "updated_at": _now_iso(),
                # The card names the place on screen from these (see film_timeline.py).
                "ordered_clips": played_timeline(
                    ordered, dict(zip(played_idx, durs)), end_card_s
                ),
                # The phone's subtitles (phase990). A cut whose sound was kept
                # keeps the cues its narration was copied with.
                **({} if kept or not narration else {"narration": film_narration(narration, cues)}),
            },
        )
        # A Spotlight's new cut becomes the one its page and share link play
        # (phase459) — when it speaks in the voice the Spotlight is set to; the
        # cut in the other voice waits for a switch (phase471).
        if row.get("agent_film_id"):
            spoken = row.get("narration_voice") or (agent or {}).get("narration") or "percho"
            sb_patch(
                "agent_films",
                {
                    "id": f"eq.{row['agent_film_id']}",
                    "narration": f"eq.{spoken}",
                    # ...and carries the portrait exactly when it is asked for.
                    "portrait": f"eq.{str(bool(row.get('portrait'))).lower()}",
                },
                {"assembly_id": assembly_id},
            )
        print(f"[assembly {assembly_id}] ready {timings}", flush=True)
    except Exception as e:
        err = f"{type(e).__name__}: {e}"
        print(f"[assembly {assembly_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch(
                row.get("_table", "tour_assemblies"),
                {"id": f"eq.{assembly_id}"},
                {"status": "failed", "error": err[:500], "updated_at": _now_iso()},
            )
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def append_end_card(body: Path, card_png: Path, body_s: float, dest: Path) -> Path:
    """`body` with the end card joined on (phase678).

    The card fades in over the body's last `END_CARD_FADE` seconds, as it did
    when it was cut into the picture. The body's sound, if it has any, runs on
    and then silence holds under the card: the music and narration were mixed
    to end inside the body.
    """
    w, h = TOUR_CANVAS_W, TOUR_CANVAS_H
    whole = body_s + END_CARD_S - END_CARD_FADE
    has_audio = bool(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index",
         "-of", "csv=p=0", str(body)],
        capture_output=True, text=True, timeout=30,
    ).stdout.strip())
    vf = (
        f"[0:v]fps=30,format=yuv420p[b];"
        f"[1:v]fps=30,scale={w}:{h},setsar=1,format=yuv420p[card];"
        f"[b][card]xfade=transition=fade:duration={END_CARD_FADE}:"
        f"offset={body_s - END_CARD_FADE:.3f},format=yuv420p[v]"
    )
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(body),
           "-loop", "1", "-t", f"{END_CARD_S:.2f}", "-i", str(card_png)]
    if has_audio:
        vf += f";[0:a]apad=whole_dur={whole:.3f}[a]"
        cmd += ["-filter_complex", vf, "-map", "[v]", "-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
    else:
        cmd += ["-filter_complex", vf, "-map", "[v]"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-t", f"{whole:.3f}", "-movflags", "+faststart", str(dest)]
    subprocess.run(cmd, check=True, timeout=600)
    return dest


def trim_with_fade(picture: Path, sound: Path, body_s: float, dest: Path) -> Path:
    """The body's `picture` with the first `body_s` seconds of `sound`, faded out.

    For a picture-only re-cut that kept the previous whole film's sound
    (phase613): that sound was mixed to run under the card, so the body's copy
    is faded over its last half second rather than cut mid-note.

    The picture is the body's own, never the whole film's: the card fades in
    over the whole film's last `END_CARD_FADE` seconds of the body, so a copy
    cut from the whole film ends on the name half drawn (phase762 — five films
    of phase755 did).
    """
    fade_st = max(0.0, body_s - 0.5)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(sound),
         "-map", "0:v:0", "-map", "1:a:0", "-t", f"{body_s:.3f}",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20",
         "-af", f"afade=t=out:st={fade_st:.3f}:d=0.5", "-c:a", "aac", "-b:a", "192k",
         "-movflags", "+faststart", str(dest)],
        check=True, timeout=600,
    )
    return dest


def streamIframeUrl(uid: str) -> str:
    """Player URL for a rendered video. Same shape as the TS side.

    Deliberately mirrors `streamHost()` in apps/web/lib/cloudflare/stream.ts:
    the env var holds the full host here (`customer-xxx.cloudflarestream.com`)
    but the Cloudflare dashboard also shows a bare `customer-xxx`, so accept
    either. Both languages must produce the identical URL — the admin panel
    rebuilds this from `cf_stream_uid` via the TS helper rather than reading
    the column, so a divergence would be invisible until something does read it.

    This used to prepend a second `customer-` and insert a `/media/` segment,
    yielding a host that does not resolve — every video_url written before
    2026-08-19 is unopenable (owner: "it says 404").
    """
    raw = os.environ.get("NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN", "").strip()
    if not raw:
        return f"https://watch.cloudflarestream.com/{uid}"
    host = re.sub(r"^https?://", "", raw).rstrip("/")
    if not host.endswith(".cloudflarestream.com"):
        host = f"{host}.cloudflarestream.com"
    return f"https://{host}/{uid}/iframe"


BGM_SYNC_EVERY_SEC = 15 * 60
_last_bgm_sync = 0.0


def sync_bgm_if_due(force: bool = False) -> None:
    """Refresh the local music cache from Storage.

    Approving a track in the admin only edits the state sidecar; the mp3 has to
    reach this machine before `pick_bgm` can choose it. Nothing ran the sync
    script — no cron, no launchd job, no call from here — so until 2026-08-20
    "approve" meant "approved, and someone must remember to run pull-bgm.sh and
    restart the worker". That is not a review flow, it is a review flow with a
    hole in it.

    Failure is logged and ignored: a Storage hiccup must not stop the worker
    rendering with the music it already has.
    """
    global _last_bgm_sync
    now = time.time()
    if not force and now - _last_bgm_sync < BGM_SYNC_EVERY_SEC:
        return
    _last_bgm_sync = now
    script = REPO_ROOT / "scripts/render-worker/pull-bgm.sh"
    if not script.exists():
        return
    try:
        out = subprocess.run(
            ["bash", str(script)], capture_output=True, text=True, timeout=300,
            cwd=str(REPO_ROOT),
        )
        tail = (out.stdout or out.stderr or "").strip().splitlines()[-1:] or [""]
        print(f"[bgm] sync: {tail[0]}", flush=True)
    except Exception as exc:  # noqa: BLE001 — never fatal
        print(f"[bgm] sync failed: {exc}", flush=True)



# ══════════════════════════════════════════════════════════════════════════
# Home tour pipeline (2026-08-21)
# ══════════════════════════════════════════════════════════════════════════
#
# The home tour used to be `process_job()` alone: one function that tagged,
# planned, rendered, uploaded and attached, and reported a single error string
# if any of it failed. It is now the same five-stage shape the community tour
# has — tag, review (human), plan, render one clip per photo, assemble — with
# every stage's output persisted to `listing_tour_runs.step_results` so the
# admin page can see into it.
#
# Two of the five run here because they are Python and stay Python (owner
# decision 2026-08-20): `tag` wraps photo_tagger, `plan` wraps
# photo_selector.build_plan. The other three are database writes the web app
# makes directly; this worker consumes their rows.
#
# `process_job` is deliberately untouched. It is still the renderer that
# works, and it stays reachable until a film has come out of the per-photo
# path on real photos.

# The two canvases a home tour ships. iOS is the SAME shape as the community
# tour (TOUR_CANVAS_*) — the feed card's measured aspect since the 2026-08-17
# card unification made every card kind one frame. The 1080x1080 SQUARE_EDGE
# canvas above it predates that and crops 31.5% of every frame's width under
# the card's fit="cover".
#
# Must equal SURFACE_CANVAS in apps/web/lib/poi/listing-tour-steps/shared.ts:
# the render key that decides whether a clip is stale is built from these
# numbers on the web side and the pixels are produced from them here.
SURFACE_CANVAS = {
    "ios": (TOUR_CANVAS_W, TOUR_CANVAS_H),
    "web": (1920, 1080),
}


def canvas_overflow(w: Any, h: Any, cw: int, ch: int) -> float:
    """How much of a photo the canvas cannot show at once, as a frame fraction.

    A 3:2 photo on a square canvas is 0.50 — the frame has to travel half its
    own width to reveal the whole thing. 0.0 for a photo that already matches,
    or one whose dimensions we never learned.

    This is `photo_selector.square_overflow` generalised to any canvas, and it
    reduces to exactly that function when cw == ch. The home tour needs the
    general form because the same photo overflows differently on the 0.685 iOS
    canvas and the 16:9 web one, and that difference is what `pick_engines`
    reads to decide which clips get parallax.
    """
    if not w or not h:
        return 0.0
    ar = float(w) / float(h)
    target = float(cw) / float(ch)
    return abs(ar / target - 1.0) if ar >= target else abs(target / ar - 1.0)


def save_run_step(run_id: str | None, step: str, result: dict[str, Any]) -> None:
    """Merge one step's output into listing_tour_runs.step_results.

    Read-modify-write rather than a jsonb merge because PostgREST has no
    partial-object update; the runs are single-writer (one worker, one step at
    a time) so the race this would lose to does not exist.

    Never raises. A step whose real work succeeded must not be reported as
    failed because its bookkeeping write did — the artefact is what the admin
    page reads state from, and it is already correct by this point.
    """
    if not run_id:
        return
    try:
        rows = sb_get(
            "listing_tour_runs",
            {"select": "id,step_results", "id": f"eq.{run_id}", "limit": "1"},
        )
        if not rows:
            return
        merged = dict(rows[0].get("step_results") or {})
        merged[step] = {**result, "ran_at": _now_iso()}
        sb_patch(
            "listing_tour_runs",
            {"id": f"eq.{run_id}"},
            {"step_results": merged, "updated_at": _now_iso()},
        )
    except Exception:
        traceback.print_exc()


def set_run_status(run_id: str | None, status: str) -> None:
    if not run_id:
        return
    try:
        sb_patch(
            "listing_tour_runs",
            {"id": f"eq.{run_id}"},
            {"status": status, "updated_at": _now_iso()},
        )
    except Exception:
        traceback.print_exc()


def claim_step_job() -> dict[str, Any] | None:
    """Claim the oldest queued home-tour tag/plan job."""
    rows = sb_get(
        "render_jobs",
        {
            "select": "id,listing_id,run_id,attempts,step",
            "status": "eq.queued",
            "or": "(step.eq.tag,step.eq.plan)",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    job = rows[0]
    updated = sb_patch(
        "render_jobs",
        {"id": f"eq.{job['id']}", "status": "eq.queued"},
        {"status": "running", "attempts": job["attempts"] + 1},
    )
    if not updated:
        return None
    return job


def _finish_step_job(job_id: str, ok: bool, error: str | None = None) -> None:
    sb_patch(
        "render_jobs",
        {"id": f"eq.{job_id}"},
        {
            "status": "done" if ok else "failed",
            "error": (error or "")[:500] or None,
            "updated_at": _now_iso(),
        },
    )


def _load_listing_photos(
    listing_id: str,
    workdir: Path,
    exclude_rejected: bool = False,
    need_files: bool = True,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The listing row and its photos, with dimensions; downloaded when needed.

    `need_files=False` skips the download for any photo whose size is already
    on the row. Planning only needs the SHAPE — it never opens the file — and
    downloading 75 photos to re-measure what the database already knows made
    re-planning a 30-second job instead of a one-second one (owner 2026-08-21).
    The tag step still needs the bytes, so it keeps the default.

    Same read rules the render path uses: an APPROVED enhancement is the file
    that gets read, while `storage_path` stays the provenance record.

    `exclude_rejected` is the review gate. The plan step passes it so a photo
    the owner rejected cannot reach `build_plan`; the tag step does not,
    because tagging a photo is what makes it reviewable in the first place.
    """
    listings = sb_get(
        "listings",
        {
            "select": "id,address,city,state,zip,price,beds,baths,sqft,neighborhood,ai_style",
            "id": f"eq.{listing_id}",
            "limit": "1",
        },
    )
    if not listings:
        raise RuntimeError(f"listing {listing_id} not found")
    listing = listings[0]

    params = {
        "select": "id,storage_path,sort_order,width,height,ai_tags,tagged_at,"
                  "enhanced_path,enhanced_status,review_status,hero_pick",
        "listing_id": f"eq.{listing_id}",
        "order": "sort_order.asc",
    }
    if exclude_rejected:
        params["review_status"] = "neq.rejected"
    photos = sb_get("listing_photos", params)

    records: list[dict[str, Any]] = []
    skipped_downloads = 0
    for p in photos:
        read_path = approved_enhanced_path(p) or p["storage_path"]
        sort_i = int(p.get("sort_order") or 0)
        pid = p["id"]
        ext = Path(read_path).suffix or ".jpg"
        dest = workdir / f"{sort_i:03d}_{pid}{ext}"
        known = (p.get("width"), p.get("height"))
        if not need_files and known[0] and known[1]:
            probed = known
            skipped_downloads += 1
        else:
            storage_download(PHOTO_BUCKET, read_path, dest)
            probed = probe_dims(dest)
            # Persist what we measured. These columns exist and were NULL for
            # almost every row, which is the only reason planning had to open
            # the file at all. Best-effort: a failed write costs a download next
            # time, nothing more.
            if probed and (not known[0] or not known[1]):
                try:
                    sb_patch(
                        "listing_photos",
                        {"id": f"eq.{pid}"},
                        {"width": probed[0], "height": probed[1]},
                    )
                except Exception:
                    traceback.print_exc()
        records.append({
            "id": pid,
            "sort_order": sort_i,
            "local_path": str(dest),
            "storage_path": p["storage_path"],
            # What a render actually reads for this photo (approved enhanced
            # file, else the original). Kept on the record so the hero's
            # vision call describes the same file the clip will animate.
            "read_path": read_path,
            "probe_w": probed[0] if probed else None,
            "probe_h": probed[1] if probed else None,
            "width": p.get("width"),
            "height": p.get("height"),
            "cached_ai_tags": p.get("ai_tags"),
            "tagged_at": p.get("tagged_at"),
            "review_status": p.get("review_status") or "pending",
            "enhanced_status": p.get("enhanced_status"),
            "hero_pick": bool(p.get("hero_pick")),
        })
    if skipped_downloads:
        print(
            f"[photos] reused stored dimensions for {skipped_downloads}/{len(photos)} "
            "photo(s) — no download needed",
            flush=True,
        )
    return listing, records


# ── step: tag ──────────────────────────────────────────────────────────────

def process_tag_job(job: dict[str, Any]) -> None:
    """Vision-tag a listing's untagged photos.

    Extracted from `process_job`'s step 4b so it can be run, watched and
    re-run on its own. The persistence rules are that block's, unchanged: an
    errored photo still gets `tagged_at` stamped so a broken frame is not
    retried forever, and `ai_tags` stays null for it.
    """
    job_id = job["id"]
    listing_id = job["listing_id"]
    run_id = job.get("run_id")
    workdir = Path(tempfile.mkdtemp(prefix=f"tag-{job_id[:8]}-"))
    print(f"[tag {job_id}] listing={listing_id}", flush=True)
    try:
        set_run_status(run_id, "tagging")
        listing, records = _load_listing_photos(listing_id, workdir)
        if not records:
            raise RuntimeError("listing has no photos")

        # A BACKSTOP, not the trigger.
        #
        # Photos join the enhance queue when they are imported — that is the
        # column default since 20260821120000 (owner 2026-08-21: "enhancement
        # should happen once the pics firstly are imported"). This catches the
        # two cases that default cannot: a row that predates it and somehow
        # stayed at `none`, and one whose enhancement FAILED and deserves
        # another attempt before its listing is filmed.
        needs_enhance = [
            r["id"] for r in records
            if (r.get("enhanced_status") or "none") in ("none", "failed")
        ]
        if needs_enhance:
            print(f"[tag {job_id}] re-queueing enhancement for {len(needs_enhance)} photo(s)", flush=True)
            for pid in needs_enhance:
                try:
                    sb_patch(
                        "listing_photos",
                        {"id": f"eq.{pid}"},
                        {"enhanced_status": "queued", "enhanced_error": None},
                    )
                except Exception:
                    # Enhancement is an improvement, not a precondition. A photo
                    # that fails to queue still renders from its original.
                    traceback.print_exc()

        need_tag = [r for r in records if not r.get("tagged_at")]
        if not need_tag:
            print(f"[tag {job_id}] all {len(records)} photos already tagged", flush=True)
            save_run_step(run_id, "tag", {
                "total": len(records), "tagged": 0, "cached": len(records),
            })
            set_run_status(run_id, "review")
            _finish_step_job(job_id, True)
            return

        print(f"[tag {job_id}] tagging {len(need_tag)} of {len(records)}", flush=True)
        tag_result = tag_listing_photos(need_tag, listing)
        now = _now_iso()
        written = 0
        errored = 0
        for r in tag_result["photos"]:
            pid = r.get("id")
            if not pid:
                continue
            if "error" in r:
                errored += 1
                sb_patch(
                    "listing_photos",
                    {"id": f"eq.{pid}"},
                    {"tagged_at": now, "ai_model": TAGGER_MODEL},
                )
                continue
            ai_tags = {
                k: v for k, v in r.items()
                if not k.startswith("_") and k not in ("id", "sort_order")
            }
            q = float(r.get("quality") or 0.0)
            hs = float(r.get("hero_score") or 0.0)
            sb_patch(
                "listing_photos",
                {"id": f"eq.{pid}"},
                {
                    "ai_tags": ai_tags,
                    "ai_score": round(q * hs, 2),
                    "ai_model": TAGGER_MODEL,
                    "tagged_at": now,
                },
            )
            written += 1

        style_info = tag_result.get("style")
        if isinstance(style_info, dict):
            sb_patch("listings", {"id": f"eq.{listing_id}"}, {"ai_style": style_info})

        save_run_step(run_id, "tag", {
            "total": len(records),
            "tagged": written,
            "errored": errored,
            "cached": len(records) - len(need_tag),
            "style": (style_info or {}).get("style"),
        })
        # The gate. Nothing plans or renders until the owner has been through
        # the table, so the run parks here rather than rolling on.
        set_run_status(run_id, "review")
        _finish_step_job(job_id, True)
        print(f"[tag {job_id}] tagged {written}, errored {errored}", flush=True)
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: {e}"
        print(f"[tag {job_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        save_run_step(run_id, "tag", {"error": err[:500]})
        set_run_status(run_id, "failed")
        _finish_step_job(job_id, False, err)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── step: plan ─────────────────────────────────────────────────────────────

def process_plan_job(job: dict[str, Any]) -> None:
    """Build the shot list. Renders nothing, spends nothing.

    This is the step that did not exist. `build_plan` ran inside the render,
    so the first sight of which photos a tour used, in what order and for how
    long, was the finished film. Now it lands in `step_results.plan` and the
    admin table's Plan column shows it while every clip is still un-rendered.

    Engine and camera move are decided HERE, per surface, and carried on the
    shot. `pick_engines` reads how much of each photo its canvas cannot show,
    so the iOS and web cuts genuinely differ — deciding once for both would
    let the easier canvas dictate the harder one.

    Seedance rides the HERO shot by default (owner 2026-08-21: "the generated
    seedance clip for hero is really good, we should plan it as a default
    option, unless we manually reject it"). That reverses the original rule,
    and the reversal costs money, so it is fenced three ways:

      - one clip per plan, on shot 0 only. Never the closing shot as well
        unless asked, and never a middle shot.
      - iOS only. Wiring web up too would double the bill for a second hero
        nobody has asked to see yet, so the web hero stays on a local engine.
      - a REJECTED seedance clip for that photo is remembered and honoured.
        Without that, discarding a bad hero would simply be re-planned and
        re-billed on the next run, turning the reject button into a way to
        spend money repeatedly.
    """
    job_id = job["id"]
    listing_id = job["listing_id"]
    run_id = job.get("run_id")
    workdir = Path(tempfile.mkdtemp(prefix=f"plan-{job_id[:8]}-"))
    print(f"[plan {job_id}] listing={listing_id}", flush=True)
    try:
        set_run_status(run_id, "planning")
        listing, records = _load_listing_photos(
            listing_id, workdir, exclude_rejected=True, need_files=False
        )
        if not records:
            raise RuntimeError("no photos survived review")

        # Flatten cached tags into the shape build_plan expects.
        tagged: list[dict[str, Any]] = []
        untagged: list[str] = []
        for r in records:
            tags = r.get("cached_ai_tags")
            if not (r.get("tagged_at") and isinstance(tags, dict)):
                untagged.append(r["id"])
                continue
            row = dict(tags)
            row["id"] = r["id"]
            row["_id"] = r["id"]
            row["sort_order"] = r["sort_order"]
            row["_sort_order"] = r["sort_order"]
            # The planner sizes its short beats around how much of a photo a
            # clip can reveal, which needs the photo's shape. The DB column is
            # null for most rows, so prefer what we probed off the file.
            if r.get("probe_w") and r.get("probe_h"):
                row["width"], row["height"] = r["probe_w"], r["probe_h"]
            tagged.append(row)

        valid = [t for t in tagged if t.get("room_type") and not t.get("error")]
        if not valid:
            raise RuntimeError(
                f"zero valid vision tags ({len(tagged)} attempted) — run Tag first"
            )

        cached_style = listing.get("ai_style")
        style_info = cached_style if isinstance(cached_style, dict) else {"style": "modern"}
        style = style_info.get("style", "modern")

        # The selector fills this in as it goes: one real reason per photo,
        # from the stage that actually dropped it.
        drop_reasons: dict[str, str] = {}
        # The owner's manual opening shot, when he named one. At most one row
        # per listing carries it (partial unique index in migration
        # 20260823235000), so `next` is the whole of the lookup.
        hero_id = next((r["id"] for r in records if r.get("hero_pick")), None)
        if hero_id:
            print(f"[plan {job_id}] manual hero={hero_id}", flush=True)
        plan = build_plan(tagged, style, listing_id, dropped=drop_reasons, hero_id=hero_id)

        # Per-surface engine + move. `plan_moves` resolves the whole cut at
        # once so no two neighbouring clips get the same camera move, which a
        # per-clip decision cannot see.
        # `build_plan` returns shot dicts that do NOT carry width/height — it
        # reads them off its INPUT and does not pass them through. Reading
        # `sh["width"]` here would hand pick_engines a list of zeros for every
        # surface, which still returns a legal engine split but a blind one:
        # the parallax clips would be chosen by position rather than by which
        # photos the canvas can least afford to travel across, and the iOS and
        # web cuts would come out identical. The dimensions come from the
        # probed records instead, keyed by photo id.
        dims_by_id = {r["id"]: (r.get("probe_w"), r.get("probe_h")) for r in records}

        shots: list[dict[str, Any]] = []
        surfaces_plan: dict[str, list[str]] = {}
        for surface, (cw, ch) in SURFACE_CANVAS.items():
            overflows = [
                canvas_overflow(*dims_by_id.get(sh.get("id"), (None, None)), cw, ch)
                for sh in plan
            ]
            surfaces_plan[surface] = pick_engines(overflows)

        parallax_moves = plan_moves([(sh.get("mode") or "push_in", sh.get("room_type")) for sh in plan])

        # Photos whose seedance clip was rejected by hand. The tombstone rows
        # (status='rejected') are what make "unless we manually reject it"
        # stick across re-plans.
        rejected_seedance: set[str] = set()
        if plan:
            ids = ",".join(str(sh.get("id")) for sh in plan if sh.get("id"))
            if ids:
                for row in sb_get(
                    "listing_photo_clips",
                    {
                        "select": "listing_photo_id",
                        "listing_photo_id": f"in.({ids})",
                        "engine": "eq.seedance",
                        "status": "eq.rejected",
                    },
                ):
                    rejected_seedance.add(row["listing_photo_id"])

        # The hero's Seedance prompt — the model picks the move from the
        # approved pool (hero_prompt.py); code enforces the fence. Downloads
        # only the hero photo plus up to three aerial candidates, reading the
        # ENHANCED file where one is approved (owner 2026-08-23, reversing the
        # 2026-08-17 originals-only ruling) — the seedance worker submits that
        # same file, so the model describes what the clip will animate. Never
        # fails the plan: any error falls back to a locked frame on the photo.
        hero_info: dict[str, Any] | None = None
        if plan and str(plan[0].get("id")) not in rejected_seedance:
            by_id = {r["id"]: r for r in records}
            hero_rec = by_id.get(plan[0].get("id"))
            try:
                if hero_rec is None:
                    raise RuntimeError("hero photo record missing")
                hero_dest = workdir / "hero_prompt_hero.jpg"
                storage_download(PHOTO_BUCKET, hero_rec["read_path"], hero_dest)
                aerials: list[dict[str, Any]] = []
                for r in records:
                    if r["id"] == hero_rec["id"] or not looks_aerial(r.get("cached_ai_tags")):
                        continue
                    dest = workdir / f"hero_prompt_aerial_{len(aerials)}.jpg"
                    storage_download(PHOTO_BUCKET, r["read_path"], dest)
                    aerials.append({"id": r["id"], "bytes": dest.read_bytes()})
                    if len(aerials) >= 3:
                        break
                cached = hero_rec.get("cached_ai_tags")
                caption = cached.get("caption") if isinstance(cached, dict) else None
                hero_info = choose_hero_prompt(hero_dest.read_bytes(), aerials, caption)
            except Exception:
                traceback.print_exc()
                cached = hero_rec.get("cached_ai_tags") if hero_rec else None
                hero_info = fallback_hero(
                    cached.get("caption") if isinstance(cached, dict) else None
                )
            print(
                f"[plan {job_id}] hero effect={hero_info['effect']}"
                + (
                    f" pair={hero_info['pair_photo_id']}({hero_info['pair_role']})"
                    if hero_info["pair_photo_id"]
                    else ""
                ),
                flush=True,
            )

        for i, sh in enumerate(plan):
            per_surface: dict[str, Any] = {}
            # The opening shot, on iOS, unless its seedance clip was rejected.
            hero_seedance = (
                i == 0 and str(sh.get("id")) not in rejected_seedance
            )
            for surface in SURFACE_CANVAS:
                engine = surfaces_plan[surface][i]
                if hero_seedance and surface == "ios":
                    engine = "seedance"
                is_ai = engine == "seedance"
                is_hero_ai = is_ai and hero_info is not None
                per_surface[surface] = {
                    # DepthFlow gets the parallax move resolved from the Ken
                    # Burns intent; Ken Burns keeps the intent itself. Seedance
                    # takes neither — its motion comes from the prompt, and the
                    # worker supplies a conservative default when none is set.
                    "move": parallax_moves[i] if engine == "depthflow" else (
                        None if is_ai else sh.get("mode")
                    ),
                    "engine": engine,
                    "prompt": hero_info["prompt"] if is_hero_ai else None,
                    "effect": hero_info["effect"] if is_hero_ai else None,
                    # A birdview hero is anchored by TWO real photos; the pair
                    # is the aerial and pair_role says which end it sits on.
                    "pair_photo_id": hero_info["pair_photo_id"] if is_hero_ai else None,
                    "pair_role": hero_info["pair_role"] if is_hero_ai else None,
                    # Written at plan time, not inferred at render time, so a
                    # clip downgraded away from Seedance cannot keep a stale
                    # AI-generation label.
                    "ai_generated": is_ai,
                }
            shots.append({
                "photo_id": sh.get("id"),
                "sort_order": i,
                "duration_s": float(sh.get("duration_s") or 3.0),
                "room_type": sh.get("room_type"),
                "is_hero": bool(sh.get("is_hero")),
                "mode": sh.get("mode"),
                "surfaces": per_surface,
            })

        chosen = {s["photo_id"] for s in shots}
        dropped: list[dict[str, str]] = []
        for r in records:
            if r["id"] in chosen:
                continue
            if r["id"] in untagged:
                reason = "not tagged yet"
            else:
                # The selector's own verdict. The fallback should be
                # unreachable — if it starts showing up, a stage is dropping
                # photos without saying so, and that is the bug to chase.
                reason = drop_reasons.get(r["id"], "not selected (no reason recorded)")
            dropped.append({"photo_id": r["id"], "reason": reason})

        save_run_step(run_id, "plan", {
            "shots": shots,
            "dropped": dropped,
            "style": style,
            "eligible": len(records),
            "untagged": len(untagged),
        })
        set_run_status(run_id, "planning")

        # Provenance, same as the legacy path: clear the listing, then stamp
        # the chosen ones, so a photo dropped by a re-plan stops claiming it is
        # in the tour. Never fail a good plan over bookkeeping.
        try:
            sb_patch(
                "listing_photos",
                {"listing_id": f"eq.{listing_id}"},
                {"used_in_video_at": None, "used_clip_index": None},
            )
            stamped_at = _now_iso()
            for clip_i, sh in enumerate(shots):
                sb_patch(
                    "listing_photos",
                    {"id": f"eq.{sh['photo_id']}"},
                    {"used_in_video_at": stamped_at, "used_clip_index": clip_i},
                )
        except Exception:
            traceback.print_exc()

        _finish_step_job(job_id, True)
        print(
            f"[plan {job_id}] {len(shots)} shots from {len(records)} photos "
            f"(style={style}, {len(dropped)} dropped)",
            flush=True,
        )
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: {e}"
        print(f"[plan {job_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        save_run_step(run_id, "plan", {"error": err[:500]})
        set_run_status(run_id, "failed")
        _finish_step_job(job_id, False, err)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── listing_photo_clips: one clip per photo, per surface ───────────────────
#
# The home tour's render unit used to be the whole film — one ffmpeg pass over
# N cross-faded photos, so the smallest thing you could redo was all of it.
# Now each photo is its own clip, cached and re-renderable on its own (owner
# 2026-08-20: "so we can more control on the single photos, for better quality
# or rendering").
#
# Only local engines are consumed here. A seedance row is picked up by
# scripts/seedance-worker, exactly as it is on the community side.

# Every name here must be one kenburns_filter_v2 actually implements. Keep in
# sync with KEN_BURNS_MOVES in tour-orchestrator/scheduler.ts — the community
# list ended in v1 names ("zoom-in"/"zoom-out") that had no branch in the v2
# filter, so 2 of 9 rendered as a push-in whatever they claimed.
LISTING_CLIP_MODES = [
    "push_in", "push_in_slow", "pull_back", "pan_lr", "pan_rl",
    "push_pan_lr", "push_pan_rl", "tilt_td",
]


def claim_listing_clip() -> dict[str, Any] | None:
    """Claim the oldest pending depthflow/kenburns listing_photo_clips row."""
    rows = sb_get(
        "listing_photo_clips",
        {
            "select": "id,listing_photo_id,engine,surface,duration_s,status,move",
            "status": "eq.pending",
            "or": "(engine.eq.depthflow,engine.eq.kenburns)",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    row = rows[0]
    updated = sb_patch(
        "listing_photo_clips",
        {"id": f"eq.{row['id']}", "status": "eq.pending"},
        {"status": "processing", "updated_at": _now_iso()},
    )
    if not updated:
        return None
    return row


def process_listing_clip(row: dict[str, Any]) -> None:
    clip_id = row["id"]
    photo_id = row["listing_photo_id"]
    engine = row.get("engine") or "kenburns"
    surface = row.get("surface") or "ios"
    cw, ch = SURFACE_CANVAS.get(surface, SURFACE_CANVAS["ios"])
    workdir = Path(tempfile.mkdtemp(prefix=f"lclip-{clip_id[:8]}-"))
    print(f"[lclip {clip_id}] photo={photo_id} engine={engine} surface={surface}", flush=True)

    try:
        photos = sb_get(
            "listing_photos",
            {
                "select": "id,storage_path,enhanced_path,enhanced_status,width,height",
                "id": f"eq.{photo_id}",
                "limit": "1",
            },
        )
        if not photos:
            raise RuntimeError(f"listing_photo {photo_id} not found")
        p = photos[0]
        read_path = approved_enhanced_path(p) or p["storage_path"]
        ext = Path(read_path).suffix or ".jpg"
        # The filename MUST be the photo UUID: generate.py's --shot-plan loader
        # matches plan entries by sort_order prefix OR by filename stem against
        # the plan's `id`. A plain `photo.jpg` matches neither, which is how
        # every community DA+KB clip failed on 2026-08-17.
        src = workdir / f"{photo_id}{ext}"
        storage_download(PHOTO_BUCKET, read_path, src)

        duration = float(row.get("duration_s") or 3.0)
        out_path = workdir / "clip.mp4"
        # The move comes from the plan, which resolved the whole cut at once so
        # no two neighbouring clips repeat a camera move. A row planned without
        # one falls back to a deterministic per-photo pick rather than
        # generate.py's default, which is zoom-in for every clip.
        mode = (row.get("move") or "").strip() or LISTING_CLIP_MODES[
            int(photo_id[:8], 16) % len(LISTING_CLIP_MODES)
        ]
        shot_plan_path = workdir / "clip_shot_plan.json"
        shot_plan_path.write_text(json.dumps({"plan": [{
            "id": photo_id,
            "sort_order": 0,
            "room_type": None,
            "is_master": False,
            "subject_label": None,
            "subject_bbox": None,
            "ai_caption": "",
            "hero_score": 0.5,
            "quality": 0.5,
            "duration_s": duration,
            "mode": mode,
            "is_hero": True,
        }]}))
        cmd = [
            PYTHON_BIN,
            str(GENERATE_SCRIPT),
            "--photos", str(workdir),
            "--output", str(out_path),
            "--duration-per-photo", str(duration),
            "--engine", engine,
            # Explicit canvas + cover-crop: every clip fills the frame, no
            # black bands. The fit-inside blur-letterbox path would pad.
            "--resolution", f"{cw}x{ch}",
            "--cover-crop",
            "--shot-plan", str(shot_plan_path),
        ]
        if engine == "depthflow":
            cmd += ["--depthflow-python", DEPTHFLOW_PYTHON]
        print(f"[lclip {clip_id}] running: {' '.join(cmd)}", flush=True)
        subprocess.run(cmd, check=True, cwd=str(REPO_ROOT), timeout=600)
        if not out_path.exists():
            raise RuntimeError("generate.py produced no output")

        # LOCAL render output goes to clip-renders, never the paid ai-videos
        # bucket. Surface is in the path because the same photo has a different
        # clip per canvas and they must not collide.
        storage_path = f"listing-clips/{photo_id}-{surface}-{engine}.mp4"
        storage_upload("clip-renders", storage_path, out_path, content_type="video/mp4")

        sb_patch(
            "listing_photo_clips",
            {"id": f"eq.{clip_id}"},
            {
                "status": "ready",
                "storage_path": storage_path,
                "error": None,
                "updated_at": _now_iso(),
            },
        )
        print(f"[lclip {clip_id}] ready -> {storage_path}", flush=True)
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: {e}"
        print(f"[lclip {clip_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch(
                "listing_photo_clips",
                {"id": f"eq.{clip_id}"},
                {"status": "failed", "error": err[:500], "updated_at": _now_iso()},
            )
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── listing_tour_assemblies: the final concat, per surface ─────────────────

def pick_clip(candidates: list[dict[str, Any]], planned: str | None) -> dict[str, Any] | None:
    """Which of a photo's ready clips goes in the film.

    AI-FIRST. A ready Seedance clip wins over whatever the shot list declared
    (owner 2026-08-17 "有ai 选ai", restated 2026-08-21 "we should give seedance
    higher priority in any case"). Seedance is the only engine that costs money
    and the only one whose output cannot be reproduced, so a generated clip
    must never sit unused because the plan has since settled on DepthFlow for
    that photo.

    Then the planned engine, then any ready row — a shot planned for DepthFlow
    still renders from the Ken Burns clip the photo already has rather than
    dropping out of the film.

    Pure and extracted because the home-tour assembler got this order backwards
    while the community one had it right, and the difference was invisible
    until a paid clip went missing from a finished film.
    """
    if not candidates:
        return None
    return (
        next((c for c in candidates if c.get("engine") == "seedance"), None)
        or next((c for c in candidates if c.get("engine") == planned), None)
        or candidates[0]
    )


def claim_listing_assembly() -> dict[str, Any] | None:
    rows = sb_get(
        "listing_tour_assemblies",
        {
            "select": "id,listing_id,run_id,surface,ordered_clips,bgm,status",
            "status": "eq.pending",
            "order": "created_at.asc",
            "limit": "1",
        },
    )
    if not rows:
        return None
    row = rows[0]
    updated = sb_patch(
        "listing_tour_assemblies",
        {"id": f"eq.{row['id']}", "status": "eq.pending"},
        {"status": "processing", "updated_at": _now_iso()},
    )
    if not updated:
        return None
    return row


def process_listing_assembly(row: dict[str, Any]) -> None:
    """Concatenate a home tour's ready clips into one film and publish it.

    Simpler than the community assembly on purpose: no place labels, no end
    card, no narration. A home tour has never narrated (the legacy render path
    picks BGM and nothing else), so there is no script to speak.
    """
    assembly_id = row["id"]
    listing_id = row["listing_id"]
    surface = row.get("surface") or "ios"
    cw, ch = SURFACE_CANVAS.get(surface, SURFACE_CANVAS["ios"])
    run_id = row.get("run_id")
    workdir = Path(tempfile.mkdtemp(prefix=f"lasm-{assembly_id[:8]}-"))
    print(f"[lassembly {assembly_id}] listing={listing_id} surface={surface}", flush=True)

    try:
        set_run_status(run_id, "assembling")
        ordered = row.get("ordered_clips") or []
        photo_ids = [c.get("photo_id") for c in ordered if c.get("photo_id")]
        if not photo_ids:
            raise RuntimeError("assembly has no ordered clips")

        clips = sb_get(
            "listing_photo_clips",
            {
                "select": "listing_photo_id,engine,storage_path,status",
                "listing_photo_id": f"in.({','.join(photo_ids)})",
                "surface": f"eq.{surface}",
                "status": "eq.ready",
                "limit": str(len(photo_ids) * 4),
            },
        )
        by_photo: dict[str, list[dict[str, Any]]] = {}
        for c in clips:
            by_photo.setdefault(c["listing_photo_id"], []).append(c)

        clip_paths: list[Path] = []
        skipped: list[str] = []
        for i, c in enumerate(ordered):
            pid = c.get("photo_id")
            candidates = by_photo.get(pid, [])
            if not candidates:
                skipped.append(str(pid))
                print(f"[lassembly {assembly_id}] SKIP photo {pid} — no ready clip", flush=True)
                continue
            # AI-FIRST, matching the community assembly since 2026-08-17
            # (owner: "有ai 选ai", and again 2026-08-21: "we should give
            # seedance higher priority in any case").
            #
            # A ready Seedance clip wins over whatever the shot list declared.
            # This version preferred the planned engine, which meant a paid
            # clip generated by hand sat unused whenever the plan had since
            # settled on DepthFlow for that photo — the one engine whose output
            # must never be wasted was the one most easily ignored.
            #
            # Then the planned engine, then any ready row: a shot planned for
            # DepthFlow still renders from the Ken Burns clip the photo already
            # has rather than dropping out of the film.
            chosen = pick_clip(candidates, c.get("engine"))
            if chosen is None:
                skipped.append(str(pid))
                continue
            bucket = "ai-videos" if chosen["engine"] == "seedance" else "clip-renders"
            dest = workdir / f"{i:02d}.mp4"
            storage_download(bucket, chosen["storage_path"], dest)
            clip_paths.append(dest)

        # One clip is a film: the crossfade loop below simply does not run.
        # FMLS sandbox listings (phase304) carry a single photo each.
        if len(clip_paths) < 1:
            raise RuntimeError(
                f"{surface}: need >=1 ready clip, got {len(clip_paths)} "
                f"(missing: {', '.join(skipped[:5]) or 'none'})"
            )

        # Concat with crossfade. Built here rather than by generate.py because
        # the clips can arrive at different resolutions (a seedance hero comes
        # back at the provider's size) and have to be normalised first; the
        # OFFSETS come from the shared helper, which is the part that goes
        # wrong when this is hand-copied (see xfade.py).
        durs: list[float] = []
        for cp in clip_paths:
            out = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries", "format=duration",
                 "-of", "csv=p=0", str(cp)],
                capture_output=True, text=True, check=True, timeout=15,
            )
            durs.append(float(out.stdout.strip()))
        xfade = 0.5
        offsets = crossfade_offsets(durs, xfade)
        total = crossfade_total(durs, xfade)

        inputs: list[str] = []
        for cp in clip_paths:
            inputs += ["-i", str(cp)]
        filters: list[str] = []
        for i in range(len(clip_paths)):
            filters.append(
                f"[{i}:v]fps=30,scale={cw}:{ch}:force_original_aspect_ratio=increase,"
                f"crop={cw}:{ch},setsar=1,format=yuv420p[v{i}]"
            )
        prev = "[v0]"
        for i in range(1, len(clip_paths)):
            label = f"[x{i}]"
            filters.append(
                f"{prev}[v{i}]xfade=transition=fade:duration={xfade}:"
                f"offset={offsets[i - 1]:.3f}{label}"
            )
            prev = label
        vf = ";".join(filters) + f";{prev}format=yuv420p"

        out_path = workdir / "tour.mp4"
        cmd = [
            "ffmpeg", "-y",
            *inputs,
            "-filter_complex", vf,
            "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-movflags", "+faststart",
            str(out_path),
        ]
        print(f"[lassembly {assembly_id}] concat {len(clip_paths)} clips", flush=True)
        subprocess.run(cmd, check=True, cwd=str(REPO_ROOT), timeout=900)
        if not out_path.exists():
            raise RuntimeError("concat produced no output")

        planned_bgm = (row.get("bgm") or {}).get("path")
        bgm = None
        if planned_bgm:
            candidate = BGM_DIR / planned_bgm
            bgm = candidate if candidate.exists() else None
            if bgm is None:
                print(
                    f"[lassembly {assembly_id}] planned track {planned_bgm} not synced yet;"
                    " falling back to a random one",
                    flush=True,
                )
        if bgm is None:
            bgm = pick_bgm()
        if bgm:
            print(f"[lassembly {assembly_id}] muxing {bgm.name}", flush=True)
            out_path = mux_audio(out_path, bgm, [], total, workdir)
            # Record what actually played. Until 2026-08-23 the choice existed
            # only in this log line, so "which track did this tour ship with"
            # was unanswerable and the planner had no incumbent to hold on to
            # across a re-render. Provenance only — never fail a finished film
            # over it.
            used = bgm.relative_to(BGM_DIR).as_posix()
            if used != planned_bgm:
                try:
                    sb_patch(
                        "listing_tour_assemblies",
                        {"id": f"eq.{assembly_id}"},
                        {"bgm": {"path": used, "source": "worker_fallback"}},
                    )
                except Exception:
                    traceback.print_exc()

        cf_uid = cf_upload(out_path, meta={
            "name": f"home-tour-{listing_id}-{surface}",
            "scope": "listing_tour_assemble",
            "listing_id": listing_id,
            "listing_tour_assembly_id": assembly_id,
        })

        # Publish into listing_videos — the row every buyer-facing surface
        # reads. The assembly is the pipeline's record; this is the artefact.
        # Only the column for THIS surface is written, so rendering iOS never
        # clears a web video that is already live.
        column = "cf_video_id_square" if surface == "ios" else "cf_video_id_landscape"
        existing = sb_get(
            "listing_videos",
            {
                "select": "id",
                "listing_id": f"eq.{listing_id}",
                "kind": "eq.walkthrough",
                "order": "created_at.desc",
                "limit": "1",
            },
        )
        if existing:
            video_row_id = existing[0]["id"]
            sb_patch(
                "listing_videos",
                {"id": f"eq.{video_row_id}"},
                {column: cf_uid, "status": "ready"},
            )
        else:
            created = sb_post("listing_videos", {
                "listing_id": listing_id,
                "kind": "walkthrough",
                "status": "ready",
                "title": "Home tour",
                column: cf_uid,
            })
            video_row_id = created[0]["id"] if created else None

        sb_patch(
            "listing_tour_assemblies",
            {"id": f"eq.{assembly_id}"},
            {
                "status": "ready",
                "cf_stream_uid": cf_uid,
                "video_row_id": video_row_id,
                "error": None,
                "updated_at": _now_iso(),
            },
        )
        save_run_step(run_id, "assemble", {
            "surface": surface,
            "cf_stream_uid": cf_uid,
            "clips": len(clip_paths),
            "skipped": skipped,
        })
        set_run_status(run_id, "ready")
        print(f"[lassembly {assembly_id}] ready uid={cf_uid}", flush=True)
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: {e}"
        print(f"[lassembly {assembly_id}] FAILED: {err}", flush=True)
        traceback.print_exc()
        try:
            sb_patch(
                "listing_tour_assemblies",
                {"id": f"eq.{assembly_id}"},
                {"status": "failed", "error": err[:500], "updated_at": _now_iso()},
            )
        except Exception:
            traceback.print_exc()
        set_run_status(run_id, "failed")
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


# ── stale in-flight recovery ───────────────────────────────────────────────
#
# Every claim function in this file takes a row by flipping it out of its
# waiting status, and NONE of them could take it back. A worker that dies
# mid-job — a crash, a deploy, a `launchctl kickstart` — leaves the row it held
# in 'processing' forever, because the claim query only ever looks at 'pending'.
#
# That is not a rare event. It is what happens every single time this worker is
# restarted while busy, and it stranded a home-tour web clip on 2026-08-21:
# `listing_photo_clips` row stuck at 'processing' for two hours, so the web cut
# could never reach a full shot list and the film never appeared. The owner saw
# it as "1 shot has no clip" that would not go away.
#
# The seedance worker has had this since 2026-08-16 (STALE_PROCESSING_MS). This
# is the same idea for the queues this worker drains.
STALE_PROCESSING_SEC = 30 * 60

# (table, stuck status, status to restore, clock column, extra filters)
#
# `generated_videos` is deliberately absent: it has no `updated_at` (creation is
# its only clock, see the bucket-jobs admin page) so "stuck for 30 minutes"
# cannot be asked of it without a schema change.
STALE_QUEUES: tuple[tuple[str, str, str, str, dict[str, str]], ...] = (
    # Local render engines ONLY. A seedance row must never be reset here: the
    # seedance worker owns those, bills for them, and has its own staleness
    # rule. Flipping one back to 'pending' from this side would re-submit a
    # paid generation that may well still be running.
    ("listing_photo_clips", "processing", "pending", "updated_at",
     {"or": "(engine.eq.depthflow,engine.eq.kenburns)"}),
    ("photo_clips", "processing", "pending", "updated_at",
     {"or": "(engine.eq.depthflow,engine.eq.kenburns)"}),
    ("listing_tour_assemblies", "processing", "pending", "updated_at", {}),
    ("tour_assemblies", "processing", "pending", "updated_at", {}),
    ("city_tour_assemblies", "processing", "pending", "updated_at", {}),
)


def reclaim_stale_jobs() -> None:
    """Put back anything a dead worker was holding.

    Runs once per idle tick. Cheap: each call is one conditional UPDATE that
    matches nothing in the normal case.

    Never raises — a failure here must not stop the worker from doing the work
    it CAN do. A stranded row staying stranded one more tick is a smaller
    problem than a loop that dies trying to rescue it.
    """
    cutoff = (
        datetime.now(timezone.utc) - timedelta(seconds=STALE_PROCESSING_SEC)
    ).isoformat()
    for table, stuck, restore, clock, extra in STALE_QUEUES:
        try:
            rows = sb_patch(
                table,
                {"status": f"eq.{stuck}", clock: f"lt.{cutoff}", **extra},
                {"status": restore, "updated_at": _now_iso()},
            )
            if rows:
                print(
                    f"[reclaim] {table}: {len(rows)} stale {stuck} row(s) -> {restore}",
                    flush=True,
                )
        except Exception:
            traceback.print_exc()

    # render_jobs uses different words for the same states, and unlike a clip a
    # job carries an attempt count — so it gets a ceiling. A job that has died
    # three times is not unlucky, and retrying it forever would hide that.
    try:
        rows = sb_get(
            "render_jobs",
            {
                "select": "id,attempts,step",
                "status": "eq.running",
                "updated_at": f"lt.{cutoff}",
                "limit": "20",
            },
        )
        for job in rows:
            if (job.get("attempts") or 0) >= 3:
                sb_patch(
                    "render_jobs",
                    {"id": f"eq.{job['id']}"},
                    {
                        "status": "failed",
                        "error": "abandoned: still running after 3 attempts",
                        "updated_at": _now_iso(),
                    },
                )
                print(f"[reclaim] render_jobs {job['id']} abandoned after 3 attempts", flush=True)
            else:
                sb_patch(
                    "render_jobs",
                    {"id": f"eq.{job['id']}"},
                    {"status": "queued", "updated_at": _now_iso()},
                )
                print(
                    f"[reclaim] render_jobs {job['id']} ({job.get('step')}) -> queued",
                    flush=True,
                )
    except Exception:
        traceback.print_exc()


# A worker that takes only the work the GPU plays no part in (phase524): Ken
# Burns and footage clips, and assemblies. Batch runs had the GPU at 97-99%
# (enhance, DepthFlow) with 40% of the CPU idle, and every general worker
# queued behind the GPU jobs, CPU work included.
CPU_ONLY = os.environ.get("RENDER_WORKER_CPU_ONLY") == "1"


def cpu_only_loop() -> None:
    print(f"[worker] CPU-only, polling every {POLL_IDLE_SEC}s", flush=True)
    sync_bgm_if_due(force=True)
    while True:
        sync_bgm_if_due()
        try:
            assembly = claim_assembly()
            if assembly is not None:
                process_assembly(assembly)
                continue
            clip_row = claim_photo_clip(("kenburns", "footage"))
            if clip_row is not None:
                process_photo_clip(clip_row)
                continue
        except Exception:
            traceback.print_exc()
        time.sleep(POLL_IDLE_SEC)


def main() -> None:
    if CPU_ONLY:
        cpu_only_loop()
        return
    print(f"[worker] starting, polling every {POLL_IDLE_SEC}s", flush=True)
    try:
        requeue_stale_assemblies()
    except Exception:  # noqa: BLE001 — never block startup on housekeeping
        traceback.print_exc()
    sync_bgm_if_due(force=True)
    while True:
        sync_bgm_if_due()
        # Before claiming anything: put back whatever a dead worker was
        # holding. Cheap, and it is the only thing that ever unsticks a row
        # this process abandoned when it was killed.
        reclaim_stale_jobs()
        try:
            job = claim_job()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if job is not None:
            process_job(job)
            continue

        # Home-tour tag/plan steps. Directly after the render job and above
        # everything else: the owner clicked a chip and is watching a page that
        # says "running". Both are cheap — plan is pure computation, and tag
        # skips every photo it has already labelled.
        try:
            step_job = claim_step_job()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if step_job is not None:
            if step_job.get("step") == "tag":
                process_tag_job(step_job)
            else:
                process_plan_job(step_job)
            continue

        # Phase 76.6b (2026-07-14): after listing_videos tour jobs, also poll
        # bucket-video jobs (generated_videos.scope='intent_bucket', status
        # 'pending'). Same worker box, same ffmpeg + CF path — the only diff
        # is the photo source (poi_photos referenced by input_photo_ids)
        # and the destination row (generated_videos, not listing_videos).
        try:
            bucket_job = claim_bucket_job()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if bucket_job is not None:
            process_bucket_job(bucket_job)
            continue

        # Tour assemblies (approved final concat) — above per-photo clips.
        try:
            assembly = claim_assembly()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if assembly is not None:
            process_assembly(assembly)
            continue

        # Home-tour assemblies, alongside the community ones and for the same
        # reason: a final concat is the end of a chain somebody is waiting on.
        try:
            listing_assembly = claim_listing_assembly()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if listing_assembly is not None:
            process_listing_assembly(listing_assembly)
            continue

        # Photo clips (depthflow/kenburns) — interactive, above enhancement.
        try:
            clip_row = claim_photo_clip()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if clip_row is not None:
            process_photo_clip(clip_row)
            continue

        # Home-tour per-photo clips, at the same priority as the community
        # ones: interactive, above batch enhancement.
        try:
            listing_clip = claim_listing_clip()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if listing_clip is not None:
            process_listing_clip(listing_clip)
            continue

        # Outpainting sits just above enhancement and below every render, for
        # the same reason: it is batch work. Ordering against enhance on a
        # given photo comes from who queues what, not from this loop — the
        # photos step queues outpaint first and enhance only once the reframed
        # file exists.
        try:
            outpaint_row = claim_outpaint_job()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if outpaint_row is not None:
            process_outpaint(outpaint_row)
            continue

        # Photo enhancement is LAST in the priority order: a render job is
        # interactive (owner clicked Generate and is watching), an enhance job is
        # batch. Enhancing never delays a render.
        try:
            enhance_job = claim_enhance_job()
        except Exception:
            traceback.print_exc()
            time.sleep(POLL_IDLE_SEC)
            continue

        if enhance_job is not None:
            process_enhance_job(*enhance_job)
            continue

        time.sleep(POLL_IDLE_SEC)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("[worker] shutting down", flush=True)
        sys.exit(0)
