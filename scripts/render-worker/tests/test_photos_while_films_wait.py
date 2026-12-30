"""Photographs are enlarged while films wait.

Films came first whatever waited, so with eight always being cut all six
general workers cut films: fifteen minutes enlarged 38 photographs of a
thousand, and no new board could be made until the films ran out (2026-12-30).
"""

import pytest

import worker


@pytest.fixture
def mac(monkeypatch):
    """What waits, what is in hand, and what each worker takes."""
    state = {"films": 0, "photos": 0, "in_hand": 0}

    def get(table, params):
        assert params["enhanced_status"] == "eq.processing"
        return [{"id": str(n)} for n in range(state["in_hand"])] if table == "poi_photos" else []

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
        lambda table, rows: state.update(in_hand=state["in_hand"] + 1),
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
    mac.update(films=0, photos=1000, in_hand=0)
    assert six_workers(mac) == (0, 6)


def test_nothing_waiting_is_nothing_taken(mac):
    assert worker.take_one(photos_first=True) is False
    assert worker.take_one(photos_first=False) is False
