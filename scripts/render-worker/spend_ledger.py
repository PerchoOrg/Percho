"""One line for each paid call the render worker makes (phase1311).

Three of the worker's paid calls were in no record: the picture extended to
the film's shape (`worker.py`, Gemini's image model), an agent's line in their
replicated voice (`spotlight.py`) and the talking portrait (`portrait.py`, by
OpenRouter). The voice is a voice request and goes where the others do —
`tts-ledger.jsonl`, by `note_tts_request`. The other two are written here, in
the shape `recordGemini` writes on the web's side (`apps/web/lib/ai/gemini.ts`):

    {"at": …, "label": …, "model": …, "ok": …, "cost"?: …, "input"?: …, …}

`gemini-ledger.jsonl` is the file the Dashboard's Spend card adds up
(`apps/web/lib/spend/ledgers.ts`): a line with tokens and no cost is priced
there from `GEMINI_PRICE`, and counted as unpriced while its model has no
price in that table. `openrouter-ledger.jsonl` is the portrait's own: what
OpenRouter says the clip cost is on the line.

Never raises: a line that cannot be written costs the record one, never the
film. The nine workers append to one file, a short line each.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

LEDGER_DIR = Path.home() / ".config" / "percho"
GEMINI_LEDGER = LEDGER_DIR / "gemini-ledger.jsonl"
OPENROUTER_LEDGER = LEDGER_DIR / "openrouter-ledger.jsonl"


def gemini_usage(payload: Any) -> dict[str, int]:
    """Tokens from an answer's `usageMetadata`, named as `geminiUsage` names them."""
    u = payload.get("usageMetadata") if isinstance(payload, dict) else None
    u = u if isinstance(u, dict) else {}

    def n(key: str) -> int:
        v = u.get(key)
        return int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0

    return {
        "input": n("promptTokenCount"),
        "output": n("candidatesTokenCount"),
        "thinking": n("thoughtsTokenCount"),
    }


def spend_line(
    label: str,
    model: str,
    ok: bool,
    cost: float | None = None,
    usage: dict[str, int] | None = None,
    error: str | None = None,
) -> dict[str, Any]:
    """The line, as a dict. PURE but for the clock."""
    row: dict[str, Any] = {
        "at": datetime.now(timezone.utc).isoformat(),
        "label": label,
        "model": model,
        "ok": bool(ok),
    }
    if isinstance(cost, (int, float)) and not isinstance(cost, bool):
        row["cost"] = round(float(cost), 5)
    if usage:
        row.update(usage)
    if error:
        row["error"] = str(error)[:200]
    return row


def note_spend(
    ledger: Path,
    label: str,
    model: str,
    ok: bool,
    cost: float | None = None,
    usage: dict[str, int] | None = None,
    error: str | None = None,
) -> None:
    """Append the line to `ledger`. Never raises."""
    try:
        row = spend_line(label, model, ok, cost, usage, error)
        ledger.parent.mkdir(parents=True, exist_ok=True)
        with ledger.open("a") as f:
            f.write(json.dumps(row) + "\n")
    except Exception:  # noqa: BLE001 — the record never costs the film
        pass
