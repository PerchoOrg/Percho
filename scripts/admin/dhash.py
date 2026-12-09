"""
Picture fingerprints for the `fingerprint` step (phase859).

Reads JSON lines {"id": ..., "url": ...} on stdin, prints JSON lines
{"id": ..., "dhash": "<16 hex>"} — or {"id": ..., "error": ...} — on stdout.
A 64-bit difference hash: the picture shrunk to 9x8 grey, one bit for each
pixel brighter than its right neighbour. Copies of one picture (re-encoded,
resized, slightly cropped) land within a few bits; different pictures far
apart — measured on Roswell's 513 photos: copies 0-7, the closest two
different photos 12 (phase857).

Run with the render worker's Python, which has Pillow:
  .venv-render/bin/python scripts/admin/dhash.py < photos.jsonl
"""
import io
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image


def dhash(img: Image.Image) -> str:
    g = img.convert("L").resize((9, 8), Image.LANCZOS)
    px = g.load()
    bits = 0
    for y in range(8):
        for x in range(8):
            bits = (bits << 1) | (1 if px[x, y] > px[x + 1, y] else 0)
    return f"{bits:016x}"


def work(item):
    try:
        data = urllib.request.urlopen(item["url"], timeout=60).read()
        img = Image.open(io.BytesIO(data))
        img.load()
        return {"id": item["id"], "dhash": dhash(img)}
    except Exception as e:  # one bad file is not the step's failure
        return {"id": item["id"], "error": str(e)[:200]}


items = [json.loads(line) for line in sys.stdin if line.strip()]
with ThreadPoolExecutor(12) as pool:
    for out in pool.map(work, items):
        print(json.dumps(out), flush=True)
