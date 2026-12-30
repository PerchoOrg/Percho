"""The reclaim rule must never put a PAID job back on the queue.

`reclaim_stale_jobs` exists because a worker killed mid-render leaves its row
in 'processing' forever — nothing claims that status, so the job is stranded.
Resetting it to 'pending' is free and correct for Ken Burns and DepthFlow,
which render locally.

It would NOT be free for Seedance. Those rows belong to the seedance worker,
they bill OpenRouter per generation, and they have their own staleness rule
over there. A reclaim from this side could re-submit a paid job that is still
running — the failure would look like a duplicate clip and read as a billing
mystery.

This pins the filter as configuration rather than trusting a comment.
"""

import re
from pathlib import Path

WORKER = Path(__file__).resolve().parents[1] / "worker.py"


def stale_queue_entries():
    """The STALE_QUEUES tuple, read as text.

    Parsed rather than imported: `worker` pulls numpy, requests and a live
    Supabase config at import time, and this needs neither.
    """
    src = WORKER.read_text()
    start = src.index("STALE_QUEUES:")
    end = src.index("\n)\n", start)
    return src[start:end]


def test_clip_tables_are_restricted_to_local_engines():
    block = stale_queue_entries()
    for table in ("photo_clips",):
        entry = block[block.index(f'"{table}"'):]
        entry = entry[: entry.index("),")]
        assert "engine.eq.depthflow" in entry, f"{table} must filter to local engines"
        assert "engine.eq.kenburns" in entry, f"{table} must filter to local engines"


def test_seedance_is_never_reclaimed():
    assert "engine.eq.seedance" not in stale_queue_entries()


def test_the_clip_table_is_covered():
    # The home tour's table was the one that stranded a clip (and left with
    # that pipeline, phase1027); the community's has the identical mechanics.
    assert '"photo_clips"' in stale_queue_entries()


def test_every_assembly_table_is_covered():
    block = stale_queue_entries()
    assert '"tour_assemblies"' in block
    assert '"city_tour_assemblies"' in block
    # A metro area's cuts are in their own table since phase1303.
    assert '"metro_area_tour_assemblies"' in block


def test_every_claimed_assembly_table_is_reclaimed():
    # A table the worker claims cuts from and never puts back would strand a
    # cut for good on the first restart mid-render.
    source = WORKER.read_text()
    start = source.index("ASSEMBLY_TABLES: tuple")
    claimed = re.findall(r'\("(\w+_assemblies)"', source[start : source.index(")\n", start)])
    assert claimed == ["tour_assemblies", "city_tour_assemblies", "metro_area_tour_assemblies"]
    block = stale_queue_entries()
    for table in claimed:
        assert f'"{table}"' in block


def test_an_enhancement_is_taken_back_too():
    # Fifteen photos sat in 'processing' after the restart of 2026-12-29, and a
    # community's run waits for its photos. The claim has to write the clock the
    # reclaim reads, or nothing would ever be old enough.
    src = WORKER.read_text()
    claim = src[src.index("def claim_enhance_job"): src.index("def process_enhance_job")]
    assert '"enhanced_status": "processing", "enhanced_at": _now_iso()' in claim
    reclaim = src[src.index("def reclaim_stale_jobs"): src.index("CPU_ONLY =")]
    assert "for table in ENHANCE_TABLES" in reclaim
    # Five claimed by older code had no clock at all, and were never taken back.
    assert 'enhanced_at.is.null,enhanced_at.lt."{cutoff}"' in reclaim


def test_generated_videos_is_excluded():
    # It has no updated_at — creation is its only clock — so "stuck for 30
    # minutes" cannot be asked of it without a schema change.
    assert '"generated_videos"' not in stale_queue_entries()


def test_the_window_is_generous_enough_for_a_real_render():
    src = WORKER.read_text()
    m = re.search(r"STALE_PROCESSING_SEC = (\d+) \* (\d+)", src)
    assert m, "STALE_PROCESSING_SEC not found"
    seconds = int(m.group(1)) * int(m.group(2))
    # A DepthFlow clip takes minutes, not tens of minutes. Anything under ~10
    # would start reclaiming jobs that are simply still working.
    assert seconds >= 10 * 60
