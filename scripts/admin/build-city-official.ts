/**
 * Reads the public files that speak of every city at once and keeps what a
 * city's page prints of them in `data/city-official.json` (phase1686;
 * `lib/cities/official.ts` says what is made of it). Free and without a key:
 *
 *   · the Census Bureau's population estimates, a figure a year since 2000
 *   · its LEHD Origin-Destination Employment Statistics: the jobs in every
 *     block, added up by the place the block lies in and by its ZIP code
 *   · Georgia's Governor's Office of Student Achievement: who finished high
 *     school in four years, by school and by district
 *   · OpenStreetMap: MARTA's rail stations
 *
 *   pnpm --filter @percho/web city:official
 *
 * Run it when one of them has a new year (estimates in May, graduation in
 * October), with the year's address changed here; then
 * `city:basics --missing` has it for a city made after, and a city made before
 * keeps what it says until it is asked for by name.
 */
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { csvCells } from '../../apps/web/lib/cities/home-values';
import {
  type CityOfficial,
  type Yearly,
  joinYears,
  placeKey,
} from '../../apps/web/lib/cities/official';

const OUT = new URL('./data/city-official.json', import.meta.url);
const STATE = 'GA';
const FIPS = '13';

const PEP = 'https://www2.census.gov/programs-surveys/popest/datasets';
const PEOPLE = [
  { url: `${PEP}/2000-2010/intercensal/cities/sub-est00int.csv`, from: 2000, to: 2009 },
  { url: `${PEP}/2010-2020/intercensal/cities/sub-est2020int.csv`, from: 2010, to: 2019 },
  { url: `${PEP}/2020-2025/cities/totals/sub-est2025.csv`, from: 2020, to: 2025 },
];
const JOBS_YEAR = 2024;
const LODES = 'https://lehd.ces.census.gov/data/lodes/LODES8/ga';
const JOBS = `${LODES}/wac/ga_wac_S000_JT00_${JOBS_YEAR}.csv.gz`;
const BLOCKS = `${LODES}/ga_xwalk.csv.gz`;
const CLASS_OF = 2025;
const GRADUATION =
  'https://download.gosa.ga.gov/2025/Graduation_Rate_2024-25_2026-02-19_00_32_26.csv';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const MARTA = 'nwr["railway"="station"]["network"="MARTA"](33.45,-84.65,34.1,-84.1)';

async function get(url: string, body?: URLSearchParams): Promise<Buffer> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'city-figures/1.0' },
    ...(body ? { method: 'POST', body } : {}),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** A file's rows by the names in its first line. */
function* table(text: string): Generator<(column: string) => string> {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const at = new Map(csvCells(lines[0] ?? '').map((name, i) => [name, i]));
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const cells = csvCells(line);
    yield (column) => {
      const i = at.get(column);
      if (i === undefined) throw new Error(`no column ${column}`);
      return cells[i] ?? '';
    };
  }
}

/** An incorporated place, whole. */
const WHOLE_PLACE = '162';

async function people(): Promise<Record<string, Yearly>> {
  const out = new Map<string, Yearly>();
  for (const { url, from, to } of PEOPLE) {
    const text = (await get(url)).toString('latin1');
    for (const r of table(text)) {
      if (r('SUMLEV') !== WHOLE_PLACE || Number(r('STATE')) !== Number(FIPS)) continue;
      const counts = Array.from({ length: to - from + 1 }, (_, i) =>
        Number(r(`POPESTIMATE${from + i}`)),
      );
      if (counts.some((n) => !(n > 0))) continue;
      const key = placeKey(r('NAME'));
      out.set(key, joinYears(out.get(key), { from, counts }));
    }
  }
  return Object.fromEntries([...out].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Two places can have one name: Mountain Park is a city of 569 people in
 * Fulton County and a census place of 13,000 in Gwinnett, and their jobs were
 * one sum until phase1690. The city has the name, and the place without limits
 * only where no city does.
 */
async function jobs(): Promise<
  Pick<CityOfficial['jobs'], 'zips'> & { places: Record<string, number> }
> {
  const block = new Map<string, { place: string; zip: string }>();
  const named = new Map<string, string>();
  for (const r of table(gunzipSync(await get(BLOCKS)).toString('utf8'))) {
    const name = r('stplcname');
    const place = name && r('stplc') !== '9999999' ? r('stplc') : '';
    if (place) {
      const key = placeKey(name);
      if (!named.has(key) || !/ CDP(?:,| \(|$)/.test(name)) named.set(key, place);
    }
    block.set(r('tabblk2020'), { place, zip: r('zcta') });
  }
  const places = new Map<string, number>();
  const zips = new Map<string, number>();
  for (const r of table(gunzipSync(await get(JOBS)).toString('utf8'))) {
    const at = block.get(r('w_geocode'));
    const count = Number(r('C000'));
    if (at?.place) places.set(at.place, (places.get(at.place) ?? 0) + count);
    if (at && /^\d{5}$/.test(at.zip) && at.zip !== '99999')
      zips.set(at.zip, (zips.get(at.zip) ?? 0) + count);
  }
  return {
    places: Object.fromEntries(
      [...named]
        .flatMap(([key, place]): [string, number][] => {
          const count = places.get(place);
          return count ? [[key, count]] : [];
        })
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
    zips: Object.fromEntries([...zips].sort(([a], [b]) => a.localeCompare(b))),
  };
}

async function graduation(): Promise<CityOfficial['graduation']> {
  const schools: CityOfficial['graduation']['schools'] = {};
  const districts: CityOfficial['graduation']['districts'] = {};
  const state: CityOfficial['graduation']['state'] = {};
  for (const r of table((await get(GRADUATION)).toString('utf8'))) {
    if (r('LABEL_LVL_1_DESC') !== 'Grad Rate -ALL Students') continue;
    const pct = Math.round(Number(r('PROGRAM_PERCENT')) * 10) / 10;
    const pupils = Number(r('TOTAL_COUNT'));
    // "TFS", too few students, is no figure.
    if (!(pct > 0) || !(pupils > 0)) continue;
    const district = `${STATE}-${r('SCHOOL_DSTRCT_CD')}`;
    const level = r('DETAIL_LVL_DESC');
    if (level === 'School') schools[`${district}-${r('INSTN_NUMBER')}`] = { pct, pupils };
    else if (level === 'District')
      districts[district] = { name: r('SCHOOL_DSTRCT_NM'), pct, pupils };
    else state[STATE] = { pct, pupils };
  }
  return { classOf: CLASS_OF, schools, districts, state };
}

async function rail(): Promise<CityOfficial['rail']> {
  const answer = JSON.parse(
    (
      await get(
        OVERPASS,
        new URLSearchParams({ data: `[out:json][timeout:60];${MARTA};out center;` }),
      )
    ).toString('utf8'),
  ) as {
    elements: Array<{
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags: Record<string, string>;
    }>;
  };
  const seen = new Set<string>();
  return answer.elements.flatMap((e) => {
    const name = e.tags.name;
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!name || !lat || !lng || seen.has(name)) return [];
    seen.add(name);
    return [{ system: 'MARTA', name, lat, lng }];
  });
}

async function main() {
  const [byYear, counted, finished, stations] = await Promise.all([
    people(),
    jobs(),
    graduation(),
    rail(),
  ]);
  const file: CityOfficial = {
    asOf: new Date().toISOString().slice(0, 10),
    people: { [STATE]: byYear },
    jobs: { year: JOBS_YEAR, places: { [STATE]: counted.places }, zips: counted.zips },
    graduation: finished,
    rail: stations,
  };
  // A file with a part missing would take it from every page made after.
  const counts = {
    places: Object.keys(byYear).length,
    jobs: Object.keys(counted.places).length,
    zips: Object.keys(counted.zips).length,
    schools: Object.keys(finished.schools).length,
    districts: Object.keys(finished.districts).length,
    stations: stations.length,
  };
  if (Object.values(counts).some((n) => n < 30))
    throw new Error(`too little read: ${JSON.stringify(counts)}`);
  writeFileSync(OUT, `${JSON.stringify(file)}\n`);
  console.log(counts);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
