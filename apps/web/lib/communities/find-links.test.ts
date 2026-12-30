import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const askJson = vi.fn();
vi.mock('@/lib/cities/ask', () => ({ askJson: (...a: unknown[]) => askJson(...a) }));

import { ensurePlaceLinks, isRedfinCity } from './find-links';
import { REDFIN_CITIES } from './local-links';

const REDFIN = 'https://www.redfin.com/city/777/GA/Milltown';
const page = (url: string) => ({ url, title: 'A page' });
const ofCity = {
  redfin: page(REDFIN),
  site: page('https://milltownga.gov/'),
  district: null,
};
const ofCounty = {
  site: page('https://mill.gov/'),
  assessor: page('https://mill.gov/tax'),
  district: page('https://mill.k12.ga.us/'),
};
const answer = (value: unknown) => ({ ok: true, value });
const city = { level: 'city', placeId: 'c1', runId: 'r1' } as const;

/** The two tables written to, and what a place has in `place_links` already. */
function db(kept: Array<{ kind: string; place: string; links: unknown }> = []) {
  const upserts: unknown[] = [];
  const stamps: unknown[] = [];
  const links = {
    select: () => links,
    in: () => ({ returns: async () => ({ data: kept, error: null }) }),
    upsert: async (rows: unknown[]) => {
      upserts.push(...rows);
      return { error: null };
    },
  };
  const sb = {
    from: (table: string) =>
      table === 'place_links'
        ? links
        : {
            insert: async (rows: unknown[]) => {
              stamps.push(...rows);
              return { error: null };
            },
          },
  } as unknown as SupabaseClient;
  return { sb, upserts, stamps };
}

/** Every page answers, but those named. */
const pages = (gone: Record<string, number | 'no host'> = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const says = gone[url] ?? 200;
      if (says === 'no host')
        throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
      return new Response('', { status: says });
    }),
  );

beforeEach(() => {
  askJson.mockReset();
  pages();
});
afterEach(() => vi.unstubAllGlobals());

describe('Redfin’s page of a city', () => {
  it('is every one the table has', () => {
    for (const [key, url] of Object.entries(REDFIN_CITIES)) {
      const [name = '', st = 'ga'] = key.split(', ');
      expect(isRedfinCity(url, name, st.toUpperCase()), key).toBe(true);
    }
  });

  it.each([
    ['another city’s', 'https://www.redfin.com/city/30756/GA/Atlanta'],
    ['another state’s', 'https://www.redfin.com/city/777/AL/Milltown'],
    ['a zip code’s', 'https://www.redfin.com/zipcode/30067'],
    ['a neighborhood’s', 'https://www.redfin.com/neighborhood/1/GA/Atlanta/Milltown'],
    ['a county’s', 'https://www.redfin.com/county/1/GA/Milltown-County'],
    ['a page under the city’s', 'https://www.redfin.com/city/777/GA/Milltown/housing-market'],
    ['another site’s', 'https://www.redfln.com/city/777/GA/Milltown'],
  ])('is not %s', (_, url) => {
    expect(isRedfinCity(url, 'Milltown', 'GA')).toBe(false);
  });
});

describe('looking up a place’s pages', () => {
  it('asks nothing for a place the tables have', async () => {
    const { sb, upserts, stamps } = db();
    await expect(
      ensurePlaceLinks(sb, city, { name: 'Roswell', county: 'Fulton', state: 'GA' }),
    ).resolves.toEqual({ found: {}, said: [] });
    expect(askJson).not.toHaveBeenCalled();
    expect(upserts).toEqual([]);
    expect(stamps).toEqual([]);
  });

  it('asks for the city and the county they lack, keeps both and stamps it', async () => {
    askJson.mockImplementation(async (prompt: string) =>
      answer(prompt.includes('city of Milltown') ? ofCity : ofCounty),
    );
    const { sb, upserts, stamps } = db();
    const { found, said } = await ensurePlaceLinks(sb, city, { name: 'Milltown', county: 'Mill' });
    expect(askJson).toHaveBeenCalledTimes(2);
    expect(found).toEqual({
      city: { redfin: REDFIN, site: 'https://milltownga.gov/', district: null },
      county: {
        site: 'https://mill.gov/',
        assessor: 'https://mill.gov/tax',
        district: 'https://mill.k12.ga.us/',
      },
    });
    expect(said).toEqual([]);
    expect(upserts).toMatchObject([
      { kind: 'city', place: 'milltown', links: found.city },
      { kind: 'county', place: 'mill', links: found.county },
    ]);
    expect(stamps).toMatchObject([{ level: 'city', place_id: 'c1', track: 'place.links' }]);
  });

  it('asks nothing again of what is kept, but where a city’s own step looks once more', async () => {
    const none = { redfin: null, site: 'https://milltownga.gov/', district: null };
    const place = { name: 'Milltown', county: 'Fulton' };
    const kept = [{ kind: 'city', place: 'milltown', links: none }];
    const first = await ensurePlaceLinks(db(kept).sb, city, place);
    expect(first).toEqual({ found: { city: none }, said: [] });
    expect(askJson).not.toHaveBeenCalled();

    askJson.mockResolvedValue(answer(ofCity));
    const { sb, upserts } = db(kept);
    const again = await ensurePlaceLinks(sb, city, place, { again: true });
    expect(askJson).toHaveBeenCalledTimes(1);
    expect(again.found.city?.redfin).toBe(REDFIN);
    expect(upserts).toHaveLength(1);
  });

  it('asks a second time when Redfin’s page is not the city’s, and says so when it never is', async () => {
    const wrong = page('https://www.redfin.com/city/30756/GA/Atlanta');
    askJson.mockResolvedValueOnce(answer({ ...ofCity, redfin: wrong }));
    askJson.mockResolvedValueOnce(answer(ofCity));
    const place = { name: 'Milltown', county: 'Fulton' };
    const mended = await ensurePlaceLinks(db().sb, city, place);
    expect(mended.found.city?.redfin).toBe(REDFIN);
    expect(mended.said).toEqual([]);

    askJson.mockResolvedValue(answer({ ...ofCity, redfin: wrong }));
    const { sb, upserts } = db();
    const never = await ensurePlaceLinks(sb, city, place);
    expect(askJson).toHaveBeenCalledTimes(4);
    expect(never.said).toEqual([
      'links of Milltown, GA refused: redfin https://www.redfin.com/city/30756/GA/Atlanta',
      'no page found for Milltown, GA: redfin',
    ]);
    // An answer all the same: the next community of the city asks nothing.
    expect(upserts).toMatchObject([{ kind: 'city', links: { redfin: null } }]);
  });

  it('refuses a page that is not there, and takes one that turns a script away', async () => {
    pages({
      'https://mill.gov/': 403,
      'https://mill.gov/tax': 404,
      'https://mill.k12.ga.us/': 'no host',
    });
    askJson.mockResolvedValue(answer(ofCounty));
    const { found, said } = await ensurePlaceLinks(db().sb, city, {
      name: 'Roswell',
      county: 'Mill',
    });
    expect(found.county).toEqual({ site: 'https://mill.gov/', assessor: null, district: null });
    expect(said[0]).toBe(
      'links of Mill County, GA refused: assessor https://mill.gov/tax, district https://mill.k12.ga.us/',
    );
  });

  it('keeps nothing of an ask that failed, and says why', async () => {
    askJson.mockResolvedValue({ ok: false, error: 'usage limit reached' });
    const { sb, upserts, stamps } = db();
    await expect(
      ensurePlaceLinks(sb, city, { name: 'Milltown', county: 'Fulton' }),
    ).resolves.toEqual({
      found: {},
      said: ['links of Milltown, GA not looked up: usage limit reached'],
    });
    expect(upserts).toEqual([]);
    expect(stamps).toEqual([]);
  });
});
