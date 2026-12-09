import { describe, expect, it } from 'vitest';
import { sectionOrder } from './chapters';
import {
  HIGHLIGHT_KINDS,
  HIGHLIGHT_PARTS,
  buildCityHighlightsPrompt,
  highlightCoverage,
  highlightsFromStory,
  highlightsOf,
  homesPlaceId,
  parseHighlights,
  researchedHighlights,
} from './highlights';
import { describesPeople, oneOfEach } from './photo-pool';

const roswell = { name: 'Roswell', state: 'GA', lat: 34.0232, lng: -84.3616 };

describe('buildCityHighlightsPrompt', () => {
  it('asks every kind once across the two questions', () => {
    const asked = Object.values(HIGHLIGHT_PARTS).flat();
    expect([...asked].sort()).toEqual([...HIGHLIGHT_KINDS].sort());
    for (const [part, kinds] of Object.entries(HIGHLIGHT_PARTS)) {
      const prompt = buildCityHighlightsPrompt(roswell, part as keyof typeof HIGHLIGHT_PARTS);
      for (const kind of kinds) expect(prompt).toContain(`${kind} —`);
    }
  });
  it('asks for the page-after-the-film places only when given the ask', () => {
    expect(buildCityHighlightsPrompt(roswell, 'identity')).not.toContain('"known"');
    expect(buildCityHighlightsPrompt(roswell, 'living', 'KNOWN — …')).toContain('"known"');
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
    // The profile step checks what research found, never its own last answer.
    expect(researchedHighlights({ resolve, profile })[0]?.verified).toBeUndefined();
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

describe('oneOfEach', () => {
  const p = (id: string, hash: string | null, description: string) => ({ id, hash, description });
  it('drops a second copy of a picture and a second photo of one scene', () => {
    const dropped = oneOfEach(
      [
        p('a', 'h1', 'A waterfall pours over a stone dam beside the brick ruins of a mill'),
        p('b', 'h1', 'Something else entirely'),
        p('c', 'h3', 'A stone dam with a waterfall beside brick mill ruins in summer'),
        p('d', 'h4', 'A covered wooden footbridge crossing the creek among trees'),
      ],
      'Old Mill Park',
      new Set(),
    );
    expect([...dropped.keys()]).toEqual(['b', 'c']);
  });
  it('knows a picture another place already holds', () => {
    const seen = new Set(['h1']);
    expect(oneOfEach([p('a', 'h1', 'A lawn')], 'Town Square', seen).has('a')).toBe(true);
  });
});

describe('describesPeople', () => {
  it('finds people in what the tagger saw', () => {
    expect(describesPeople('Several players on an artificial turf soccer field')).toBe(true);
    expect(describesPeople('Rowing crews and kayakers on the river beside a boardwalk')).toBe(true);
    expect(describesPeople('Children at a playground with a parent')).toBe(true);
  });
  it('leaves a place on its own alone', () => {
    expect(describesPeople('A visitor center beside a pond with a wooden deck')).toBe(false);
    expect(describesPeople('An empty soccer field with goals and floodlights')).toBe(false);
  });
});

describe('highlightsFromStory', () => {
  it("turns the direction's places into highlights the fetch steps read", () => {
    const got = highlightsFromStory({
      highlights: [
        {
          id: 'H1',
          name: 'Old Mill Park',
          chapter: 'signature',
          why: 'Where the town began.',
          facts: [{ text: 'The mill ruins date from 1839.', url: 'https://x.gov/mill' }],
          shots: ['the brick ruins'],
        },
        {
          id: 'H2',
          name: "Martin's Landing",
          chapter: 'homes',
          why: 'Lakes.',
          facts: [],
          shots: [],
        },
        {
          id: 'H3',
          name: 'Georgia 400',
          chapter: 'commute',
          why: 'The road south.',
          facts: [],
          shots: [],
        },
      ],
    });
    expect(got.map((h) => [h.name, h.kind, h.fact, h.story_id])).toEqual([
      ['Old Mill Park', 'signature', 'The mill ruins date from 1839.', 'H1'],
      ["Martin's Landing", 'homes', 'Lakes.', 'H2'],
      ['Georgia 400', 'commute', 'The road south.', 'H3'],
    ]);
    expect(got[0]?.shots).toEqual(['the brick ruins']);
  });
  it("reads the fetch's highlights when the profile ran first and checked none", () => {
    const resolve = { highlights: [{ name: 'A', kind: 'outdoors', fact: 'f' }] };
    expect(highlightsOf({ resolve, profile: { highlights: [] } })).toHaveLength(1);
  });
});
