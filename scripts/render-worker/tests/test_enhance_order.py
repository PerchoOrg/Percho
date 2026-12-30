"""The enhance queue is worked place by place.

A photo's id is random. Taken in that order, the photos of forty places were
enlarged as one heap, and the first place was ready when the last one was: no
board to review and no film to render for an hour, then all of them at once
(2026-12-30). A place's photos are described together, so the time they were
described keeps them together.
"""

import random

import worker


def test_a_place_is_finished_before_the_next_one_is_begun(monkeypatch):
    # Three places, described one after the other; ids as random as they are.
    ids = [f"{n:04d}" for n in range(30)]
    random.Random(7).shuffle(ids)
    queue = [
        {"id": ids[k], "storage_path": f"{place}/{k}.jpg", "tagged_at": f"2026-12-30T05:{place:02d}:{k % 10:02d}Z",
         "place": place, "enhanced_status": "queued"}
        for k, place in enumerate([1] * 10 + [2] * 10 + [3] * 10)
    ]
    random.Random(3).shuffle(queue)

    def get(table, params):
        if table != "poi_photos":
            return []
        keys = [k.split(".")[0] for k in params["order"].split(",")]
        waiting = [r for r in queue if r["enhanced_status"] == "queued"]
        return sorted(waiting, key=lambda r: tuple(r[k] for k in keys))[: int(params["limit"])]

    def patch(table, params, body):
        row = next(r for r in queue if params["id"] == f"eq.{r['id']}")
        row.update(body)
        return [row]

    monkeypatch.setattr(worker, "sb_get", get)
    monkeypatch.setattr(worker, "sb_patch", patch)
    taken = []
    while (job := worker.claim_enhance_job()) is not None:
        taken += [r["place"] for r in job[1]]
    assert taken == [1] * 10 + [2] * 10 + [3] * 10
