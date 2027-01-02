/**
 * Reads each police force's violent-crime rate for the last full year from
 * the FBI's yearly files and writes `apps/web/lib/cities/city-crime.json`,
 * for the Crime section of a city's and a community's page.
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
 *   pnpm --filter @percho/web city:crime [year]
 *
 * Free, and no key: the files the FBI puts out for a whole year (since
 * phase1568; before it the Explorer's API, one force a request and ten
 * requests in two hours). Four of them:
 *
 * - Return A master file: every force's reports month by month, and the
 *   people a county's force serves, which no table prints;
 * - Table 8: each city's population, all of it — the master file names three
 *   counties of a city at most, and Braselton lies in four;
 * - Table 5 and Table 1: the state's rate and the country's.
 *
 * The rate is the year's reports over the population, as the FBI prints it.
 * A force is left out when a month was not reported, or when two or more
 * months hold under a third of what it reports in its usual month: the FBI
 * counts those as reported, and the year comes out too low (2025: Bartow
 * County, no violent crime from June on; Sammamish, Shoreline, Woodinville).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFbiYear, reportsOf } from './fbi-files.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, '../../apps/web/lib/cities/city-crime.json');
const FORCES = join(here, 'data/police-forces.json');
/** The state the file's figures stand beside; a force elsewhere names its own. */
const STATE = 'Georgia';
const STATES: Record<string, string> = { ga: STATE, wa: 'Washington' };

type Figure = {
  agency: string;
  year: number;
  violentPer100k: number;
  statePer100k: number;
  usPer100k: number;
  against?: string;
};

async function main() {
  const year = Number(process.argv[2]) || new Date().getUTCFullYear() - 1;
  const { ask } = JSON.parse(readFileSync(FORCES, 'utf8')) as {
    ask: Record<string, { ori: string; agency: string }>;
  };
  const { forces, peopleOf, stateRates, us } = await readFbiYear(year);

  const wanted = new Map(
    Object.entries(ask).map(([force, { ori, agency }]) => [ori.slice(0, 7), { force, agency }]),
  );
  const got = new Map<string, Figure>();
  for (const line of forces) {
    const asked = wanted.get(line.slice(3, 10));
    if (!asked) continue;
    const { force, agency } = asked;
    wanted.delete(line.slice(3, 10));
    const against = STATES[force.slice(-2)];
    const statePer100k = against && stateRates.get(against.toUpperCase());
    if (!against || !statePer100k) throw new Error(`No state for ${force}`);
    const r = reportsOf(line);
    const people = force.startsWith('city:')
      ? peopleOf.get(`${against.toUpperCase()}/${r.name}`)
      : r.population;
    if (r.months < 12 || r.thin > 1 || !people) {
      console.warn(
        `  ${force}: left out — ${r.months} months, ${r.thin} of them thin, ${people ?? 'no'} people`,
      );
      continue;
    }
    const rate = Math.round((r.violent / people) * 100_000);
    got.set(force, {
      agency,
      year,
      violentPer100k: rate,
      statePer100k,
      usPer100k: us,
      ...(against !== STATE ? { against } : {}),
    });
    console.log(`  ${force}: ${r.violent} of ${people} — ${rate} (${against} ${statePer100k})`);
  }
  for (const { force } of wanted.values()) console.warn(`  ${force}: not in the file`);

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
  console.log(`Wrote ${got.size} forces to ${FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
