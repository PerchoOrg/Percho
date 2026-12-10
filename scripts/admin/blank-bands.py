"""
How much of a photo is a blank band — a blown-out sky, a black edge — for the
city film's opening and closing shots (phase868).

Milton's second cut opened on a dusk aerial whose top third was a white sky:
cropped to 9:16 the film began on a white block. A band is the rows from the
top (or the bottom) that are flat — almost no change across the row — and
near white or near black.

Reads JSON lines {"id": ..., "url": ...} on stdin, prints JSON lines
{"id": ..., "blank": <0..1, the larger of the top and bottom band>} — or
{"id": ..., "error": ...}.

Run with the render worker's Python, which has Pillow:
  .venv-render/bin/python scripts/admin/blank-bands.py < photos.jsonl
"""
import io
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageStat

#: A row this flat (standard deviation of its grey levels) is featureless.
FLAT = 8.0
#: ... and this bright, or this dark, is a blank.
BRIGHT, DARK = 225.0, 25.0


def blank_fraction(img: Image.Image) -> float:
    g = img.convert("L")
    w = 96
    g = g.resize((w, max(1, round(g.height * w / g.width))))
    rows = []
    for y in range(g.height):
        st = ImageStat.Stat(g.crop((0, y, w, y + 1)))
        mean, std = st.mean[0], st.stddev[0]
        rows.append(std < FLAT and (mean > BRIGHT or mean < DARK))

    def run(seq):
        n = 0
        for blank in seq:
            if not blank:
                break
            n += 1
        return n

    return max(run(rows), run(reversed(rows))) / len(rows)


def work(item):
    try:
        data = urllib.request.urlopen(item["url"], timeout=60).read()
        img = Image.open(io.BytesIO(data))
        img.load()
        return {"id": item["id"], "blank": round(blank_fraction(img), 3)}
    except Exception as e:  # one bad file is not the step's failure
        return {"id": item["id"], "error": str(e)[:200]}


items = [json.loads(line) for line in sys.stdin if line.strip()]
with ThreadPoolExecutor(12) as pool:
    for out in pool.map(work, items):
        print(json.dumps(out), flush=True)
