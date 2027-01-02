#!/bin/zsh
# The Mac's own drive times (phase1682): the roads of the states Percho's
# places are in, from Geofabrik's OpenStreetMap extracts, made ready for OSRM.
# Free; the map is © OpenStreetMap contributors (ODbL), and every page that
# shows a drive names it.
#
#   scripts/osrm/build.sh [--fresh]     about a quarter of an hour
#
# Everything lives in ~/Workspace/Percho-pipeline/osrm (some 8 GB), nothing in
# the repo. `--fresh` fetches the map again; roads change slowly, so once or
# twice a year is enough. Afterwards:
#
#   launchctl kickstart -k gui/$(id -u)/com.percho.osrm
#
# and `lib/communities/osrm.ts` finds it at 127.0.0.1:5055.
set -e
here="${0:a:h}"
home=~/Workspace/Percho-pipeline/osrm
states=(georgia alabama south-carolina tennessee washington)
mkdir -p $home/{data,map,app}
cd $home

[ -d venv ] || { python3 -m venv venv && venv/bin/pip install -q osmium }
B=app/node_modules/@project-osrm/osrm
BIN=$B/lib/binding_napi_v8
[ -x $BIN/osrm-routed ] || (cd app && npm init -y >/dev/null && npm install @project-osrm/osrm@26.10.0)

for s in $states; do
  if [ "$1" = --fresh ] || [ ! -s data/$s.osm.pbf ]; then
    curl -fsSL -o data/$s.part https://download.geofabrik.de/north-america/us/$s-latest.osm.pbf
    mv data/$s.part data/$s.osm.pbf
    rm -f data/$s.roads.osm.pbf
  fi
done
for s in $states; do
  [ -s data/$s.roads.osm.pbf ] || venv/bin/python $here/roads.py data/$s.osm.pbf data/$s.roads.osm.pbf &
done
wait
venv/bin/python $here/join.py map/roads.osm.pbf data/*.roads.osm.pbf
$BIN/osrm-extract -t 8 -p $B/profiles/car.lua map/roads.osm.pbf
$BIN/osrm-partition -t 8 map/roads.osrm
$BIN/osrm-customize -t 8 map/roads.osrm
rm map/roads.osm.pbf
echo "ready: $home/map"
