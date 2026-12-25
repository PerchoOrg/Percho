#!/usr/bin/env python3
"""The country's metro areas a film is to be made of (phase1303).

Owner 2026-12-25, of the areas added one by one by hand: 「要cover全国范围」.
The list is the Census Bureau's: its 100 largest metropolitan statistical
areas by population, and the largest of each state none of those reaches, so
every state has one. Written to scripts/admin/data/metro-areas.json, which
`pnpm area:seed` puts into `metro_areas`; nothing here touches the database.

Two public files, no key:

  * the metro population estimates — every area with its code, name and
    counties (rows of LSAD "County or equivalent" under each area);
  * the places gazetteer — the point of each area's first principal city,
    which is the film's centre (`metro_areas.lat/lng`).

    python3 scripts/admin/build-metro-areas.py            # fetch both, write the list
    python3 scripts/admin/build-metro-areas.py --from DIR # read cbsa.csv and gaz.zip in DIR

Run it again when the Bureau publishes a new vintage; the names buyers read
are not here (`apps/web/lib/cities/metro-areas.ts`). No dependencies.
"""

import csv
import io
import json
import os
import re
import sys
import urllib.request
import zipfile

VINTAGE = 2025
CBSA_URL = (
    "https://www2.census.gov/programs-surveys/popest/datasets/"
    f"2020-{VINTAGE}/metro/totals/cbsa-est{VINTAGE}-alldata.csv"
)
GAZ_URL = (
    "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/"
    f"{VINTAGE}_Gazetteer/{VINTAGE}_Gaz_place_national.zip"
)
LARGEST = 100
STATES = (
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH "
    "NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split()

# What the gazetteer calls a place after its name.
KIND = re.compile(
    r"\s+(city and borough|consolidated government|metropolitan government|metro government|"
    r"unified government|urban county|municipality|borough|village|town|city|CDP)$"
)
# A consolidated government's name, as people say the city.
SAID = {
    "Nashville-Davidson": "Nashville",
    "Louisville/Jefferson County": "Louisville",
    "Augusta-Richmond County": "Augusta",
    "Lexington-Fayette": "Lexington",
    "Urban Honolulu": "Honolulu",
    "Boise City": "Boise",
}


def read(source: str, name: str, url: str) -> bytes:
    if source:
        with open(os.path.join(source, name), "rb") as fh:
            return fh.read()
    with urllib.request.urlopen(url, timeout=120) as res:
        return res.read()


def states_of(title: str) -> list[str]:
    """"Chattanooga, TN-GA" -> ["TN", "GA"]."""
    return title.rsplit(", ", 1)[1].split("-")


def first_city(title: str) -> str:
    """The first principal city as the title writes it.

    Cities are joined by a hyphen, or by two when one of the names has a
    hyphen itself ("Nashville-Davidson--Murfreesboro--Franklin").
    """
    cities = title.rsplit(", ", 1)[0]
    return cities.split("--")[0] if "--" in cities else cities.split("-")[0]


def places(raw: bytes) -> dict[str, list[dict]]:
    """Every place by state: its name without its kind, its land and its point."""
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        text = z.read(z.namelist()[0]).decode("latin-1")
    delimiter = "|" if "|" in text.splitlines()[0] else "\t"
    out: dict[str, list[dict]] = {}
    for row in csv.DictReader(io.StringIO(text), delimiter=delimiter):
        row = {k.strip(): (v or "").strip() for k, v in row.items() if k}
        base = KIND.sub("", row["NAME"].replace(" (balance)", ""))
        out.setdefault(row["USPS"], []).append(
            {
                "base": base,
                "land": int(row["ALAND"]),
                "lat": float(row["INTPTLAT"]),
                "lng": float(row["INTPTLONG"]),
            }
        )
    return out


def core_of(title: str, by_state: dict[str, list[dict]]) -> dict:
    """The first principal city's place: by its name, else as the start of a longer one."""
    city = first_city(title)
    for state in states_of(title):
        here = by_state.get(state, [])
        found = [p for p in here if p["base"] == city] or [
            p for p in here if re.match(re.escape(city) + r"[-/ ]", p["base"])
        ]
        if found:
            place = max(found, key=lambda p: p["land"])
            return {
                "core_city": SAID.get(place["base"], place["base"]),
                "core_state": state,
                "lat": round(place["lat"], 5),
                "lng": round(place["lng"], 5),
            }
    raise SystemExit(f"no place named {city!r} for {title!r}: add it to the matching")


def chosen(metros: list[dict]) -> list[dict]:
    """The largest hundred, then the largest of each state they do not reach."""
    out = [dict(m, why="largest") for m in metros[:LARGEST]]
    reached = {s for m in out for s in m["states"]}
    for state in STATES:
        if state in reached:
            continue
        there = next((m for m in metros if state in m["states"]), None)
        if there is None:
            raise SystemExit(f"no metro area in {state}")
        if there["cbsa"] not in {m["cbsa"] for m in out}:
            out.append(dict(there, why="state"))
        reached.update(there["states"])
    return sorted(out, key=lambda m: m["rank"])


def main() -> int:
    source = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else ""
    rows = list(
        csv.DictReader(io.StringIO(read(source, "cbsa.csv", CBSA_URL).decode("latin-1")))
    )
    by_state = places(read(source, "gaz.zip", GAZ_URL))
    counties: dict[str, list[str]] = {}
    for r in rows:
        if r["LSAD"] == "County or equivalent" and r["STCOU"]:
            counties.setdefault(r["CBSA"], []).append(r["STCOU"])
    pop = f"POPESTIMATE{VINTAGE}"
    metros = sorted(
        (r for r in rows if r["LSAD"] == "Metropolitan Statistical Area"),
        key=lambda r: int(r[pop]),
        reverse=True,
    )
    listed = [
        {
            "cbsa": r["CBSA"],
            "census_name": r["NAME"],
            "states": states_of(r["NAME"]),
            "counties": sorted(set(counties.get(r["CBSA"], []))),
            "population": int(r[pop]),
            "rank": i + 1,
        }
        for i, r in enumerate(metros)
    ]
    areas = [dict(m, **core_of(m["census_name"], by_state)) for m in chosen(listed)]
    out = {
        "source": f"U.S. Census Bureau, metropolitan statistical areas, vintage {VINTAGE}",
        "of": len(metros),
        "areas": areas,
    }
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "metro-areas.json")
    with open(path, "w", encoding="utf8") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")
    by_why = {w: sum(1 for a in areas if a["why"] == w) for w in ("largest", "state")}
    print(f"{len(areas)} areas ({by_why['largest']} largest, {by_why['state']} for a state) -> {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
