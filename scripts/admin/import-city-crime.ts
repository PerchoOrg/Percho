/**
 * Reads each city's violent-crime rate for the last full year from the FBI's
 * Crime Data Explorer and writes `apps/web/lib/cities/city-crime.json` for the
 * city page's Safety tile (phase385).
 *
 * The owner's ruling, 2026-11-24, after two earlier ones that kept crime off
 * the page: "只看暴力犯罪 只定性 上链接 不显示具体数量" — violent crime only,
 * said in words against Georgia's rate, with a link to the source, and no
 * count on the page. On 2026-12-28 he took the last part back (phase1398): the
 * figure itself, for each 100,000 residents, with the state's and the
 * country's beside it, on every city that has one — and no word of Percho's
 * for whether it is high or low. `apps/web/lib/cities/links.ts` sends both.
 *
 * One figure per city, from the city's own police department. A city without
 * one (Buford and Sugar Hill are policed by their county) or whose department
 * does not report in this format (Cumming) gets no entry, and its page no
 * crime row — a county's figure is not the city's. Never per community.
 *
 *   pnpm --filter @percho/web city:crime
 *
 * Free. `DATA_GOV_API_KEY` (api.data.gov) is optional: without it the public
 * DEMO_KEY is used, which allows ten requests an hour. A refused request
 * waits a quarter of an hour and is asked again, so the cities below take
 * about four hours on the public key; what is in the file already for the
 * year is kept and not asked for again.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, '../../apps/web/lib/cities/city-crime.json');
const API = 'https://api.usa.gov/crime/fbi/cde/summarized/agency';
const STATE = 'Georgia';

/**
 * Each city's own police department, by its FBI identifier (ORI): the cities
 * on show that have one and 10,000 residents or more at the 2020 census
 * (owner 2026-12-28: no figure for a smaller city — Lithonia's rate, 2,662
 * people, moves by a tenth with one report). Left out for that: Ball Ground, Ellijay, Flowery Branch, Hoschton, Jasper, Lithonia, Stone Mountain; Cumming, whose page has no population
 * figure. Policed by their county, with no department in the FBI's list:
 * Buford, Dacula, Dahlonega, Dawsonville, Grayson, Mableton, Peachtree
 * Corners, Sugar Hill, Tucker.
 */
const AGENCIES: Record<string, string> = {
  'acworth-ga': 'GA0330500',
  'alpharetta-ga': 'GA0600400',
  'atlanta-ga': 'GAAPD0000',
  'braselton-ga': 'GA0780600',
  'brookhaven-ga': 'GA0447200',
  'calhoun-ga': 'GA0640100',
  'canton-ga': 'GA0280100',
  'cartersville-ga': 'GA0080100',
  'conyers-ga': 'GA1220100',
  'covington-ga': 'GA1070100',
  'dallas-ga': 'GA1100100',
  'decatur-ga': 'GA0440100',
  'douglasville-ga': 'GA0480100',
  'duluth-ga': 'GA0670500',
  'fairburn-ga': 'GA0600700',
  'gainesville-ga': 'GA0690100',
  'jefferson-ga': 'GA0780200',
  'johns-creek-ga': 'GA0605800',
  'kennesaw-ga': 'GA0330600',
  'lawrenceville-ga': 'GA0670300',
  'lilburn-ga': 'GA0670600',
  'loganville-ga': 'GA1470200',
  'marietta-ga': 'GA0330300',
  'mcdonough-ga': 'GA0750100',
  'milton-ga': 'GA0605700',
  'monroe-ga': 'GA1470100',
  'norcross-ga': 'GA0670700',
  'powder-springs-ga': 'GA0330800',
  'rome-ga': 'GA0570200',
  'roswell-ga': 'GA0600500',
  'sandy-springs-ga': 'GA0605600',
  'smyrna-ga': 'GA0330400',
  'snellville-ga': 'GA0670800',
  'stockbridge-ga': 'GA0750200',
  'suwanee-ga': 'GA0670900',
  'villa-rica-ga': 'GA0220200',
  'winder-ga': 'GA0070100',
  'woodstock-ga': 'GA0280500',
};

type Monthly = Record<string, number | null>;

async function main() {
  const envPath = new URL('../../.env.local', import.meta.url);
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
  const key = process.env.DATA_GOV_API_KEY ?? 'DEMO_KEY';
  const year = Number(process.argv[2]) || new Date().getUTCFullYear() - 1;
  type Figure = {
    agency: string;
    year: number;
    violentPer100k: number;
    statePer100k: number;
    usPer100k?: number;
  };
  const kept = existsSync(FILE)
    ? ((JSON.parse(readFileSync(FILE, 'utf8')) as { cities?: Record<string, Figure> }).cities ?? {})
    : {};
  const cities: Record<string, Figure> = {};
  for (const [slug, ori] of Object.entries(AGENCIES).sort(([a], [b]) => a.localeCompare(b))) {
    const had = kept[slug];
    if (had?.year === year && had.usPer100k) {
      cities[slug] = had;
      continue;
    }
    let res = await fetch(
      `${API}/${ori}/violent-crime?from=01-${year}&to=12-${year}&API_KEY=${key}`,
    );
    while (res.status === 429) {
      console.log('  the hour’s requests are spent: waiting 15 minutes');
      await new Promise((r) => setTimeout(r, 15 * 60_000));
      res = await fetch(`${API}/${ori}/violent-crime?from=01-${year}&to=12-${year}&API_KEY=${key}`);
    }
    if (!res.ok) throw new Error(`FBI ${res.status} for ${slug}`);
    const body = (await res.json()) as { offenses?: { rates?: Record<string, Monthly> } };
    const rates = body.offenses?.rates ?? {};
    const yearOf = (name: string | undefined) => {
      const months = Object.values((name && rates[name]) || {});
      // A year with a month missing is not a year's rate.
      return months.length === 12 && months.every((v) => typeof v === 'number')
        ? Math.round(months.reduce<number>((sum, v) => sum + (v ?? 0), 0))
        : null;
    };
    const own = Object.keys(rates).find(
      (k) => k.endsWith(' Offenses') && !k.startsWith(STATE) && !k.startsWith('United States'),
    );
    const city = yearOf(own);
    const state = yearOf(`${STATE} Offenses`);
    const us = yearOf('United States Offenses');
    if (!own || city === null || state === null) {
      console.warn(`  ${slug}: no full year of figures — left out`);
      continue;
    }
    cities[slug] = {
      agency: own.replace(/ Offenses$/, ''),
      year,
      violentPer100k: city,
      statePer100k: state,
      ...(us !== null ? { usPer100k: us } : {}),
    };
    console.log(`  ${slug}: ${city} per 100k (${STATE} ${state}) — ${cities[slug]?.agency}`);
  }
  writeFileSync(
    FILE,
    `${JSON.stringify({ asOf: new Date().toISOString().slice(0, 10), against: STATE, cities }, null, 2)}\n`,
  );
  console.log(`Wrote ${Object.keys(cities).length} cities to ${FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
