"""Several road files as one, each point and road once.

    venv/bin/python join.py data/roads.osm.pbf data/georgia.roads.osm.pbf …
"""
import sys
import osmium
out, *parts = sys.argv[1:]
m = osmium.MergeInputReader()
for p in parts: m.add_file(p)
with osmium.SimpleWriter(out, overwrite=True) as w:
    m.apply(w, simplify=True)
