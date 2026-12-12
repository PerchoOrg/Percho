"""Map pins painted out of the enhanced file (phase963.2).

Woodstock's film showed two aerials with a map pin drawn over them; the owner:
「以后检测到针 就用同样的方法修复」. The tagger stores the boxes, the enhance
job hands them to `unpin.py`. These pin down which boxes reach it.
"""

import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "render-worker"))

import worker  # noqa: E402

ROW = {
    "storage_path": "poi/x/a.jpg",
    "ai_tags": {"pins": [[692, 427, 829, 489]]},
}


def test_pins_on_the_original_reach_unpin():
    assert worker.pins_to_remove(ROW, "poi/x/a.jpg") == [[692, 427, 829, 489]]


def test_a_reframed_source_keeps_its_pins():
    assert worker.pins_to_remove(ROW, "outpainted/poi/x/a.jpg") == []


def test_no_pins_or_none_tagged():
    assert worker.pins_to_remove({**ROW, "ai_tags": {"pins": []}}, "poi/x/a.jpg") == []
    assert worker.pins_to_remove({**ROW, "ai_tags": None}, "poi/x/a.jpg") == []
    assert worker.pins_to_remove({"storage_path": "poi/x/a.jpg"}, "poi/x/a.jpg") == []


def test_without_lama_the_photo_is_kept_with_a_reason(monkeypatch):
    monkeypatch.setattr(worker, "LAMA_PYTHON", "/nowhere/python3")
    removed, error = worker.unpin_files([(Path("/tmp/a.jpg"), [[1, 1, 20, 20]])])
    assert removed == [0]
    assert error and "no LaMa python" in error
