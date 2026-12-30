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
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, '../../apps/web/lib/cities/city-crime.json');
const FORCES = join(here, 'data/police-forces.json');
const SIGNED = 'https://cde.ucr.cjis.gov/LATEST/s3/signedurl';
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
type Row = Record<string, string>;

/** Downloads one of the FBI's files into `dir`. */
async function download(key: string, dir: string): Promise<string> {
  const signed = await fetch(`${SIGNED}?key=${encodeURIComponent(key)}`);
  if (!signed.ok) throw new Error(`FBI ${signed.status} for the address of ${key}`);
  const url = ((await signed.json()) as Record<string, string>)[key];
  if (!url) throw new Error(`The FBI has no file ${key}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FBI ${res.status} for ${key}`);
  const to = join(dir, key.split('/').at(-1) ?? 'file');
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
  return to;
}

const unzip = (zip: string, member: string) =>
  execFileSync('unzip', ['-p', zip, member], { maxBuffer: 1 << 30 });

const plain = (xml: string) =>
  [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)]
    .map((m) => m[1])
    .join('')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** A workbook's first sheet: each row's cells by their column's letter. */
function sheet(xlsx: string): Row[] {
  const strings = unzip(xlsx, 'xl/sharedStrings.xml')
    .toString('utf8')
    .split('</si>')
    .map((s) => plain(s).replace(/\s+/g, ' ').trim());
  return unzip(xlsx, 'xl/worksheets/sheet1.xml')
    .toString('utf8')
    .split('</row>')
    .map((row) => {
      const cells: Row = {};
      for (const [, col, attrs, body] of row.matchAll(
        /<c r="([A-Z]+)\d+"([^>]*[^/])?>(.*?)<\/c>/gs,
      )) {
        const v = /<v>([^<]*)<\/v>/.exec(body ?? '')?.[1];
        const text = /t="s"/.test(attrs ?? '') ? strings[Number(v)] : (v ?? plain(body ?? ''));
        if (col && text) cells[col] = text;
      }
      return cells;
    });
}

/** The FBI prints its footnotes' numbers against the names: "Atlanta3, 4". */
const named = (s: string | undefined) => (s ?? '').replace(/[\d, ]+$/, '').toUpperCase();

/** A count in the master file; a letter in the last place is a negative one. */
function count(s: string): number {
  const minus = '}JKLMNOPQR'.indexOf(s.at(-1) ?? '');
  return minus < 0 ? Number(s) || 0 : -Number(`${s.slice(0, -1)}${minus}`);
}

interface Reports {
  name: string;
  population: number;
  violent: number;
  /** Months it reported, and those that hold under a third of its usual month. */
  months: number;
  thin: number;
}

/** One force's line of the Return A master file. */
function reportsOf(line: string): Reports {
  const violent: number[] = [];
  const all: number[] = [];
  let months = 0;
  for (let m = 0; m < 12; m++) {
    const at = 305 + 590 * m;
    if (/[^ 0]/.test(line.slice(at + 2, at + 8))) months++;
    const n = (i: number) => count(line.slice(at + 157 + 5 * i, at + 162 + 5 * i));
    // Murder, rape, robbery, and assault less the simple ones.
    violent.push(n(0) + n(2) + n(5) + n(10) - n(15));
    let total = n(0) + n(2) + n(5) + n(10);
    for (let i = 16; i < 28; i++) total += n(i);
    all.push(total);
  }
  const usual = [...all].sort((a, b) => a - b)[6] ?? 0;
  return {
    name: line.slice(120, 144).trim(),
    population: [44, 59, 74].reduce((sum, i) => sum + Number(line.slice(i, i + 9)), 0),
    violent: violent.reduce((sum, v) => sum + v, 0),
    months,
    thin: all.filter((v) => v < usual / 3).length,
  };
}

async function main() {
  const year = Number(process.argv[2]) || new Date().getUTCFullYear() - 1;
  const { ask } = JSON.parse(readFileSync(FORCES, 'utf8')) as {
    ask: Record<string, { ori: string; agency: string }>;
  };
  const dir = mkdtempSync(join(tmpdir(), 'fbi-'));
  try {
    const [master, table8, estimates] = await Promise.all([
      download(`master_files/reta/reta-${year}.zip`, dir),
      download('_all/Table8.xlsx', dir),
      download(`cius/${year}/cius-estimations-${year}.zip`, dir),
    ]);
    execFileSync('unzip', ['-qo', '-j', estimates, '*Table_1_*', '*Table_5_*', '-d', dir]);
    const table = (n: number) =>
      sheet(join(dir, readdirSync(dir).find((f) => f.includes(`_Table_${n}_`)) ?? ''));

    const cities = sheet(table8);
    if (!cities.slice(0, 4).some((r) => r.A?.endsWith(`, ${year}`)))
      throw new Error(`Table 8 is not ${year}'s`);
    const peopleOf = new Map(
      cities.map((r) => [`${named(r.A)}/${named(r.B)}`, Number(r.C)] as const),
    );

    const stateRates = new Map<string, number>();
    let state = '';
    for (const r of table(5)) {
      if (r.A) state = named(r.A);
      if (r.C?.startsWith('Rate per 100,000')) stateRates.set(state, Math.round(Number(r.E)));
    }
    const us = Math.round(Number(table(1).find((r) => r.A === String(year))?.D));
    if (!(us > 0)) throw new Error(`No rate for the country in ${year}`);

    const wanted = new Map(
      Object.entries(ask).map(([force, { ori, agency }]) => [ori.slice(0, 7), { force, agency }]),
    );
    const got = new Map<string, Figure>();
    for (const line of unzip(master, `reta-${year}.txt`).toString('latin1').split('\n')) {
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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
