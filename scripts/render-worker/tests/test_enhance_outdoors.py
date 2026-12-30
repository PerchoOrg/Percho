"""A picture taken out of doors is not given the interiors' white balance.

`_looks_indoor` takes a picture with no blue sky up top for a room. A view from
the air, a trail in a wood and a grey day have none either, and their roads,
roofs and boardwalks came out lilac (2026-12-30: one in ten of the pictures on
show). The tagger has looked at every photo of a place before it is enlarged;
where it says outdoors, the guess is not asked.
"""

import json

import enhance
import numpy as np
import worker


def test_the_taggers_word_for_a_picture_taken_out_of_doors():
    for kind in ("aerial", "landscape", "storefront", "signage"):
        assert worker.taken_outdoors({"ai_tags": {"primary_category": kind}})
    # Either, or nobody has said: the guess is left to `enhance.py`.
    for kind in ("interior", "food", "people", "other", None):
        assert not worker.taken_outdoors({"ai_tags": {"primary_category": kind}})
    assert not worker.taken_outdoors({"ai_tags": None})
    assert not worker.taken_outdoors({})


def test_a_grey_path_in_a_wood_stays_grey():
    wood = np.full((300, 400, 3), (50, 110, 60), np.uint8)
    wood[150:, 150:250] = 150
    grey = wood[200:290, 170:230]
    assert grey.std() == 0

    def lilac(out):
        b, g, r = (float(out[200:290, 170:230, c].mean()) for c in range(3))
        return (r + b) / 2 - g

    kept, said = enhance.enhance(wood, use_sr=False, outdoors=True)
    guessed, taken = enhance.enhance(wood, use_sr=False)
    assert said["indoor"] is False and "indoor_wb" not in said["chain"]
    assert taken["indoor"] is True and lilac(guessed) > 20
    assert lilac(kept) < 8  # the ±2% every picture gets


def test_the_worker_tells_the_enlarger(monkeypatch, tmp_path):
    asked = {}

    class Proc:
        returncode = 0
        stderr = ""

        def __init__(self, n):
            self.stdout = json.dumps([{"width": 10, "height": 10, "chain": ""}] * n)

    def run(cmd, **_):
        spec = json.loads(cmd[cmd.index("--group-json") + 1])
        asked.update(spec)
        for _, dest in spec["pairs"]:
            open(dest, "wb").write(b"x")
        return Proc(len(spec["pairs"]))

    monkeypatch.setattr(worker.subprocess, "run", run)
    monkeypatch.setattr(worker, "storage_download", lambda bucket, path, dest: dest.write_bytes(b"x"))
    monkeypatch.setattr(worker, "storage_upload", lambda *a, **k: None)
    monkeypatch.setattr(worker, "sb_patch", lambda *a, **k: [{}])
    rows = [
        {"id": "a" * 36, "storage_path": "poi/a.jpg", "ai_tags": {"primary_category": "aerial"}},
        {"id": "b" * 36, "storage_path": "poi/b.jpg", "ai_tags": {"primary_category": "interior"}},
        {"id": "c" * 36, "storage_path": "poi/c.jpg", "ai_tags": None},
    ]
    worker.process_enhance_job("poi_photos", rows)
    assert asked["outdoors"] == [True, False, False]
    assert len(asked["pairs"]) == 3
