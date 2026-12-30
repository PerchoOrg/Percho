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
 * One figure a force, by the FBI's identifier for it (ORI), all in
 * `data/police-forces.json` under `ask`: a city's own police department, and
 * since phase1563 a county's force, for the communities no city's police
 * serves (`lib/communities/police.ts`). A city is asked for only with 10,000
 * residents or more at the 2020 census (owner 2026-12-28: no figure for a
 * smaller one — Lithonia's rate, 2,662 people, moves by a tenth with one
 * report); one with no department (Buford, Sugar Hill, Tucker) or whose
 * department does not report in this format (Cumming) has no figure on its
 * page: a county's is never said to be a city's. Never per community.
 *
 *   pnpm --filter @percho/web city:crime
 *
 * Free. `DATA_GOV_API_KEY` (api.data.gov) is optional: without it the public
 * DEMO_KEY is used, which gives ten requests and then names a wait of two
 * hours or more (2026-12-30). Ten are asked at once; what is refused is asked
 * again when the wait is over; what is in the file already for the year is
 * kept and not asked for again.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, '../../apps/web/lib/cities/city-crime.json');
const FORCES = join(here, 'data/police-forces.json');
const API = 'https://api.usa.gov/crime/fbi/cde/summarized/agency';
/** The state the file's figures stand beside; a force elsewhere names its own. */
const STATE = 'Georgia';
const STATES: Record<string, string> = { ga: STATE, wa: 'Washington' };
const AT_ONCE = 10;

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
    against?: string;
  };
  const { ask } = JSON.parse(readFileSync(FORCES, 'utf8')) as {
    ask: Record<string, string>;
  };
  const file = existsSync(FILE)
    ? (JSON.parse(readFileSync(FILE, 'utf8')) as {
        cities?: Record<string, Figure>;
        counties?: Record<string, Figure>;
      })
    : {};
  /** "city:alpharetta-ga", "county:forsyth-ga" → its figure. */
  const got = new Map<string, Figure>();
  for (const [level, kept] of [
    ['city', file.cities],
    ['county', file.counties],
  ] as const)
    for (const [slug, f] of Object.entries(kept ?? {}))
      if (f.year === year && f.usPer100k) got.set(`${level}:${slug}`, f);

  const write = () => {
    const of = (level: string) =>
      Object.fromEntries(
        [...got]
          .filter(([k]) => k.startsWith(`${level}:`))
          .map(([k, f]) => [k.slice(level.length + 1), f] as const)
          .sort(([a], [b]) => a.localeCompare(b)),
      );
    writeFileSync(
      FILE,
      `${JSON.stringify({ asOf: new Date().toISOString().slice(0, 10), against: STATE, cities: of('city'), counties: of('county') }, null, 2)}\n`,
    );
  };

  /** Seconds to wait before it can be asked again; 0 when it answered. */
  const read = async (force: string): Promise<number> => {
    const state = STATES[force.slice(-2)];
    if (!state) throw new Error(`No state for ${force}`);
    const res = await fetch(
      `${API}/${ask[force]}/violent-crime?from=01-${year}&to=12-${year}&API_KEY=${key}`,
    );
    if (res.status === 429) return Number(res.headers.get('retry-after')) || 15 * 60;
    if (!res.ok) throw new Error(`FBI ${res.status} for ${force}`);
    const body = (await res.json()) as {
      offenses?: { rates?: Record<string, Monthly> };
    };
    const rates = body.offenses?.rates ?? {};
    const yearOf = (name: string | undefined) => {
      const months = Object.values((name && rates[name]) || {});
      // A year with a month missing is not a year's rate.
      return months.length === 12 && months.every((v) => typeof v === 'number')
        ? Math.round(months.reduce<number>((sum, v) => sum + (v ?? 0), 0))
        : null;
    };
    const own = Object.keys(rates).find(
      (k) => k.endsWith(' Offenses') && k !== `${state} Offenses` && !k.startsWith('United States'),
    );
    const its = yearOf(own);
    const states = yearOf(`${state} Offenses`);
    const us = yearOf('United States Offenses');
    if (!own || its === null || states === null) {
      console.warn(`  ${force}: no full year of figures — left out`);
      return 0;
    }
    got.set(force, {
      agency: own.replace(/ Offenses$/, ''),
      year,
      violentPer100k: its,
      statePer100k: states,
      ...(us !== null ? { usPer100k: us } : {}),
      ...(state !== STATE ? { against: state } : {}),
    });
    console.log(`  ${force}: ${its} per 100k (${state} ${states}) — ${own}`);
    return 0;
  };

  let left = Object.keys(ask).filter((force) => !got.has(force));
  while (left.length > 0) {
    const batch = left.slice(0, AT_ONCE);
    const waits = await Promise.all(batch.map(read));
    left = [...batch.filter((_, i) => waits[i]), ...left.slice(AT_ONCE)];
    write();
    const wait = Math.max(...waits);
    if (wait > 0) {
      console.log(
        `  the key's requests are spent: ${left.length} left, waiting ${Math.ceil(wait / 60)} minutes`,
      );
      await new Promise((r) => setTimeout(r, (wait + 30) * 1000));
    }
  }
  write();
  console.log(`Wrote ${got.size} forces to ${FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
