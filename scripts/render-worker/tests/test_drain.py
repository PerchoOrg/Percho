"""A worker asked to restart "when free" ends between jobs, and only then.

Read off the source like `test_reclaim_config`: importing `worker` needs a live
Supabase config. What is pinned is that both loops look before they claim
anything — a check after a claim would drop the job it had just taken.
"""

import os
import re
import time
from pathlib import Path

WORKER = Path(__file__).resolve().parents[1] / "worker.py"
SRC = WORKER.read_text()


def drain_module(tmp_path):
    """`drain_asked` and what it reads, run on their own."""
    start = SRC.index("DRAIN_FILE = ")
    end = SRC.index("PHOTO_BUCKET", start)
    scope = {"Path": Path, "time": time}
    exec(SRC[start:end], scope)  # noqa: S102 — our own source
    scope["DRAIN_FILE"] = tmp_path / "render-drain"
    return scope


def test_asked_only_by_a_file_newer_than_the_start(tmp_path):
    scope = drain_module(tmp_path)
    assert scope["drain_asked"]() is False, "no file: nobody asked"
    scope["DRAIN_FILE"].write_text("x")
    os.utime(scope["DRAIN_FILE"], (scope["BOOTED_AT"] - 60,) * 2)
    assert scope["drain_asked"]() is False, "asked of the process before this one"
    os.utime(scope["DRAIN_FILE"], (scope["BOOTED_AT"] + 60,) * 2)
    assert scope["drain_asked"]() is True


def test_both_loops_look_before_they_claim():
    assert not re.search(r"^    while True:$", SRC[SRC.index("def cpu_only_loop"):], re.M)
    assert SRC[SRC.index("def cpu_only_loop"):].count("while not drain_asked():") == 2
