/**
 * Looking up the pages a place links out to where `local-links.ts` has no row
 * for it (phase1499), before anything is made that would be held for want of
 * them.
 *
 * Owner 2026-12-29: 「是管线里缺少的步骤吗 如果是记得在管线里改好」. The tables grew
 * by a row somebody added when a film was made somewhere new. Of the KW list's
 * twenty-one cities, all twenty-one lacked one: the first four were rendered
 * and then kept off show, and sixty communities on show had no Redfin, Trulia
 * or Homes.com.
 *
 * Two asks, a city's and a county's, each made once and kept (`place_links`):
 * the next community of the same city asks nothing. On the Codex plan, on the
 * Mac. A page is taken when its address is what it should be: Redfin's has to
 * be the city's own by name, and of the others only one that is not there is
 * refused. Most school districts and some counties turn a script away (403)
 * and were read by the search instead.
 *
 * Tried on 2026-12-29 with nothing written: the eight cities whose rows are in
 * the tables came back as the tables have them.
 */
import { askJson } from '@/lib/cities/ask';
import { type StampOf, stamp } from '@/lib/content/stamps';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type FoundCity,
  type FoundCounty,
  type FoundLinks,
  type LinkPlace,
  lackedRows,
  readFoundLinks,
} from './found-links';

// biome-ignore lint/suspicious/noExplicitAny: written by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

const PAGE = '{ "url": "…", "title": "…" }';
const RULES = `- "title" is the page's own title as you read it there. A page you cannot find is null.`;

export function cityPagesPrompt(city: string, county: string | null, state: string): string {
  return `Find three web pages for the city of ${city}, ${state}${county ? ` (${county} County)` : ''}. Search the web and open what you find.

Return ONLY a JSON object, no prose:
{ "redfin": ${PAGE}, "site": ${PAGE}, "district": ${PAGE} }

- redfin: Redfin's own page of homes for sale in the city, https://www.redfin.com/city/<number>/${state}/<Name>. The number is one only Redfin assigns: copy the whole address from a search result or a Redfin page. Never make a number up, and never give a neighborhood's, a county's or a zip code's page.
- site: the home page of the city's own government.
- district: the home page of the public school district that serves the city itself, only where that is not its county's district: a city that runs its own schools. Null where its county's district serves it.
${RULES}`;
}

export function countyPagesPrompt(county: string, state: string): string {
  return `Find three web pages for ${county} County, ${state}. Search the web and open what you find.

Return ONLY a JSON object, no prose:
{ "site": ${PAGE}, "assessor": ${PAGE}, "district": ${PAGE} }

- site: the home page of the county's government.
- assessor: the official page of the county office that keeps property values and records (tax assessor, property appraiser).
- district: the home page of the county's own public school district. Null where it has none.
${RULES}`;
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Whether an address is Redfin's page of this city: its number, its state and
 * a name with the city's in it (Macon's is "Macon-Bibb"). PURE.
 */
export function isRedfinCity(url: string, city: string, state: string): boolean {
  const m = /^https:\/\/www\.redfin\.com\/city\/\d+\/([A-Z]{2})\/([A-Za-z.'-]+)\/?$/.exec(url);
  return m?.[1] === state && letters(m[2] ?? '').includes(letters(city));
}

/**
 * Whether a page is there. Only "no such page" and "no such host" say it is
 * not: a site that turns a script away was opened by the search.
 */
async function isThere(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'link-check/1.0' },
      signal: AbortSignal.timeout(20_000),
    });
    return res.status !== 404 && res.status !== 410;
  } catch (err) {
    return (err as { cause?: { code?: string } }).cause?.code !== 'ENOTFOUND';
  }
}

/** One key of an answer: its address where it is taken, and why not where it is refused. */
async function taken(
  answer: unknown,
  key: string,
  ok: (url: string) => boolean | Promise<boolean>,
): Promise<{ url: string | null; refused?: string }> {
  const page = (answer as Record<string, { url?: unknown } | null> | null)?.[key];
  const url = typeof page?.url === 'string' ? page.url.trim() : null;
  if (!url) return { url: null };
  if (url.startsWith('https://') && (await ok(url))) return { url };
  return { url: null, refused: `${key} ${url}` };
}

/**
 * One place's pages, asked for at most twice: a second time when the first
 * answer could not be read or lacks what every such place has.
 */
async function find<T extends FoundCity | FoundCounty>(
  prompt: string,
  place: string,
  read: (answer: unknown) => Promise<{ links: T; refused: string[] }>,
  whole: (links: T) => boolean,
): Promise<{ links?: T; said: string[] }> {
  let best: { links: T; refused: string[] } | undefined;
  let error = '';
  for (let asked = 0; asked < 2 && !(best && whole(best.links)); asked++) {
    const r = await askJson(prompt, {
      label: 'place links',
      place,
      grounded: true,
      reasoning: 'low',
    });
    if (r.ok) best = await read(r.value);
    else error = r.error;
  }
  if (!best) return { said: [`links of ${place} not looked up: ${error}`] };
  const none = Object.entries(best.links).flatMap(([k, v]) =>
    v === null && k !== 'district' ? [k] : [],
  );
  return {
    links: best.links,
    said: [
      ...(best.refused.length ? [`links of ${place} refused: ${best.refused.join(', ')}`] : []),
      ...(none.length ? [`no page found for ${place}: ${none.join(', ')}`] : []),
    ],
  };
}

const findCity = (city: string, county: string | null, state: string) =>
  find<FoundCity>(
    cityPagesPrompt(city, county, state),
    `${city}, ${state}`,
    async (answer) => {
      const [redfin, site, district] = await Promise.all([
        // Its address says it all, and Redfin turns every script away.
        taken(answer, 'redfin', (url) => isRedfinCity(url, city, state)),
        taken(answer, 'site', isThere),
        taken(answer, 'district', isThere),
      ]);
      return {
        links: { redfin: redfin.url, site: site.url, district: district.url },
        refused: [redfin, site, district].flatMap((p) => p.refused ?? []),
      };
    },
    (links) => links.redfin !== null,
  );

const findCounty = (county: string, state: string) =>
  find<FoundCounty>(
    countyPagesPrompt(county, state),
    `${county} County, ${state}`,
    async (answer) => {
      const [site, assessor, district] = await Promise.all([
        taken(answer, 'site', isThere),
        taken(answer, 'assessor', isThere),
        taken(answer, 'district', isThere),
      ]);
      return {
        links: { site: site.url, assessor: assessor.url, district: district.url },
        refused: [site, assessor, district].flatMap((p) => p.refused ?? []),
      };
    },
    (links) => links.site !== null && links.assessor !== null,
  );

/**
 * What the tables lack of a place's pages: what is kept, and what is not kept
 * looked up now and kept. `again` looks once more for a city with no page on
 * Redfin, or a county with no records page: a city's own step asks it, where a
 * missing one keeps its film from being made. Never throws for an ask that
 * failed; `said` has what is still missing and why.
 */
export async function ensurePlaceLinks(
  sb: Db,
  of: StampOf,
  place: LinkPlace,
  { again = false }: { again?: boolean } = {},
): Promise<{ found: FoundLinks; said: string[] }> {
  const lacked = lackedRows(place);
  const found = await readFoundLinks(sb, place);
  const { name, county } = place;
  const state = (place.state ?? 'GA').toUpperCase();
  const askCity = lacked.city && (!found.city || (again && !found.city.redfin));
  const askCounty = lacked.county && (!found.county || (again && !found.county.assessor));
  const [ofCity, ofCounty] = await Promise.all([
    askCity && name ? findCity(name, county, state) : null,
    askCounty && county ? findCounty(county, state) : null,
  ]);
  const rows = [
    ...(ofCity?.links ? [{ kind: 'city', place: lacked.city, links: ofCity.links }] : []),
    ...(ofCounty?.links ? [{ kind: 'county', place: lacked.county, links: ofCounty.links }] : []),
  ];
  if (rows.length > 0) {
    const at = new Date().toISOString();
    const { error } = await sb.from('place_links').upsert(
      rows.map((r) => ({ ...r, found_at: at })),
      { onConflict: 'kind,place' },
    );
    if (error) throw new Error(`place_links not written: ${error.message}`);
    await stamp(sb, of, ['place.links']);
  }
  return {
    found: { city: ofCity?.links ?? found.city, county: ofCounty?.links ?? found.county },
    said: [...(ofCity?.said ?? []), ...(ofCounty?.said ?? [])],
  };
}
