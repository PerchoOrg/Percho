"""The roads of one Geofabrik extract, with their points and turn rules.

    venv/bin/python roads.py data/georgia.osm.pbf data/georgia.roads.osm.pbf
"""
import sys, time
import osmium
src, out = sys.argv[1:3]
t = time.time()
n = 0
with osmium.BackReferenceWriter(out, ref_src=src, overwrite=True) as w:
    for o in osmium.FileProcessor(src, osmium.osm.WAY | osmium.osm.RELATION).with_filter(
        osmium.filter.TagFilter(('type', 'restriction'), *[('highway', v) for v in (
            'motorway motorway_link trunk trunk_link primary primary_link secondary secondary_link '
            'tertiary tertiary_link unclassified residential living_street service road').split()])):
        w.add(o); n += 1
print(f'{src}: {n} roads and turn rules in {time.time()-t:.0f} s')
