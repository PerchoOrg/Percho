import { describe, expect, it } from 'vitest';
import {
  type QueueRow,
  type QueueTarget,
  heldBecause,
  inReach,
  kmBetween,
  nearlySameName,
  ownRowFarther,
  parseReach,
  pickRow,
  queueTargets,
  reachLine,
  sameName,
  settleRow,
  tidyName,
} from './target-queue';

const row = (over: Partial<QueueRow> = {}): QueueRow => ({
  id: 'row-1',
  slug: 'hamilton-mill',
  name: 'Hamilton Mill',
  lat: 34.052,
  lng: -83.901,
  source: 'nextdoor',
  ...over,
});
const target = (over: Partial<QueueTarget> = {}): QueueTarget => ({
  fmlsKey: 'hamilton mill',
  name: 'Hamilton Mill',
  city: 'Dacula',
  form: 'amenity',
  rank: 19,
  lat: 34.05,
  lng: -83.9,
  row: row(),
  ...over,
});
const input = (targets: QueueTarget[]) => ({
  targets,
  citiesOnShow: new Set(['dacula', 'atlanta', 'alpharetta']),
  started: new Set<string>(),
});
const none = new Set<string>();

describe('kmBetween', () => {
  it('measures Morningside in Atlanta to the Alpharetta row it was matched to', () => {
    expect(kmBetween(33.795, -84.354, 34.06, -84.27)).toBeGreaterThan(25);
  });
});

describe('settleRow', () => {
  const none = new Set<string>();
  const noIssue = () => null;
  const vinings = { fmlsKey: 'vinings', city: 'Atlanta' };

  it('lets go of a row of another name, and keeps one that differs by the city or a letter', () => {
    const run = row({ id: 'r', name: 'Vinings Run' });
    expect(settleRow(vinings, run, none, noIssue)).toBeNull();
    const lake = row({ id: 'm', name: 'Mirror Lake Villa Rica' });
    expect(settleRow({ fmlsKey: 'mirror lake', city: 'Villa Rica' }, lake, none, noIssue)).toBe(
      lake,
    );
    const glenn = row({ id: 'h', name: 'Hunters Glenn' });
    expect(settleRow({ fmlsKey: 'hunters glen', city: 'Dallas' }, glenn, none, noIssue)).toBe(
      glenn,
    );
    expect(nearlySameName('chestatee', 'Chestatee Bend', 'Dawsonville')).toBe(false);
    expect(nearlySameName('marina bay', 'Marina Bay on Lanier', 'Gainesville')).toBe(false);
  });

  it('keeps a row whose film is started whatever its name, and lets go of a plat', () => {
    const village = row({ id: 'e', name: 'East Atlanta Village' });
    expect(
      settleRow({ fmlsKey: 'east atlanta', city: 'Atlanta' }, village, new Set(['e']), noIssue),
    ).toBe(village);
    const tract = row({ id: 't', name: 'Summerhill Tract' });
    expect(
      settleRow({ fmlsKey: 'summerhill', city: 'Atlanta' }, tract, none, () => 'a plat'),
    ).toBeNull();
    expect(settleRow(vinings, null, none, noIssue)).toBeNull();
  });
});

describe('ownRowFarther', () => {
  const inverness = {
    fmlsKey: 'inverness at sugarloaf',
    city: 'Lawrenceville',
    lat: 33.9255,
    lng: -83.931,
  };
  const own = row({
    id: 'o',
    name: 'Inverness at Sugarloaf',
    city: 'Lawrenceville',
    lat: 33.916,
    lng: -83.987,
  });

  it("finds the target's own name in its city a few kilometres off, not in another city or far away", () => {
    expect(ownRowFarther(inverness, [own], () => null)).toBe(own);
    expect(ownRowFarther(inverness, [{ ...own, city: 'Duluth' }], () => null)).toBeNull();
    expect(ownRowFarther(inverness, [{ ...own, lat: 34.2 }], () => null)).toBeNull();
    expect(ownRowFarther(inverness, [{ ...own, name: 'Inverness' }], () => null)).toBeNull();
  });
});

describe('tidyName', () => {
  it("writes a name's small words small", () => {
    expect(tidyName('Cresswind At Twin Lakes')).toBe('Cresswind at Twin Lakes');
    expect(tidyName('The Swift')).toBe('The Swift');
  });
});

describe('sameName', () => {
  it("tells a row of the target's own name from a longer or shorter one", () => {
    expect(sameName('del webb chateau elan', 'Del Webb at Chateau Elan')).toBe(true);
    expect(sameName('vinings', 'Vinings Run')).toBe(false);
    expect(sameName('atlantic', 'Atlantic Station')).toBe(false);
  });
});

describe('pickRow', () => {
  const morningside = { fmlsKey: 'morningside', lat: 33.795, lng: -84.354 };

  it('does not take a row of the same name in another city', () => {
    const alpharetta = row({
      slug: 'morningside-alpharetta',
      name: 'Morningside',
      lat: 34.06,
      lng: -84.27,
    });
    expect(pickRow(morningside, [alpharetta], none)).toBeNull();
  });

  it('takes the longer form of a name nearby, never a different name', () => {
    const atlanta = row({
      id: 'a',
      slug: 'morningside-atlanta',
      name: 'Morningside - Atlanta',
      lat: 33.796,
      lng: -84.355,
    });
    const terrace = row({
      id: 't',
      slug: 'chastain-park',
      name: 'Chastain Park',
      lat: 33.795,
      lng: -84.354,
    });
    expect(pickRow(morningside, [terrace, atlanta], none)?.slug).toBe('morningside-atlanta');
  });

  it('takes the community over its plats', () => {
    const polo = { fmlsKey: 'polo golf and country club', lat: 34.2, lng: -84.2 };
    const plat = row({
      id: 'p',
      slug: 'polo-golf-and-country-club-phase-6-sheet-2',
      name: 'Polo Golf and Country Club Phase 6 Sheet 2',
      lat: 34.2,
      lng: -84.2,
      source: 'county_gis',
    });
    const whole = row({
      id: 'w',
      slug: 'polo-golf-country-club',
      name: 'Polo Golf & Country Club',
      lat: 34.205,
      lng: -84.2,
    });
    expect(pickRow(polo, [plat, whole], none)?.id).toBe('w');
  });

  it('takes the row already filmed, so no community is filmed twice', () => {
    const ives = { fmlsKey: 'st ives', lat: 34.02, lng: -84.17 };
    const second = row({
      id: 's',
      slug: 'st-ives-country-club',
      name: 'St Ives Country Club',
      lat: 34.02,
      lng: -84.17,
    });
    const filmed = row({
      id: 'f',
      slug: 'st-ives',
      name: 'St. Ives Country Club',
      lat: 34.025,
      lng: -84.172,
    });
    expect(pickRow(ives, [second, filmed], new Set(['f']))?.id).toBe('f');
  });

  it('reads "Del Webb at Chateau Elan" as the feed\'s "Del Webb Chateau Elan"', () => {
    const webb = { fmlsKey: 'del webb chateau elan', lat: 34.1, lng: -83.85 };
    const second = row({
      id: 's',
      slug: 'del-webb-chateau-elan',
      name: 'Del Webb Chateau Elan',
      lat: 34.1,
      lng: -83.85,
      source: 'county_gis',
    });
    const filmed = row({
      id: 'f',
      slug: 'del-webb-at-chateau-elan',
      name: 'Del Webb at Chateau Elan',
      lat: 34.101,
      lng: -83.851,
    });
    expect(pickRow(webb, [second, filmed], new Set(['f']))?.id).toBe('f');
  });
});

describe('heldBecause', () => {
  it('takes an amenity community with its row', () => {
    const t = target();
    expect(heldBecause(t, input([t]))).toBeNull();
  });

  it('holds a plain neighbourhood and a building: no act of their own', () => {
    for (const form of ['plain', 'building'] as const) {
      const t = target({ form });
      expect(heldBecause(t, input([t]))).toBe('form');
    }
  });

  it('holds a target with no row, one in a city with no film, and one already started', () => {
    const noRow = target({ row: null });
    expect(heldBecause(noRow, input([noRow]))).toBe('no_row');
    const smyrna = target({ city: 'Smyrna' });
    expect(heldBecause(smyrna, input([smyrna]))).toBe('city_has_no_film');
    const t = target();
    expect(heldBecause(t, { ...input([t]), started: new Set(['row-1']) })).toBe('started');
  });
});

describe('queueTargets', () => {
  it('orders by rank and keeps to the asked cities', () => {
    const a = target({ name: 'A', rank: 40 });
    const b = target({ name: 'B', rank: 12, row: row({ id: 'b', slug: 'b' }) });
    const atl = target({ name: 'Chastain Park', city: 'Atlanta', rank: 2 });
    const all = queueTargets(input([a, b, atl]));
    expect(all.ready.map((t) => t.name)).toEqual(['Chastain Park', 'B', 'A']);
    const noAtlanta = queueTargets({ ...input([a, b, atl]), exceptCities: new Set(['atlanta']) });
    expect(noAtlanta.ready.map((t) => t.name)).toEqual(['B', 'A']);
    const only = queueTargets({ ...input([a, b, atl]), onlyCities: new Set(['atlanta']) });
    expect(only.ready.map((t) => t.name)).toEqual(['Chastain Park']);
  });
});

describe('a job’s reach down the list', () => {
  const first = { lists: [1] };

  it('is what the job had before, until its arguments say otherwise', () => {
    expect(parseReach([], first)).toEqual({ lists: [1] });
    expect(parseReach(['--per-hour', '6'], first)).toEqual({ lists: [1] });
    expect(parseReach(['--lists', '1,2'], first)).toEqual({ lists: [1, 2] });
    expect(parseReach(['--through-rank', '900'], first)).toEqual({ throughRank: 900 });
    // A rank wins over lists; a word that is no number changes nothing.
    expect(parseReach(['--lists', '1,2', '--through-rank', '900'], first)).toEqual({
      throughRank: 900,
    });
    expect(parseReach(['--through-rank', 'all'], first)).toEqual({ lists: [1] });
    expect(parseReach(['--lists', 'x'], first)).toEqual({ lists: [1] });
  });

  it('reads another job’s reach by its own names', () => {
    const argv = ['--through-rank', '3000', '--boards-through-rank', '900'];
    expect(parseReach(argv, { lists: [1, 2, 3] })).toEqual({ throughRank: 3000 });
    expect(parseReach(argv, first, 'boards-')).toEqual({ throughRank: 900 });
    expect(parseReach(['--through-rank', '3000'], first, 'boards-')).toEqual({ lists: [1] });
  });

  it('keeps to the lists a row was first on, or to a rank among all', () => {
    expect(inReach({ phase: 1, overallRank: 2000 }, first)).toBe(true);
    expect(inReach({ phase: 4, overallRank: 3 }, first)).toBe(false);
    expect(inReach({ phase: 4, overallRank: 3 }, { throughRank: 900 })).toBe(true);
    expect(inReach({ phase: 1, overallRank: 901 }, { throughRank: 900 })).toBe(false);
    // Never counted, or let go by the list: no rank to be within.
    expect(inReach({ phase: 1, overallRank: null }, { throughRank: 900 })).toBe(false);
    expect(inReach({ phase: 1, overallRank: null }, first)).toBe(true);
  });

  it('says itself in a line', () => {
    expect(reachLine(first)).toBe('list 1');
    expect(reachLine({ lists: [1, 2, 3] })).toBe('lists 1, 2, 3');
    expect(reachLine({ throughRank: 900 })).toBe('to rank 900');
  });
});
