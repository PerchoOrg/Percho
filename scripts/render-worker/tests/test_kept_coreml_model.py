"""One compiled CoreML model is kept and shared, and a photo never fails for it.

2026-12-29: every photo wrote its own 64 MB copy, the disk filled, and eighteen
photos failed with "Saving the CoreML model failed".
"""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from enhance import with_kept_model  # noqa: E402


def maker(calls, fails=()):
    """Stands in for onnxruntime: writes a model where it is told to keep one."""

    def make(cache):
        calls.append(cache)
        if len(calls) in fails:
            raise RuntimeError("no space")
        if cache:
            (cache / "model").write_text("whole")
        return f"session {len(calls)}"

    return make


def test_the_first_compiles_and_the_next_opens_what_is_there(tmp_path):
    cache, calls = tmp_path / "coreml" / "net", []
    make = maker(calls)
    assert with_kept_model(cache, make) == "session 1"
    assert (cache / "ready").exists()
    assert with_kept_model(cache, make) == "session 2"
    assert calls == [cache, cache]


def test_a_compile_that_died_half_way_is_made_again(tmp_path):
    cache = tmp_path / "net"
    cache.mkdir()
    (cache / "half").write_text("ha")  # no `ready`: its process was killed
    with_kept_model(cache, maker([]))
    assert not (cache / "half").exists()
    assert (cache / "ready").exists()


def test_a_kept_model_that_cannot_be_used_costs_no_photo(tmp_path):
    cache, calls = tmp_path / "net", []
    with_kept_model(cache, maker([]))
    # The kept copy will not open: this photo compiles its own, and the next
    # process makes the copy again.
    assert with_kept_model(cache, maker(calls, fails=(1,))) == "session 2"
    assert calls == [cache, None]
    assert not (cache / "ready").exists()


def test_a_full_disk_falls_back_to_a_run_without_the_copy(tmp_path):
    calls = []
    assert with_kept_model(tmp_path / "net", maker(calls, fails=(1,))) == "session 2"
    assert calls[-1] is None


def test_a_net_that_cannot_run_at_all_still_says_so(tmp_path):
    with pytest.raises(RuntimeError):
        with_kept_model(tmp_path / "net", maker([], fails=(1, 2)))
