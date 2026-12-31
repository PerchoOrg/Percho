#!/usr/bin/env python3
"""
Percho render worker.

Long-running poller on the Mac mini. Each pass takes at most one row from the
first queue that has work, in this order — 3 and 4 before 1 and 2 while fewer
than three photographs are being worked on (`PHOTO_HANDS`):

  1. `tour_assemblies` / `city_tour_assemblies` / `metro_area_tour_assemblies` —
     the final cut of a film:
     concat the clips, narration, BGM, upload to Cloudflare Stream.
  2. `photo_clips` — one clip per photo (Ken Burns, DepthFlow, footage).
  3. `poi_photos` awaiting outpainting to 9:16.
  4. `listing_photos` / `poi_photos` awaiting enhancement.

A CPU-only worker (`RENDER_WORKER_CPU_ONLY=1`) takes only assemblies and the
Ken Burns / footage clips. Seedance clips belong to scripts/seedance-worker.

Until phase1027 this file also drained three retired queues — the one-pass
listing walkthrough (`render_jobs` step=render), the home tour
(`render_jobs` tag/plan, `listing_photo_clips`, `listing_tour_assemblies`)
and the per-bucket community video (`generated_videos`). Their finished
films are still played; nothing makes new ones.

Uses the Supabase service role key (bypasses RLS) via direct PostgREST
calls, so no supabase-py dependency. Env is read from .env.local via a
minimal parser (no python-dotenv dependency).

Run manually:  python3 scripts/render-worker/worker.py
launchd:       see README.md in this folder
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

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ken-burns"))
from xfade import crossfade_offsets, crossfade_total  # type: ignore  # noqa: E402
from narration_timing import (  # type: ignore  # noqa: E402
    TtsDailyQuota,
    film_script,
    pace_tempo,
    is_daily_quota,
    note_tts_request,
    plan_narration_starts,
    retry_after_s,
    split_film_audio,
    narration_line_path,
    usable_tts_models,
)
from storage_retry import with_retry  # type: ignore  # noqa: E402
from callouts import burn_callout  # type: ignore  # noqa: E402
from film_timeline import played_shots, played_timeline  # type: ignore  # noqa: E402
from captions import film_narration, line_cues  # type: ignore  # noqa: E402
import clip_files  # type: ignore  # noqa: E402
import footage  # type: ignore  # noqa: E402
import kept_sound  # type: ignore  # noqa: E402
import portrait  # type: ignore  # noqa: E402
import spotlight  # type: ignore  # noqa: E402
import sections  # type: ignore  # noqa: E402
import spend_ledger  # type: ignore  # noqa: E402


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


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

# "Restart when free" on the admin's Mac mini page (phase1268): the Mac's
# reporter writes this file, and a worker that finds it newer than its own
# start ends between two jobs. The reporter starts it again within half a minute,
# on the newest code, and no render is thrown away. `DRAIN_FILE` in apps/web/lib/worker-hub/host.ts.
DRAIN_FILE = Path.home() / ".config" / "percho" / "render-drain"
BOOTED_AT = time.time()


def drain_asked() -> bool:
    try:
        return DRAIN_FILE.stat().st_mtime > BOOTED_AT
    except OSError:
        return False


PHOTO_BUCKET = "listing-photos"


# 2026-08-19: the COMMUNITY tour's canvas. Must equal CANVAS_W/CANVAS_H in
# apps/web/lib/poi/tour-orchestrator/scheduler.ts, which carries the full
# reasoning: 0.685 is the feed card's real aspect on every iPhone from the 13
# mini up, and the card plays with fit="cover", so a 9:16 render was losing 17%
# of its height (38% on an SE) along with the place label at the bottom.
TOUR_CANVAS_W = 1080
TOUR_CANVAS_H = 1576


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
#: Each request to a voice model, for "Voices today" on the admin's Mac mini page.
TTS_LEDGER = Path.home() / ".config" / "percho" / "tts-ledger.jsonl"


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
    spent = is_daily_quota(r.status_code, r.text)
    note_tts_request(TTS_LEDGER, model, r.status_code, spent)
    if spent:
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
            if spotlight.tts_replicated(text, replicated_voice, wav, ledger=TTS_LEDGER):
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
        # A paid call: one line in the spend ledger, whatever comes of it (phase1311).
        try:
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
        except Exception as exc:
            spend_ledger.note_spend(spend_ledger.GEMINI_LEDGER, "outpaint", OUTPAINT_MODEL, False,
                                    error=str(exc))
            raise
        if not resp.ok:
            spend_ledger.note_spend(spend_ledger.GEMINI_LEDGER, "outpaint", OUTPAINT_MODEL, False,
                                    error=f"HTTP {resp.status_code}")
            raise RuntimeError(f"outpaint HTTP {resp.status_code}: {resp.text[:200]}")
        payload = resp.json()
        spend_ledger.note_spend(spend_ledger.GEMINI_LEDGER, "outpaint", OUTPAINT_MODEL, True,
                                usage=spend_ledger.gemini_usage(payload))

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


# What the tagger calls a picture taken out of doors (`PHOTO_CATEGORIES` in
# apps/web/lib/poi/vision-tagger.ts). `food`, `people` and `other` are either.
OUTDOOR_KINDS = frozenset({"aerial", "landscape", "storefront", "signage"})


def taken_outdoors(row: dict[str, Any]) -> bool:
    """The tagger looked at this photo and called it an outdoor one: the
    interiors' white balance is not for it (`enhance.py`). PURE."""
    tags = row.get("ai_tags")
    return isinstance(tags, dict) and tags.get("primary_category") in OUTDOOR_KINDS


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


def pins_note(asked: int, removed: int, error: str | None) -> dict[str, Any]:
    """What a photo's meta says of its pins. `pins_left` only when one is still
    there: the plan does not show such a photo (`pinsLeftOn`). PURE."""
    left = asked - removed
    return {"pins_removed": removed, **({"pins_left": left} if left > 0 else {}),
            **({"pins_error": error} if error else {})}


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

    The photo described first is taken first. A place's photos are described
    together, so they are enlarged together and its board opens while the next
    place's are being done. Taken by id, which is random, the photos of all the
    places waiting were done as one heap (2026-12-30: 39 places waited an hour
    and were all ready within the same few minutes, with nothing to render
    until then).
    """
    for table in ENHANCE_TABLES:
        select = _enhance_select(table)
        rows = sb_get(
            table,
            {
                "select": select,
                "enhanced_status": "eq.queued",
                "order": "tagged_at.asc.nullsfirst,id.asc",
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
                # The clock `reclaim_stale_jobs` reads; the finish writes it again.
                {"enhanced_status": "processing", "enhanced_at": _now_iso()},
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
                         "pairs": [[str(s), str(d)] for s, d in zip(srcs, dests)],
                         "outdoors": [taken_outdoors(r) for r in ok_rows]})],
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
        for (i, pins), n in zip(pinned, removed):
            metas[i] = {**metas[i], **pins_note(len(pins), n, unpin_error)}
            print(f"[enhance {table}/{ok_rows[i]['id']}] pins removed: {n} of {len(pins)}"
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
            "select": "id,photo_id,engine,duration_s,status,move,render_key",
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


def keep_clip_file(clip_id: str, photo_id: str, engine: str, render_key: str | None,
                   storage_path: str) -> None:
    """List a rendered clip's file under what it was rendered from
    (`photo_clip_files`, phase1311), so the film it was made for finds it
    again after another film has had the row rendered its own way.

    A record, never the render: the clip is ready whether or not this is
    written, and a film whose file is not listed plays the row's as before.
    """
    if not render_key:
        return
    try:
        r = requests.post(
            f"{REST}/photo_clip_files",
            headers={**SB_HEADERS, "Prefer": "resolution=merge-duplicates,return=minimal"},
            params={"on_conflict": "photo_id,engine,render_key"},
            json={
                "photo_id": photo_id,
                "engine": engine,
                "render_key": render_key,
                "storage_path": storage_path,
                "made_at": _now_iso(),
            },
            timeout=30,
        )
        r.raise_for_status()
    except Exception as exc:  # noqa: BLE001 — the clip is ready either way
        print(f"[clip {clip_id}] file not listed as kept: {exc}", flush=True)


def kept_clip_files(photo_ids: list[str]) -> dict[str, list[dict[str, Any]]]:
    """The kept files of these photos, by photo. Empty on any failure: the
    films then play the rows' present files, as they did before any was kept."""
    kept: dict[str, list[dict[str, Any]]] = {}
    try:
        for at in range(0, len(photo_ids), 50):  # keep the URL sane
            chunk = photo_ids[at : at + 50]
            for r in sb_get(
                "photo_clip_files",
                {
                    "select": "photo_id,engine,render_key,storage_path,made_at",
                    "photo_id": f"in.({','.join(chunk)})",
                    "limit": "1000",
                },
            ):
                kept.setdefault(r["photo_id"], []).append(r)
    except Exception as exc:  # noqa: BLE001
        print(f"[assembly] kept clip files not read, rows' files play: {exc}", flush=True)
        return {}
    return kept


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
            key = clip_files.key_for_render(
                row.get("render_key"), "footage", row.get("move"), float(row.get("duration_s") or 4.0)
            )
            storage_path = clip_files.kept_path(photo_id, "footage", key)
            storage_upload("clip-renders", storage_path, out_path, content_type="video/mp4")
            sb_patch(
                "photo_clips",
                {"id": f"eq.{clip_id}"},
                {"status": "ready", "storage_path": storage_path, "error": None, "updated_at": _now_iso(),
                 **({"render_key": key} if key else {})},
            )
            keep_clip_file(clip_id, photo_id, "footage", key, storage_path)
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
        #    paid ai-videos bucket). The path names the engine and what the
        #    clip was rendered from (phase1311, clip_files.py): another length
        #    or move of this photo, for another film, is another file, and
        #    this one is never written over.
        #    Filed under what was rendered: the row's key, but for a row
        #    another film wrote its length onto while this render was waiting.
        key = clip_files.key_for_render(row.get("render_key"), engine, row.get("move"), duration)
        storage_path = clip_files.kept_path(photo_id, engine, key)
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
                # With the file, always: the key says what the file is, whatever
                # was written to the row while it was being rendered.
                **({"render_key": key} if key else {}),
            },
        )
        print(f"[clip {clip_id}] ready", flush=True)
        keep_clip_file(clip_id, photo_id, engine, key, storage_path)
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
    for table, _fk, _owner in ASSEMBLY_TABLES:  # community, city and area films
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
# table). The tables are column-for-column mirrors, so one claim and one
# process function serve them all; the row remembers which table it came from.
# A metro area's films (phase1303) are in their own table, cut as a city's are.
ASSEMBLY_TABLES: tuple[tuple[str, str, str], ...] = (
    ("tour_assemblies", "community_id", "communities"),
    ("city_tour_assemblies", "city_id", "cities"),
    ("metro_area_tour_assemblies", "metro_area_id", "metro_areas"),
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
                "select": f"id,{fk},run_id,ordered_clips,narration,bgm,audio_from,picture_from,status,place:{owner}(name)"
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
        # How it is cut: a community's way, or a city's (an area's film is a
        # city's cut — sections, cards, no borrowed Seedance clip).
        row["_kind"] = "community" if table == "tour_assemblies" else "city"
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


#: How far a kept picture may be from what its shots add up to. The encoder and
#: Stream each round by a few frames.
PICTURE_TOLERANCE_S = 0.4


def tour_clip(c: dict[str, Any], by_photo: dict[str, list[dict[str, Any]]],
              row: dict[str, Any],
              kept: dict[str, list[dict[str, Any]]] | None = None,
              drifted: list[str] | None = None) -> dict[str, Any] | None:
    """The ready clip a shot plays, or None when it has none.

    A paid clip first, as ever; then the kept file of the shot's own engine,
    move and length; then the row's present file (`clip_files.clip_for_shot`,
    phase1311). `drifted` collects the photos whose shot plays a file rendered
    for another film's length or move, its own never having been kept.
    """
    photo_id = c.get("photo_id")
    clip, how = clip_files.clip_for_shot(
        c,
        by_photo.get(photo_id, []),
        (kept or {}).get(photo_id, []),
        row.get("_kind") == "city",
    )
    if how == "drift" and drifted is not None:
        drifted.append(photo_id or "")
    return clip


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
    kept: dict[str, list[dict[str, Any]]] | None = None,
    drifted: list[str] | None = None,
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
        clips = [tour_clip(c, by_photo, city_row, kept, drifted) for c in shots]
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
            # Keeping a section is a saving, not the film (phase1022.3):
            # Decatur's Life section came to more than Storage takes in one
            # object (413) and failed the whole film. It is used from here and
            # cut again next time.
            try:
                storage_upload("clip-renders", sections.section_path(key, "mp4"), picture,
                               content_type="video/mp4")
                storage_upload("clip-renders", sections.section_path(key, "json"), note_path,
                               content_type="application/json")
                print(f"[assembly {assembly_id}] section {section} cut and kept ({key})", flush=True)
            except RuntimeError as err:
                print(f"[assembly {assembly_id}] section {section} cut, not kept: {err}", flush=True)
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
                    "select": "id,photo_id,engine,storage_path,status,updated_at,render_key",
                    "status": "eq.ready",
                    "photo_id": f"in.({','.join(chunk)})",
                    "limit": str(len(chunk) * 4),  # a photo has at most a few engines
                },
            )
            for r in rows:
                by_photo.setdefault(r["photo_id"], []).append(r)
        # Each shot plays the file of its own length and move where one was
        # kept (phase1311): the rows are shared with every film that shows
        # the photo, and another film may have had one rendered since.
        kept = kept_clip_files(wanted)
        drifted: list[str] = []
        xfade = 0.5
        scale_to = [TOUR_CANVAS_W, TOUR_CANVAS_H]
        # A city film is cut section by section (phase955): each section's
        # picture is kept and reused while its clips and cards are unchanged.
        city_cut = row.get("_kind") == "city"
        # A sound-only re-cut (phase1285): the picture of the cut on show, as it
        # is. The clips are not joined again — some have been rendered again
        # since, for other films, and it would come out another film.
        picture_from = row.get("picture_from")
        if picture_from:
            out_path = footage.download_stream_mp4(
                CF_ACCOUNT, CF_TOKEN, picture_from, workdir / "picture.mp4"
            )
            played_idx, durs = played_shots(ordered)
            first_clip = out_path
            said, is_s = crossfade_total(durs, xfade), probe_seconds(out_path)
            if abs(said - is_s) > PICTURE_TOLERANCE_S:
                raise RuntimeError(
                    f"picture of {picture_from} is {is_s:.2f}s, its shots say {said:.2f}s"
                )
        elif city_cut:
            out_path, durs, played_idx, skipped, first_clip = cut_city_sections(
                assembly_id, ordered, by_photo, workdir, xfade, scale_to, kept, drifted
            )
        else:
            for i, c in enumerate(ordered, start=1):
                dest = fetch_clip(
                    assembly_id, i, c, tour_clip(c, by_photo, row, kept, drifted), workdir
                )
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
        if drifted:
            # Said, not refused: the film is cut as it always was. To cut it as
            # it was made, its own clips are rendered again first (`generate`
            # on its run, or `pnpm film:clips --remake`) — they are kept now.
            print(
                f"[assembly {assembly_id}] {len(drifted)} shot(s) play a clip rendered for "
                f"another film's length or move, their own never kept: "
                f"{', '.join(p[:8] for p in drifted[:8])}",
                flush=True,
            )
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

        if not city_cut and not picture_from:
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
            elif picture_from:
                # The music is all this cut is for: any other track is no use.
                raise RuntimeError(f"track {planned_bgm} is not on this machine yet")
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
                    ledger=spend_ledger.OPENROUTER_LEDGER,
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
        # A film whose lines were all left unvoiced is not a film (phase1022.11):
        # Gainesville's cut went out silent when Gemini's credit ran out mid-render
        # (HTTP 402 on every TTS model). Fail it, so the cut before it stays.
        if narration.get("segments") and not kept and not placed:
            raise RuntimeError(
                f"no narration line was voiced ({len(narration['segments'])} line(s)) — "
                "the voice service did not answer; the film would be silent"
            )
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
        # A Spotlight has no subtitles, and plays on a page that has its film.
        if not row.get("agent_film_id"):
            translate_film(assembly_id)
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


TRANSLATE_LOG = Path.home() / "Library" / "Logs" / "percho-translate.log"


def translate_film(assembly_id: str) -> None:
    """Have a finished film, and its place's page, put in the app's other languages.

    Here because every cut ends here, whoever asked for it: a new film, a
    re-cut with other words, a retold one (phase1218; an hourly look over every
    film until then). A process of its own: the next film does not wait for it,
    and one that fails leaves English subtitles, not a failed cut. A film whose
    words are translated already asks for nothing.
    """
    try:
        with TRANSLATE_LOG.open("ab") as log:
            subprocess.Popen(
                ["pnpm", "--silent", "app:translate", "--apply", "--film", assembly_id],
                cwd=str(REPO_ROOT / "apps" / "web"),
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                start_new_session=True,
            )
    except OSError as exc:
        print(f"[assembly {assembly_id}] not translated: {exc}", flush=True)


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

    Pure and extracted because the home-tour assembler (retired, phase1027)
    got this order backwards while the community one had it right, and the
    difference was invisible until a paid clip went missing from a finished
    film. Read today by `backfill_film_timeline.py` and its own test.
    """
    if not candidates:
        return None
    return (
        next((c for c in candidates if c.get("engine") == "seedance"), None)
        or next((c for c in candidates if c.get("engine") == planned), None)
        or candidates[0]
    )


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
    ("photo_clips", "processing", "pending", "updated_at",
     {"or": "(engine.eq.depthflow,engine.eq.kenburns)"}),
    ("tour_assemblies", "processing", "pending", "updated_at", {}),
    ("city_tour_assemblies", "processing", "pending", "updated_at", {}),
    ("metro_area_tour_assemblies", "processing", "pending", "updated_at", {}),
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
    # A photo's enhancement too (phase1474): the restart of 2026-12-29 left
    # fifteen in 'processing', and a run waits for its photos.
    for table in ENHANCE_TABLES:
        try:
            rows = sb_patch(
                table,
                # Without a clock too: a claim made before phase1474 has none.
                {"enhanced_status": "eq.processing",
                 "or": f'(enhanced_at.is.null,enhanced_at.lt."{cutoff}")'},
                {"enhanced_status": "queued"},
            )
            if rows:
                print(f"[reclaim] {table}: {len(rows)} stale enhancement(s) -> queued", flush=True)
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
    while not drain_asked():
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


# Photographs being worked on at once before a worker turns to films (phase1502).
# Films used to come first whatever waited: a render was one somebody had
# clicked and was watching. A batch makes both by the dozen. On 2026-12-30,
# with eight films always being cut, all six general workers cut films and
# fifteen minutes enlarged 38 photographs of a thousand waiting; no board could
# be made until the films ran out. A photograph holds the graphics card for 1.85
# of its 2.3 seconds, so three keep it full; the processor's work is the films'.
PHOTO_HANDS = 3
# One taken longer ago than this is no hand but a dead worker's claim. Five of
# those kept every worker on films for the lane's first four minutes.
PHOTO_HAND_SEC = 5 * 60


def photos_short_of_hands() -> bool:
    """Whether fewer than `PHOTO_HANDS` photographs are being worked on now."""
    since = (datetime.now(timezone.utc) - timedelta(seconds=PHOTO_HAND_SEC)).isoformat()
    busy = 0
    for table in ENHANCE_TABLES:
        busy += len(sb_get(table, {
            "select": "id", "enhanced_status": "eq.processing",
            "enhanced_at": f"gte.{since}", "limit": str(PHOTO_HANDS),
        }))
    return busy < PHOTO_HANDS


def take_one(photos_first: bool) -> bool:
    """Do one job, from the first queue that has any. Whether there was one."""
    films = [(claim_assembly, process_assembly), (claim_photo_clip, process_photo_clip)]
    # Outpainting before enhancement: which of the two a photo needs first is
    # settled by who queues what (the photos step queues enhance only once the
    # reframed file exists), not here.
    photos = [
        (claim_outpaint_job, process_outpaint),
        (claim_enhance_job, lambda job: process_enhance_job(*job)),
    ]
    for claim, process in photos + films if photos_first else films + photos:
        job = claim()
        if job is not None:
            process(job)
            return True
    return False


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
    while not drain_asked():
        sync_bgm_if_due()
        # Before claiming anything: put back whatever a dead worker was
        # holding. Cheap, and it is the only thing that ever unsticks a row
        # this process abandoned when it was killed.
        reclaim_stale_jobs()
        try:
            if take_one(photos_short_of_hands()):
                continue
        except Exception:
            traceback.print_exc()
        time.sleep(POLL_IDLE_SEC)


if __name__ == "__main__":
    try:
        main()
        print("[worker] asked to start again on the newest code", flush=True)
    except KeyboardInterrupt:
        print("[worker] shutting down", flush=True)
        sys.exit(0)
