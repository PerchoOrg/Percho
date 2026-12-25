"""Each paid call the worker makes writes one line (phase1311).

The picture extended to the film's shape, an agent's line in their replicated
voice and the talking portrait were in no record. What is held here is the
line's shape — the Dashboard's Spend card and "Voices today" read these files
(`apps/web/lib/spend/ledgers.ts`, `lib/worker-hub/watched.ts`) — and that a
line which cannot be written never costs the film. No test makes a network
call: `requests` is stood in for.
"""

import json
import sys
from datetime import datetime
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

import portrait  # noqa: E402
import spend_ledger  # noqa: E402
import spotlight  # noqa: E402


def lines(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines()]


class Answer:
    def __init__(self, status: int = 200, payload: dict | None = None, text: str = "") -> None:
        self.status_code = status
        self._payload = payload or {}
        self.text = text
        self.ok = status < 400

    def json(self) -> dict:
        return self._payload

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


# ── the line ─────────────────────────────────────────────────────────────────


def test_a_line_is_the_shape_the_spend_card_reads(tmp_path: Path) -> None:
    ledger = tmp_path / "deep" / "gemini-ledger.jsonl"
    spend_ledger.note_spend(
        ledger, "outpaint", "gemini-3.1-flash-image", True,
        usage={"input": 300, "output": 1290, "thinking": 0},
    )
    (row,) = lines(ledger)
    assert set(row) == {"at", "label", "model", "ok", "input", "output", "thinking"}
    assert row["label"] == "outpaint" and row["model"] == "gemini-3.1-flash-image"
    assert row["ok"] is True and row["output"] == 1290
    # An instant with its zone, as `new Date().toISOString()` is one.
    assert datetime.fromisoformat(row["at"]).tzinfo is not None


def test_cost_is_on_the_line_only_where_it_is_known(tmp_path: Path) -> None:
    ledger = tmp_path / "openrouter-ledger.jsonl"
    spend_ledger.note_spend(ledger, "portrait", "m", True, 0.4212345)
    spend_ledger.note_spend(ledger, "portrait", "m", True, None)
    spend_ledger.note_spend(ledger, "portrait", "m", False, error="x" * 500)
    known, unknown, failed = lines(ledger)
    assert known["cost"] == 0.42123
    assert "cost" not in unknown
    assert failed["ok"] is False and len(failed["error"]) == 200 and "cost" not in failed


def test_a_line_that_cannot_be_written_never_raises(tmp_path: Path) -> None:
    a_file = tmp_path / "file"
    a_file.write_text("")
    # Its folder is a file: nothing can be made under it.
    spend_ledger.note_spend(a_file / "ledger.jsonl", "outpaint", "m", True)
    # A cost that is no number, a usage that is no dict of numbers.
    spend_ledger.note_spend(tmp_path / "l.jsonl", "outpaint", "m", True, cost="much")  # type: ignore[arg-type]
    assert "cost" not in lines(tmp_path / "l.jsonl")[0]


def test_tokens_are_named_as_the_web_names_them() -> None:
    usage = spend_ledger.gemini_usage(
        {"usageMetadata": {"promptTokenCount": 12, "candidatesTokenCount": 1290, "thoughtsTokenCount": 3}}
    )
    assert usage == {"input": 12, "output": 1290, "thinking": 3}
    assert spend_ledger.gemini_usage({}) == {"input": 0, "output": 0, "thinking": 0}
    assert spend_ledger.gemini_usage(None) == {"input": 0, "output": 0, "thinking": 0}


# ── the replicated voice ─────────────────────────────────────────────────────


def test_a_replicated_voice_request_is_one_line_in_the_voices_record(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ledger = tmp_path / "tts-ledger.jsonl"
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(spotlight.requests, "post", lambda *a, **k: Answer(500, text="no"))
    assert spotlight.tts_replicated("A line.", "voice-1", tmp_path / "a.wav", ledger=ledger) is False
    (row,) = lines(ledger)
    assert set(row) == {"at", "model", "status"}
    assert row["model"] == spotlight.REPLICATED_TTS_MODEL and row["status"] == 500


def test_a_spent_day_of_the_replicated_voice_is_said(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ledger = tmp_path / "tts-ledger.jsonl"
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(
        spotlight.requests, "post",
        lambda *a, **k: Answer(429, text="GenerateRequestsPerDayPerProjectPerModel"),
    )
    assert spotlight.tts_replicated("A line.", "voice-1", tmp_path / "a.wav", ledger=ledger) is False
    assert lines(ledger)[0]["spent"] is True


def test_a_request_with_no_answer_is_a_line_too(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ledger = tmp_path / "tts-ledger.jsonl"
    monkeypatch.setenv("GEMINI_API_KEY", "test")

    def no_answer(*a: object, **k: object) -> Answer:
        raise TimeoutError("no answer")

    monkeypatch.setattr(spotlight.requests, "post", no_answer)
    assert spotlight.tts_replicated("A line.", "voice-1", tmp_path / "a.wav", ledger=ledger) is False
    assert lines(ledger)[0]["status"] == 0


def test_with_no_ledger_named_nothing_is_written(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(spotlight.requests, "post", lambda *a, **k: Answer(500))
    assert spotlight.tts_replicated("A line.", "voice-1", tmp_path / "a.wav") is False
    assert list(tmp_path.iterdir()) == []


# ── the talking portrait ─────────────────────────────────────────────────────


def test_a_portrait_is_one_line_with_what_openrouter_says_it_cost(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ledger = tmp_path / "openrouter-ledger.jsonl"
    out = tmp_path / "portrait.mp4"
    monkeypatch.setattr(portrait, "_talking_portrait", lambda *a: (out, 0.84))
    assert portrait.talking_portrait("photo", "audio", out, "key", ledger=ledger) == (out, 0.84)
    (row,) = lines(ledger)
    assert set(row) == {"at", "label", "model", "ok", "cost"}
    assert row == {**row, "label": "portrait", "model": portrait.MODEL, "ok": True, "cost": 0.84}


def test_a_portrait_that_fails_is_a_line_and_still_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ledger = tmp_path / "openrouter-ledger.jsonl"

    def refused(*a: object) -> tuple[Path, float | None]:
        raise RuntimeError("portrait submit 402: no credit")

    monkeypatch.setattr(portrait, "_talking_portrait", refused)
    with pytest.raises(RuntimeError, match="402"):
        portrait.talking_portrait("photo", "audio", tmp_path / "p.mp4", "key", ledger=ledger)
    (row,) = lines(ledger)
    assert row["ok"] is False and "402" in row["error"] and "cost" not in row


# ── the picture extended to the film's shape ─────────────────────────────────


def test_the_worker_writes_a_line_at_each_way_out_of_the_outpaint_call() -> None:
    """The call sits in a long function of downloads and uploads; what is held
    is that all three ways out of the request are on the record."""
    source = (REPO / "scripts" / "render-worker" / "worker.py").read_text()
    at = source.index("{OUTPAINT_MODEL}:generateContent")
    after = source[at : at + 2000]
    assert after.count('note_spend(spend_ledger.GEMINI_LEDGER, "outpaint", OUTPAINT_MODEL, False') == 2
    assert after.count('note_spend(spend_ledger.GEMINI_LEDGER, "outpaint", OUTPAINT_MODEL, True') == 1
    assert spend_ledger.GEMINI_LEDGER.name == "gemini-ledger.jsonl"
