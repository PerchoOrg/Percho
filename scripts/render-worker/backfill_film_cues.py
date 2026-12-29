#!/usr/bin/env python3
"""Subtitles for tour films cut before phase990.

The worker now writes `narration.cues` — the narrator's words in phrases, timed
on the film's clock — when it voices a film. Films already on show have none.
This works them out without rendering or voicing anything: every voiced line
is kept in Storage (phase594), the clips' real lengths are on the row
(`film_timeline.py`), so each line is placed exactly as the worker placed it
(`plan_narration_starts`) and cut into phrases as the worker now does.

Then it listens: each line is found in the film's own sound, and the cues are
written only when every line is where the arithmetic put it. A film whose
lines were not kept (cut before phase594), or whose sound does not match, is
reported and left alone.

Usage (from the repo root, with the render venv):
    python3 scripts/render-worker/backfill_film_cues.py <table> <assembly-id> [...]
    python3 scripts/render-worker/backfill_film_cues.py <table> <assembly-id> --apply
    python3 scripts/render-worker/backfill_film_cues.py <table> --playing [--apply]
    python3 scripts/render-worker/backfill_film_cues.py <table> --playing --extras [--apply]

<table> is tour_assemblies or city_tour_assemblies. `--playing` takes the cut
each community or city plays (its newest ready cut of Percho's own).
`--extras` keeps the cues a film has and adds where a sentence starts and the
script's commas (phase1451), hearing nothing; a film whose lines would be cut
otherwise now is cut again as above.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import worker  # noqa: E402  (loads .env.local)
from captions import film_narration, line_cues, with_extras  # noqa: E402
from narration_timing import narration_line_path, pace_tempo, plan_narration_starts  # noqa: E402
from xfade import crossfade_total  # noqa: E402

XFADE = 0.5
#: A line heard further than this from where it was placed fails the film.
HEARD_TOLERANCE_S = 0.15
#: Sample rate the lines are matched against the film at.
RATE = 4000


def pcm(path: Path | str) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        capture_output=True, check=True, timeout=300,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def heard_at(film: np.ndarray, line: np.ndarray, near: float) -> float:
    """Where `line` is in `film`, searched within 4 s of `near`."""
    lo = max(0, int((near - 4) * RATE))
    hi = min(len(film), int((near + 4) * RATE) + len(line))
    window = film[lo:hi]
    if len(window) < len(line):
        return float("nan")
    return (lo + int(np.argmax(np.correlate(window, line, mode="valid")))) / RATE


def source_row(table: str, row: dict[str, Any], depth: int = 0) -> dict[str, Any]:
    """The cut whose sound this one plays: itself, or the cut its sound was copied from."""
    if not row.get("audio_from") or depth > 5:
        return row
    found = worker.sb_get(table, {
        "select": "id,cf_stream_uid,body_stream_uid,ordered_clips,narration,audio_from",
        "cf_stream_uid": f"eq.{row['audio_from']}",
    })
    return source_row(table, found[0], depth + 1) if found else row


def placed_lines(row: dict[str, Any], workdir: Path) -> tuple[list[dict[str, Any]], dict[int, str], str]:
    """The film's lines as the worker placed them, or ([], {}, why)."""
    narration = row.get("narration") or {}
    segments = narration.get("segments") or []
    if not segments:
        return [], {}, "no script"
    durs = [c["duration_s"] for c in row.get("ordered_clips") or [] if not c.get("skipped")]
    if len(durs) < 2 or not all(isinstance(d, (int, float)) and d > 0 for d in durs):
        return [], {}, "no timeline"
    starts = worker.clip_start_times(durs, XFADE)
    total = crossfade_total(durs, XFADE)
    voice = narration.get("voice") or "Kore"
    made: list[dict[str, Any]] = []
    text_of: dict[int, str] = {}
    for seg in segments:
        text = (seg.get("text") or "").strip()
        idx = seg.get("startClip")
        if not text or not isinstance(idx, int) or not (0 <= idx < len(starts)):
            continue
        wav = workdir / f"vo-{idx}.wav"
        try:
            worker.storage_download(worker.NARRATION_BUCKET, narration_line_path(voice, text), wav)
        except Exception:  # noqa: BLE001 — a line voiced before phase594 was never kept
            return [], {}, f"line at clip {idx} was not kept"
        made.append({"wav": wav, "start": starts[idx], "dur": worker._wav_seconds(wav), "idx": idx})
        text_of[idx] = text
    tempo = pace_tempo(sum(len(t.split()) for t in text_of.values()), sum(m["dur"] for m in made))
    if tempo < 1.0:
        for m in made:
            slow = m["wav"].with_name(f"{m['wav'].stem}-paced.wav")
            if worker._speed_up(m["wav"], tempo, slow):
                m["wav"], m["dur"] = slow, m["dur"] / tempo
    made.sort(key=lambda m: m["start"])
    kept, _shifted, _sped, _dropped = plan_narration_starts(made, total, worker._speed_up)
    return kept, text_of, ""


def backfill(table: str, row: dict[str, Any], apply: bool) -> bool:
    label = f"{table} {row['id']}"
    if row.get("agent_film_id"):
        print(f"{label}: a Spotlight — no subtitles")
        return False
    src = source_row(table, row)
    with tempfile.TemporaryDirectory(prefix="cues-") as tmp:
        workdir = Path(tmp)
        kept, text_of, why = placed_lines(src, workdir)
        if not kept:
            print(f"{label}: skipped — {why}")
            return False
        uid = row.get("body_stream_uid") or row["cf_stream_uid"]
        film = pcm(f"https://videodelivery.net/{uid}/manifest/video.m3u8")
        worst = 0.0
        for m in kept:
            worst = max(worst, abs(heard_at(film, pcm(m["wav"]), m["start"]) - m["start"]))
        if not worst <= HEARD_TOLERANCE_S:
            print(f"{label}: skipped — a line is heard {worst:.2f} s from where it was placed")
            return False
        cues: list[dict[str, Any]] = []
        for m in kept:
            cues.extend(line_cues(text_of[m["idx"]], m["start"], m["dur"], worker._silences(m["wav"], 0.18)))
    print(f"{label}: {len(kept)} lines heard within {worst:.2f} s, {len(cues)} cues"
          + ("" if apply else " (dry run)"))
    if apply:
        worker.sb_patch(table, {"id": f"eq.{row['id']}"},
                        {"narration": film_narration(row.get("narration") or {}, cues)})
    return True


def add_extras(table: str, row: dict[str, Any], apply: bool) -> bool:
    narration = row.get("narration") or {}
    had = narration.get("cues") or []
    if not had:
        print(f"{table} {row['id']}: skipped — no subtitles")
        return False
    texts = [s.get("text") or "" for s in narration.get("segments") or []]
    cues = with_extras(texts, had)
    if cues is None:
        return backfill(table, row, apply)
    if apply and cues != had:
        worker.sb_patch(table, {"id": f"eq.{row['id']}"}, {"narration": film_narration(narration, cues)})
    return True


def playing(table: str) -> list[dict[str, Any]]:
    """Each community's or city's newest ready cut of Percho's own."""
    owner = "city_id" if table == "city_tour_assemblies" else "community_id"
    extra = "" if table == "city_tour_assemblies" else ",agent_film_id"
    rows = worker.sb_get(table, {
        "select": f"id,{owner},cf_stream_uid,body_stream_uid,ordered_clips,narration,audio_from{extra}",
        "status": "eq.ready",
        "cf_stream_uid": "not.is.null",
        "order": "created_at.desc",
        "limit": "2000",
        **({} if table == "city_tour_assemblies" else {"agent_film_id": "is.null"}),
    })
    seen: set[str] = set()
    out = []
    for r in rows:
        if r[owner] in seen:
            continue
        seen.add(r[owner])
        out.append(r)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("table", choices=["tour_assemblies", "city_tour_assemblies"])
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--playing", action="store_true")
    ap.add_argument("--extras", action="store_true")
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    extra = "" if args.table == "city_tour_assemblies" else ",agent_film_id"
    if args.playing:
        rows = playing(args.table)
    else:
        rows = [
            r for i in args.ids for r in worker.sb_get(args.table, {
                "select": f"id,cf_stream_uid,body_stream_uid,ordered_clips,narration,audio_from{extra}",
                "id": f"eq.{i}",
            })
        ]
    give = add_extras if args.extras else backfill
    done = sum(give(args.table, r, args.apply) for r in rows)
    print(f"{done}/{len(rows)} film(s) {'given' if args.apply else 'would get'} subtitles")


if __name__ == "__main__":
    main()
