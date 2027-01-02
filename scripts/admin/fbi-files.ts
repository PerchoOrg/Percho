/**
 * The FBI's yearly files and how they are read: every police force's reports
 * month by month (the Return A master file), each city's population (Table 8),
 * the states' rates and the country's (Tables 5 and 1). Out of
 * `import-city-crime.ts` since phase1690, when a metro area's cities began to
 * be read from them too (`area-crime.ts`). Free, and no key.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SIGNED = 'https://cde.ucr.cjis.gov/LATEST/s3/signedurl';
export type Row = Record<string, string>;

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
export const named = (s: string | undefined) => (s ?? '').replace(/[\d, ]+$/, '').toUpperCase();

/** A count in the master file; a letter in the last place is a negative one. */
function count(s: string): number {
  const minus = '}JKLMNOPQR'.indexOf(s.at(-1) ?? '');
  return minus < 0 ? Number(s) || 0 : -Number(`${s.slice(0, -1)}${minus}`);
}

export interface Reports {
  name: string;
  population: number;
  violent: number;
  /** Months it reported, and those that hold under a third of its usual month. */
  months: number;
  thin: number;
  /** Everything it reported in the year: none at all is a force that sends empty months. */
  total: number;
}

/** One force's line of the Return A master file. */
export function reportsOf(line: string): Reports {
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
    total: all.reduce((sum, v) => sum + v, 0),
  };
}

export interface FbiYear {
  year: number;
  /** A line a force. */
  forces: string[];
  /** "GEORGIA/ATLANTA" → its people. */
  peopleOf: Map<string, number>;
  /** "GEORGIA" → its violent crimes for each 100,000 people. */
  stateRates: Map<string, number>;
  us: number;
}

/** One full year of the files. Throws where the FBI has not put it out. */
export async function readFbiYear(year: number): Promise<FbiYear> {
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
    const forces = unzip(master, `reta-${year}.txt`).toString('latin1').split('\n');
    return { year, forces, peopleOf, stateRates, us };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
