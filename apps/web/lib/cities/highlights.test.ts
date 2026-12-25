import { describe, expect, it } from 'vitest';
import { sectionOrder } from './chapters';
import {
  highlightCoverage,
  highlightsOf,
  homesPlaceId,
  parseHighlights,
  parseSkipped,
} from './highlights';
import {
  copiesOf,
  describesNoPlace,
  describesPeople,
  fillsTheFrame,
  fingerprintDistance,
  overlaidWords,
  sceneGroups,
  streetWithPassersBy,
} from './photo-pool';

describe('parseSkipped', () => {
  it('keeps a kind with a reason, as a skipped bucket', () => {
    expect(
      parseSkipped({
        skipped: [{ kind: 'future', why: 'Nothing new is being built.' }, { kind: 'events' }, null],
      }),
    ).toEqual([{ bucket: 'future', why: 'Nothing new is being built.' }]);
    expect(parseSkipped(null)).toEqual([]);
  });
});

describe('parseHighlights', () => {
  it('keeps a named place of a known kind with a fact, once', () => {
    const got = parseHighlights({
      highlights: [
        {
          name: 'Old Mill Park',
          kind: 'signature',
          fact: 'The mill ruins date from 1839.',
          url: 'https://www.roswellgov.com/parks/old-mill',
          quote: 'the mill was built in 1839 on Vickery Creek',
          source: 'not a url',
        },
        { name: 'old mill park', kind: 'outdoors', fact: 'Again.' },
        { name: 'No Fact Park', kind: 'outdoors' },
        { name: 'Odd Kind', kind: 'nightlife', fact: 'A bar.' },
      ],
    });
    expect(got).toEqual([
      {
        name: 'Old Mill Park',
        kind: 'signature',
        fact: 'The mill ruins date from 1839.',
        url: 'https://www.roswellgov.com/parks/old-mill',
        quote: 'the mill was built in 1839 on Vickery Creek',
      },
    ]);
  });
  it('reads nothing from an answer without a list', () => {
    expect(parseHighlights(null)).toEqual([]);
    expect(parseHighlights({ highlights: 'none' })).toEqual([]);
  });
});

describe('highlightsOf', () => {
  it('prefers the checked list the profile step wrote', () => {
    const resolve = { highlights: [{ name: 'A', kind: 'outdoors', fact: 'f' }] };
    const profile = { highlights: [{ name: 'A', kind: 'outdoors', fact: 'f', verified: true }] };
    expect(highlightsOf({ resolve })[0]?.verified).toBeUndefined();
    expect(highlightsOf({ resolve, profile })[0]?.verified).toBe(true);
    expect(highlightsOf(null)).toEqual([]);
  });
});

describe('highlightCoverage', () => {
  const photo = (usable: boolean, source = 'google_places') => ({ usable, source });
  const park = { name: 'Azalea Park', kind: 'outdoors' as const, fact: 'f', place_id: 'g1' };
  it('is ready with three usable photos, and counts them by source', () => {
    const [row] = highlightCoverage(
      [{ ...park, verified: true }],
      new Map([['g1', [photo(true), photo(true, 'city_site'), photo(true), photo(false)]]]),
      true,
    );
    expect(row).toMatchObject({
      chapter: 'outdoor',
      photos: 4,
      usable: 3,
      ready: true,
      missing: null,
      sources: { google_places: 3, city_site: 1 },
    });
  });
  it('says what is missing: the place, the photos, or the fact', () => {
    const photos = new Map([['g1', [photo(true), photo(true)]]]);
    expect(highlightCoverage([{ ...park, place_id: null }], photos, false)[0]?.missing).toBe(
      'not found on the map',
    );
    expect(highlightCoverage([park], photos, false)[0]).toMatchObject({
      ready: false,
      missing: '2 usable photos — needs 3',
    });
    const three = new Map([['g1', [photo(true), photo(true), photo(true)]]]);
    expect(highlightCoverage([park], three, true)[0]).toMatchObject({
      ready: true,
      missing: 'its page does not say the fact — shown, not said',
    });
  });
  it('shows a school with one photo', () => {
    const school = {
      name: 'Roswell High School',
      kind: 'schools' as const,
      fact: 'f',
      place_id: 's',
    };
    expect(highlightCoverage([school], new Map([['s', [photo(true)]]]), false)[0]?.ready).toBe(
      true,
    );
  });
});

describe('homesPlaceId', () => {
  it("is the same for a neighbourhood however it is spelled's punctuation", () => {
    expect(homesPlaceId('c1', "Martin's Landing")).toBe('percho:city:c1:homes:martin-s-landing');
  });
});

describe('sectionOrder', () => {
  it('names the sections in the order the film tells them', () => {
    expect(
      sectionOrder(
        ['overview', 'history', 'outdoor', 'downtown', 'schools', 'homes', 'commute'].map(
          (chapter) => ({ chapter }),
        ),
      ),
    ).toEqual(['Overview', 'Life', 'Schools', 'Homes', 'Commute']);
  });
});

describe('copiesOf', () => {
  const p = (id: string, dhash: string | null, score: number, hash: string | null = null) => ({
    id,
    hash,
    dhash,
    score,
    width: 1600,
    height: 1200,
  });
  it('finds a copy by its picture, whatever its bytes or place, and keeps the better one', () => {
    const copies = copiesOf([
      p('a', 'ffff0000ffff0000', 0.6),
      p('b', 'ffff0000ffff0007', 0.9),
      p('c', '0000ffff0000ffff', 0.8),
      p('d', null, 0.5, 'h1'),
      p('e', null, 0.4, 'h1'),
    ]);
    expect([...copies]).toEqual([
      ['a', 'b'],
      ['e', 'd'],
    ]);
  });
  it('keeps two pictures twelve bits apart — the closest different photos measured', () => {
    expect(copiesOf([p('a', '0000000000000fff', 0.5), p('b', '0000000000000000', 0.6)]).size).toBe(
      0,
    );
    expect(fingerprintDistance('0000000000000fff', '0000000000000000')).toBe(12);
  });
});

describe('sceneGroups', () => {
  const p = (id: string, description: string, score: number) => ({
    id,
    description,
    score,
    width: 1600,
    height: 1200,
  });
  it('groups a scene, best first, and drops nothing', () => {
    const groups = sceneGroups(
      [
        p('a', 'A waterfall pours over a stone dam beside the brick ruins of a mill', 0.6),
        p('c', 'A stone dam with a waterfall beside brick mill ruins in summer', 0.8),
        p('d', 'A covered wooden footbridge crossing the creek among trees', 0.7),
      ],
      'Old Mill Park',
    );
    expect(groups.get('c')).toEqual({ scene: 'c', rank: 1 });
    expect(groups.get('a')).toEqual({ scene: 'c', rank: 2 });
    expect(groups.get('d')).toEqual({ scene: 'd', rank: 1 });
  });
});

describe('describesNoPlace', () => {
  it('refuses traffic, a gas station and an information board, not a school sign', () => {
    expect(describesNoPlace('View of traffic on Georgia 400 near exit 15')).toBe(true);
    expect(describesNoPlace('QuikTrip gas station and convenience store at night')).toBe(true);
    expect(describesNoPlace('Informational signage for Old Mill Park')).toBe(true);
    expect(describesNoPlace('Exterior view of Centennial High School sign and main entrance')).toBe(
      false,
    );
    expect(describesNoPlace('Canada geese on the edge of the river at Azalea Park')).toBe(true);
    expect(describesNoPlace('A charming boutique store set in a converted historic house')).toBe(
      true,
    );
    expect(
      describesNoPlace('Exterior facade of the Buford Gallery in the Roswell Historic District'),
    ).toBe(true);
    expect(describesNoPlace('Storefront exterior of Canton Street Farmers Market')).toBe(true);
    expect(describesNoPlace('Exterior view of the Roswell Cultural Arts Center with a sign')).toBe(
      false,
    );
    expect(describesNoPlace('A wooden boardwalk winding along the river at Azalea Park')).toBe(
      false,
    );
    // Roswell's City Hall line played its floor directory (phase872).
    expect(describesNoPlace('Directory sign for Roswell City Hall')).toBe(true);
  });
  it('refuses a sign, a marker, a scoreboard or a drawing as the place (phase1022)', () => {
    expect(describesNoPlace('Historical marker sign for the Hoschton Train Depot')).toBe(true);
    expect(describesNoPlace('Historic Downtown Dacula sign located by railroad tracks')).toBe(true);
    expect(
      describesNoPlace('Stone entrance monument sign for the Creekside Village community'),
    ).toBe(true);
    expect(describesNoPlace('illuminated scoreboard at Archer High School stadium at night')).toBe(
      true,
    );
    expect(
      describesNoPlace('Architectural elevation drawing of the Old Block House in Hoschton'),
    ).toBe(true);
    expect(describesNoPlace('Architectural rendering of the new Concourse D')).toBe(true);
    expect(describesNoPlace('A basket filled with various fresh, colorful vegetables')).toBe(true);
    // phase1022.3 — Acworth's board.
    expect(
      describesNoPlace('Exterior view of McCall Primary School seen from a moving vehicle.'),
    ).toBe(true);
    expect(
      describesNoPlace(
        'A wall display in McCall Primary School featuring a portrait of Mr. Price and historical plaques',
      ),
    ).toBe(true);
    expect(
      describesNoPlace('Art displayed on a school wall featuring a Dr. Seuss painting and a flag'),
    ).toBe(true);
    // A building with a sign on it is still the building.
    expect(
      describesNoPlace(
        'Exterior view of Dacula Middle School featuring the brick facade and a marquee sign.',
      ),
    ).toBe(false);
    expect(
      describesNoPlace(
        'The historic train depot in Hoschton, Georgia, featuring its signature hanging name sign.',
      ),
    ).toBe(false);
  });
});

describe('overlaidWords (phase1022.3)', () => {
  it('refuses words over the picture unless the enhance job took them off', () => {
    const cherokee =
      'Aerial view of Cherokee Bluff High School campus with overlaid text and logo.';
    expect(overlaidWords(cherokee, null)).toBe(true);
    expect(overlaidWords(cherokee, { text_removed: { by: 'crop+lama' } })).toBe(false);
    expect(
      overlaidWords('Graphic overlay of school district news over a school building', {}),
    ).toBe(true);
    expect(
      overlaidWords('Exterior view of Dacula Middle School featuring a marquee sign.', null),
    ).toBe(false);
  });
});

describe('fillsTheFrame (phase1022)', () => {
  it('refuses a banner too short for a 9:16 frame, keeps a listing aerial', () => {
    expect(fillsTheFrame(1400, 400)).toBe(false);
    expect(fillsTheFrame(1024, 575)).toBe(true);
    expect(fillsTheFrame(800, 1023)).toBe(true);
    expect(fillsTheFrame(null, null)).toBe(true);
  });
});

describe('streetWithPassersBy (phase872)', () => {
  it("keeps a street whose people are passing by — Roswell's downtown", () => {
    expect(
      streetWithPassersBy(
        'A streetscape view of historic brick storefronts, including a Public House restaurant, in downtown Roswell.',
        { people_prominence: 'midground' },
      ),
    ).toBe(true);
    expect(
      streetWithPassersBy(
        'A street view of Canton Street in Roswell, featuring historic brick buildings, restaurant patios, and pedestrians walking.',
        null,
      ),
    ).toBe(true);
  });
  it('still refuses a crowd, children, someone in front, or a place that is not a street', () => {
    expect(
      streetWithPassersBy('Crowded downtown street during a festival', {
        people_prominence: 'background',
      }),
    ).toBe(false);
    expect(streetWithPassersBy('Children crossing a downtown street', null)).toBe(false);
    expect(
      streetWithPassersBy('A street view with two diners at a table', {
        people_prominence: 'foreground',
      }),
    ).toBe(false);
    expect(
      streetWithPassersBy('Rowing crew on a misty lake', { people_prominence: 'midground' }),
    ).toBe(false);
  });
});

describe('describesPeople', () => {
  it('finds people in what the tagger saw', () => {
    expect(describesPeople('Several players on an artificial turf soccer field')).toBe(true);
    expect(describesPeople('Rowing crews and kayakers on the river beside a boardwalk')).toBe(true);
    expect(describesPeople('Children at a playground with a parent')).toBe(true);
  });
  it('takes an event for its crowd (phase1022)', () => {
    expect(
      describesPeople(
        'A classic car show taking place in front of the Hoschton City Hall building.',
      ),
    ).toBe(true);
    expect(describesPeople('A farmers market in progress on the town green')).toBe(true);
    expect(
      describesPeople('A man relaxing under a red umbrella at the Flowery Branch Farmers Market'),
    ).toBe(true);
    expect(
      describesPeople('Allatoona High School cheerleaders holding a team banner on the field'),
    ).toBe(true);
    expect(describesPeople('A stage on the event lawn beside the depot')).toBe(false);
  });
  it('leaves a place on its own alone', () => {
    expect(describesPeople('A visitor center beside a pond with a wooden deck')).toBe(false);
    expect(describesPeople('An empty soccer field with goals and floodlights')).toBe(false);
  });
});
