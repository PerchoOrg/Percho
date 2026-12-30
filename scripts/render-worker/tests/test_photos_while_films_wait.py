"""Photographs are enlarged while films wait.

Films came first whatever waited, so with eight always being cut all six
general workers cut films: fifteen minutes enlarged 38 photographs of a
thousand, and no new board could be made until the films ran out (2026-12-30).
"""

from datetime import datetime, timedelta, timezone

import pytest

import worker


@pytest.fixture
def mac(monkeypatch):
    """What waits, when each photograph in hand was taken, what each worker takes."""
    state = {"films": 0, "photos": 0, "in_hand": []}

    def get(table, params):
        assert params["enhanced_status"] == "eq.processing"
        since = params["enhanced_at"].removeprefix("gte.")
        # The database's own reading: no clock is not "since".
        found = [{"id": "x"} for at in state["in_hand"] if at and at >= since]
        return found if table == "poi_photos" else []

    def claim(kind):
        def take(*_):
            if state[kind] == 0:
                return None
            state[kind] -= 1
            return ("poi_photos", [kind]) if kind == "photos" else {"id": kind}
        return take

    monkeypatch.setattr(worker, "sb_get", get)
    monkeypatch.setattr(worker, "claim_assembly", lambda: None)
    monkeypatch.setattr(worker, "claim_photo_clip", claim("films"))
    monkeypatch.setattr(worker, "claim_outpaint_job", lambda: None)
    monkeypatch.setattr(worker, "claim_enhance_job", claim("photos"))
    monkeypatch.setattr(worker, "process_photo_clip", lambda row: None)
    # A photograph stays in hand: the next worker to look finds it so.
    monkeypatch.setattr(
        worker, "process_enhance_job",
        lambda table, rows: state["in_hand"].append(worker._now_iso()),
    )
    return state


def six_workers(state):
    """Six free workers, one after another."""
    before = (state["films"], state["photos"])
    for _ in range(6):
        worker.take_one(worker.photos_short_of_hands())
    return before[0] - state["films"], before[1] - state["photos"]


def test_half_the_workers_take_photographs_while_films_wait(mac):
    mac.update(films=40, photos=1000)
    assert six_workers(mac) == (3, 3)


def test_every_worker_does_what_there_is(mac):
    mac.update(films=40, photos=0)
    assert six_workers(mac) == (6, 0)
    mac.update(films=0, photos=1000)
    assert six_workers(mac) == (0, 6)


def test_a_dead_workers_claims_are_no_hands(mac):
    # Five of a day before, taken by code that wrote no clock, and three of
    # workers killed half an hour ago.
    killed = (datetime.now(timezone.utc) - timedelta(minutes=29)).isoformat()
    mac.update(films=40, photos=1000, in_hand=[None] * 5 + [killed] * 3)
    assert six_workers(mac) == (3, 3)


def test_nothing_waiting_is_nothing_taken(mac):
    assert worker.take_one(photos_first=True) is False
    assert worker.take_one(photos_first=False) is False
