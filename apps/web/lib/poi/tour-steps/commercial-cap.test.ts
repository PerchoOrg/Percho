import { describe, expect, it } from 'vitest';
import {
  capCommercialPois,
  commercialAllowance,
  fillSurroundings,
  oneStorePerChain,
  selectSurroundingPois,
  surroundingCut,
  surroundingShotBudget,
  trimSurroundingShots,
  withoutChains,
} from './photos';

/** Avensong's surrounding places on 2026-12-04, with their distance in miles. */
const AVENSONG: Record<string, [string, number]> = {
  'Cambridge High': ['schools', 1.1],
  'Cogburn Woods Elementary': ['schools', 1.2],
  'Freedom Park': ['outdoor', 0.7],
  'North Park': ['outdoor', 1.1],
  'Eclipse di Luna': ['other', 2.3],
  "Rumi's Kitchen": ['other', 2.6],
  Halcyon: ['shopping', 2.2],
  Avalon: ['shopping', 2.6],
  Publix: ['shopping', 0.8],
  "Trader Joe's": ['daily_errands', 2.5],
  "Brooklyn Joe's": ['dining', 0.6],
  'India Plaza': ['asian_community', 1.4],
  'Planet Fitness': ['fitness', 0.5],
  'Regal Avalon': ['nightlife', 2.6],
};
const bucketOf = (id: string) => AVENSONG[id]?.[0] ?? 'other';
const distanceOf = (id: string) => (AVENSONG[id] ? AVENSONG[id][1] * 1609 : null);

describe('commercialAllowance (phase1055)', () => {
  it('keeps shops to a third of the act outside the community', () => {
    expect(commercialAllowance({ ownShots: 5, otherShots: 20 })).toBe(10);
    expect(commercialAllowance({ ownShots: 13, otherShots: 18 })).toBe(9);
  });

  it('lets shops bring the surroundings to their budget when parks and schools are few', () => {
    // Avensong: 5 own; schools and parks 8 shots — 2 fill the ten, half of 8 is 4.
    expect(commercialAllowance({ ownShots: 5, otherShots: 8 })).toBe(4);
    expect(commercialAllowance({ ownShots: 8, otherShots: 3 })).toBe(7);
  });

  it("fills a film short of its own shots: River's Station, Cascade Parc", () => {
    // One own shot and six of parks and schools held the film to six shots.
    expect(commercialAllowance({ ownShots: 1, otherShots: 6 })).toBe(8);
    expect(commercialAllowance({ ownShots: 3, otherShots: 3 })).toBe(9);
  });
});

describe('surroundingShotBudget / trimSurroundingShots (phase1055)', () => {
  const shot = (poi_id: string, bucket: string) => ({ poi_id, bucket });

  it('gives ten shots to the surroundings, more when the community has few of its own', () => {
    expect(surroundingShotBudget(8)).toBe(10);
    expect(surroundingShotBudget(5)).toBe(10);
    expect(surroundingShotBudget(4)).toBe(11);
    expect(surroundingShotBudget(1)).toBe(14);
  });

  it("takes a place's extra shots first, a school's last, then a shop", () => {
    const film = [
      shot('own', 'amenities'),
      shot('high', 'schools'),
      shot('high', 'schools'),
      shot('park', 'outdoor'),
      shot('park', 'outdoor'),
      shot('publix', 'daily_errands'),
      shot('library', 'civic'),
    ];
    const ids = (max: number) => trimSurroundingShots(film, max).map((s) => s.poi_id);
    expect(ids(6)).toEqual(['own', 'high', 'high', 'park', 'park', 'publix', 'library']);
    expect(ids(5)).toEqual(['own', 'high', 'high', 'park', 'publix', 'library']);
    expect(ids(4)).toEqual(['own', 'high', 'park', 'publix', 'library']);
    expect(ids(3)).toEqual(['own', 'high', 'park', 'library']);
    expect(ids(2)).toEqual(['own', 'high', 'park']);
    expect(ids(1)).toEqual(['own', 'high']);
  });

  it('trims what the owner approved by hand last (phase1063.19)', () => {
    const film = [
      { id: 'own', poi_id: 'own', bucket: 'amenities' },
      { id: 'front', poi_id: 'hmart', bucket: 'asian_community' },
      { id: 'produce', poi_id: 'hmart', bucket: 'asian_community' },
      { id: 'trail', poi_id: 'greenway', bucket: 'outdoor' },
      { id: 'band', poi_id: 'barn', bucket: 'other' },
    ];
    const byHand = new Set(['produce', 'band']);
    const ids = (max: number) =>
      trimSurroundingShots(film, max, (s) => byHand.has(s.id)).map((s) => s.id);
    // The storefront goes, not the produce hall he took back.
    expect(ids(3)).toEqual(['own', 'produce', 'trail', 'band']);
    // Then a place nobody approved, before one he did.
    expect(ids(2)).toEqual(['own', 'produce', 'band']);
    // Only when nothing else is left does an approved shot go.
    expect(ids(1)).toEqual(['own', 'produce']);
    // Without approvals, as before: the place's later shot.
    expect(trimSurroundingShots(film, 3).map((s) => s.id)).toEqual([
      'own',
      'front',
      'trail',
      'band',
    ]);
  });

  it('takes the farthest place first when it knows how far each is, approved or not (phase1066)', () => {
    const film = [
      { id: 'own', poi_id: 'own', bucket: 'amenities' },
      { id: 'trail', poi_id: 'greenway', bucket: 'outdoor' },
      { id: 'main', poi_id: 'town-center', bucket: 'outdoor' },
      { id: 'dogs', poi_id: 'dog-park', bucket: 'outdoor' },
      { id: 'high', poi_id: 'high', bucket: 'schools' },
      { id: 'tacos', poi_id: 'tacos', bucket: 'dining' },
    ];
    const metres: Record<string, number> = {
      greenway: 1400,
      'town-center': 800,
      'dog-park': 5400,
      high: 6000,
      tacos: 300,
    };
    const ids = (max: number) =>
      trimSurroundingShots(
        film,
        max,
        (s) => s.id === 'dogs',
        (s) => metres[s.poi_id] ?? null,
      ).map((s) => s.id);
    // A shop first, however near.
    expect(ids(4)).toEqual(['own', 'trail', 'main', 'dogs', 'high']);
    // Then the dog park 5.4 km off, though its photo is the approved one.
    expect(ids(3)).toEqual(['own', 'trail', 'main', 'high']);
    // A school last, however far.
    expect(ids(1)).toEqual(['own', 'high']);
  });

  it('numbers the shots again', () => {
    const film = [
      { poi_id: 'own', bucket: 'amenities', sort_order: 0 },
      { poi_id: 'a', bucket: 'outdoor', sort_order: 1 },
      { poi_id: 'a', bucket: 'outdoor', sort_order: 2 },
      { poi_id: 'b', bucket: 'civic', sort_order: 3 },
    ];
    expect(trimSurroundingShots(film, 2).map((s) => s.sort_order)).toEqual([0, 1, 2]);
  });
});

describe('fillSurroundings (phase1055)', () => {
  const kinds: Record<string, string> = {
    own: 'amenities',
    park: 'outdoor',
    high: 'schools',
    kroger: 'daily_errands',
    aldi: 'daily_errands',
  };
  const bucketOf = (id: string) => kinds[id] ?? 'other';
  const shot = (poi_id: string) => ({ poi_id, bucket: bucketOf(poi_id) });

  it('hands on the slot of a place that gave no shot, and asks for the places it is short of', () => {
    // River's Station: one own shot, so fourteen of its surroundings; three so far.
    const fill = fillSurroundings({
      shots: [shot('own'), shot('park'), shot('high'), shot('aldi')],
      cutPoiIds: ['own', 'park', 'high', 'kroger', 'aldi'],
      bucketOf,
      placeBudget: 9,
    });
    expect(fill).toEqual({ barren: ['kroger'], placeBudget: 14 });
  });

  it('leaves a cut that has its surroundings', () => {
    const shots = [
      ...Array.from({ length: 6 }, () => shot('own')),
      ...Array.from({ length: 10 }, () => shot('park')),
    ];
    expect(
      fillSurroundings({ shots, cutPoiIds: ['own', 'park', 'kroger'], bucketOf, placeBudget: 9 }),
    ).toBeNull();
  });
});

describe('capCommercialPois', () => {
  it('cuts Avensong to four commercial places, one of each kind, nearest first', () => {
    const out = capCommercialPois({
      surrounding: Object.keys(AVENSONG),
      bucketOf,
      distanceOf,
      max: 4,
    });
    expect(out).toEqual([
      'Cambridge High',
      'Cogburn Woods Elementary',
      'Freedom Park',
      'North Park',
      'Publix',
      "Brooklyn Joe's",
      'India Plaza',
      'Planet Fitness',
    ]);
  });

  it('takes a second of a kind only when every kind has one', () => {
    const out = capCommercialPois({
      surrounding: ['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"],
      bucketOf,
      distanceOf,
      max: 3,
    });
    expect(out).toEqual(['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"]);
    const two = capCommercialPois({
      surrounding: ['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"],
      bucketOf,
      distanceOf,
      max: 2,
    });
    expect(two).toEqual(['Freedom Park', 'Publix', "Brooklyn Joe's"]);
  });
});

describe('oneStorePerChain', () => {
  // Grand Cascades' last two shots on 2026-12-07, with a park and a restaurant.
  const PLACES: Record<string, [string, number]> = {
    shakerag: ['Publix Super Market at Shakerag Shopping Center', 2400],
    windermere: ['Publix Super Market at The Village Shoppes at Windermere', 1800],
    peony: ['Brunch at Peony', 2000],
    park: ['Settles Bridge Park', 900],
  };
  const nameOf = (id: string) => PLACES[id]?.[0] ?? null;
  const distanceOf = (id: string) => PLACES[id]?.[1] ?? null;

  it('keeps the nearest store of a chain and everything else, in order', () => {
    expect(oneStorePerChain({ surrounding: Object.keys(PLACES), nameOf, distanceOf })).toEqual([
      'windermere',
      'peony',
      'park',
    ]);
  });

  it('leaves a single store alone', () => {
    expect(oneStorePerChain({ surrounding: ['shakerag', 'park'], nameOf, distanceOf })).toEqual([
      'shakerag',
      'park',
    ]);
  });
});

describe('withoutChains', () => {
  // Bedford Estates' board on 2026-12-18: four chain fronts among 14 shots.
  const PLACES: Record<string, string> = {
    marketplace: 'Camp Creek Marketplace',
    publix: 'Publix Super Market at Sandtown Crossing',
    pub: 'Sandtown Pub',
    starbucks: 'Starbucks Coffee Company',
    amphitheater: 'Wolf Creek Amphitheater',
    chickfila: 'Chick-fil-A',
    gym: 'Planet Fitness',
  };
  const nameOf = (id: string) => PLACES[id] ?? null;

  it('leaves every chain out and the places that are only here in, in order', () => {
    expect(withoutChains({ surrounding: Object.keys(PLACES), nameOf })).toEqual([
      'marketplace',
      'pub',
      'amphitheater',
    ]);
  });

  it('keeps a place whose name is not known', () => {
    expect(withoutChains({ surrounding: ['pub', 'unnamed'], nameOf })).toEqual(['pub', 'unnamed']);
  });
});

/**
 * Harlow's candidates on 2026-12-08 (bucket, miles, resolve score). The live
 * film's places are the incumbents. Topgolf's photos were all rejected.
 */
const HARLOW: Record<string, [string, number, number]> = {
  'Ameris Bank Amphitheatre': ['other', 0.4, 0.8],
  Topgolf: ['kids', 0.5, 0.7],
  'Main Event': ['dining', 0.6, 0.6],
  '967 Coffee Co': ['other', 0.8, 0.5],
  "Pop's Coffee Co.": ['dining', 0.9, 0.6],
  'Big Creek Greenway': ['outdoor', 1.1, 0.7],
  'Wills Park': ['outdoor', 1.3, 0.8],
  'Wills Park Recreation Center': ['other', 1.3, 0.5],
  'Big Creek Park': ['outdoor', 1.8, 0.7],
  Publix: ['daily_errands', 1.8, 0.6],
  'Brookwood Grill': ['other', 2.0, 0.5],
  'Crunch Fitness': ['fitness', 2.1, 0.5],
  'Whole Foods': ['shopping', 2.3, 0.6],
  Avalon: ['shopping', 2.4, 0.9],
  'Regal Avalon': ['nightlife', 2.5, 0.5],
  'Roswell Area Park': ['outdoor', 3.0, 0.7],
  'Northwestern Middle School': ['schools', 3.3, 0.6],
  'Milton High School': ['schools', 3.5, 0.6],
  'Roswell Mill Waterfall': ['outdoor', 3.7, 0.6],
};
const harlow = {
  surrounding: Object.keys(HARLOW),
  bucketOf: (id: string) => HARLOW[id]?.[0] ?? 'other',
  distanceOf: (id: string) => (HARLOW[id] ? HARLOW[id][1] * 1609 : null),
  scoreOf: (id: string) => HARLOW[id]?.[2] ?? 0,
  incumbents: new Set([
    'Roswell Area Park',
    'Wills Park',
    'Northwestern Middle School',
    "Pop's Coffee Co.",
    'Ameris Bank Amphitheatre',
  ]),
  shown: (id: string) => id !== 'Topgolf',
};
const shops = (ids: string[]) => ids.filter((id) => COMMERCIAL.has(harlow.bucketOf(id)));
const COMMERCIAL = new Set([
  'shopping',
  'dining',
  'daily_errands',
  'nightlife',
  'fitness',
  'other',
]);

describe('surroundingCut', () => {
  it("gives a capped shop's slot to the next place, not to nobody (phase825)", () => {
    const cut = surroundingCut({ ...harlow, shopAllowance: 2 });
    expect(cut).toHaveLength(9);
    expect(shops(cut)).toHaveLength(2);
    expect(cut).toEqual(expect.arrayContaining(['Big Creek Greenway', 'Big Creek Park']));
  });

  it('skips a place with nothing left to show', () => {
    expect(surroundingCut({ ...harlow, shopAllowance: 2 })).not.toContain('Topgolf');
    const noWills = surroundingCut({
      ...harlow,
      shopAllowance: 2,
      shown: (id) => id !== 'Topgolf' && id !== 'Wills Park',
    });
    expect(noWills).not.toContain('Wills Park');
    // Six places that are not shops, and two shops: every one there is.
    expect(noWills).toHaveLength(8);
  });

  it('leaves the pick alone while the shops are within the allowance', () => {
    const open = surroundingCut(harlow);
    expect(open).toHaveLength(9);
    expect(open).toEqual(expect.arrayContaining([...harlow.incumbents]));
  });
});

describe('selectSurroundingPois', () => {
  it('keeps going past a round whose places are all seated already (phase825)', () => {
    const kinds: Record<string, string> = {
      wills: 'outdoor',
      greenway: 'outdoor',
      bigCreek: 'outdoor',
      roswell: 'outdoor',
      mill: 'outdoor',
      mainEvent: 'kids',
      hembree: 'schools',
      mansell: 'transit',
      pickleball: 'fitness',
      ameris: 'nightlife',
    };
    const order = Object.keys(kinds);
    const kept = selectSurroundingPois({
      surrounding: order,
      bucketOf: (id) => kinds[id] ?? 'other',
      scoreOf: (id) => order.length - order.indexOf(id),
      incumbents: new Set([
        'wills',
        'greenway',
        'mainEvent',
        'hembree',
        'pickleball',
        'ameris',
        'mansell',
      ]),
    });
    expect(kept).toHaveLength(9);
    expect(kept).toEqual(expect.arrayContaining(['bigCreek', 'roswell']));
  });
});

describe('selectSurroundingPois — schools', () => {
  it('seats the schools before a last cut that had none (Waterhaven, phase834)', () => {
    const kinds: Record<string, string> = {
      seats: 'outdoor',
      cup: 'dining',
      marina: 'waterfront',
      library: 'kids',
      steak: 'dining',
      costco: 'shopping',
      center: 'civic',
      beach: 'outdoor',
      aquatic: 'kids',
      forsyth: 'schools',
    };
    const order = Object.keys(kinds);
    const kept = selectSurroundingPois({
      surrounding: order,
      bucketOf: (id) => kinds[id] ?? 'other',
      scoreOf: () => 0.5,
      incumbents: new Set(order.filter((id) => id !== 'forsyth')),
    });
    expect(kept).toHaveLength(9);
    expect(kept).toContain('forsyth');
  });
});
