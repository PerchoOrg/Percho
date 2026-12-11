import type { AroundDTO, AroundPlaceDTO } from '@/lib/communities/around';
import { describe, expect, it } from 'vitest';
import { alsoHereLine, logoFor, shapeExplore, takeTurns, toolGroups } from './explore';

const place = (id: string, extra: Partial<AroundPlaceDTO> = {}): AroundPlaceDTO => ({
  id,
  name: `Place ${id}`,
  distance: '0.7 mi',
  lat: 34,
  lng: -84,
  photoUrl: `https://www.percho.co/api/photo/around/${id}.jpg`,
  ...extra,
});

const community: AroundDTO = {
  community: { name: 'Avensong', lat: 34.1, lng: -84.2 },
  kinds: [
    { key: 'eat', label: 'Eat & drink', places: [place('a', { alsoHere: ['X', 'Y', 'Z'] })] },
    { key: 'outdoors', label: 'Outdoors', places: [place('b')] },
  ],
  filmPlaces: [place('b'), place('f')],
  links: [
    { label: 'Redfin', url: 'https://www.redfin.com/x', group: 'Homes' },
    { label: 'HOA', url: 'https://avensong.org' },
    { label: 'Crime map', url: 'https://example.com/crime', group: 'Safety' },
  ],
};

describe('shapeExplore (phase923)', () => {
  it("draws a community's places with their distance, and its heart", () => {
    const out = shapeExplore(community);
    expect(out.highlights.map((h) => h.kind)).toEqual(['Eat & drink', 'Outdoors']);
    expect(out.highlights[0]?.places[0]).toMatchObject({
      id: 'a',
      distance: '0.7 mi',
      alsoHere: 'X, Y +1',
    });
    expect(out.map.home).toEqual({ lat: 34.1, lng: -84.2 });
    expect(out.map.limits).toEqual([]);
  });

  it("pins the page's places, then the film's own not already listed", () => {
    expect(shapeExplore(community).map.pins.map((p) => p.id)).toEqual(['a', 'b', 'f']);
  });

  it('gives a city no distances and no heart, and its limits', () => {
    const limits = [
      { lat: 1, lng: 1 },
      { lat: 1, lng: 2 },
      { lat: 2, lng: 2 },
    ];
    const out = shapeExplore({
      ...community,
      scope: 'city',
      region: { limits, anchors: [] },
    });
    expect(out.highlights[0]?.places[0]?.distance).toBeNull();
    expect(out.map.home).toBeNull();
    expect(out.map.limits).toEqual(limits);
  });

  it('has no Tools for a place with no links', () => {
    const { links: _links, ...bare } = community;
    expect(shapeExplore(bare).tools).toEqual([]);
  });
});

describe('toolGroups', () => {
  it("files links under the app's headings, in its order, an unheaded one as the community's", () => {
    const groups = toolGroups(community.links);
    expect(groups.map((g) => g.group)).toEqual(['Community', 'Homes', 'Safety']);
    expect(groups[1]?.links[0]).toEqual({
      label: 'Redfin',
      url: 'https://www.redfin.com/x',
      icon: 'https://www.google.com/s2/favicons?domain=redfin.com&sz=64',
    });
  });

  it('keeps a heading it does not know, after the known ones', () => {
    const groups = toolGroups([
      { label: 'A', url: 'https://a.com', group: 'Other' },
      { label: 'B', url: 'https://b.com', group: 'City' },
    ]);
    expect(groups.map((g) => g.group)).toEqual(['City', 'Other']);
  });
});

describe('logoFor', () => {
  it('reads the icon by host, and none for a link that is not https', () => {
    expect(logoFor('https://hazards-fema.maps.arcgis.com/x')).toBe(
      'https://www.google.com/s2/favicons?domain=fema.gov&sz=64',
    );
    expect(logoFor('http://plain.example.com')).toBeNull();
  });
});

describe('alsoHereLine', () => {
  it('names two and counts the rest', () => {
    expect(alsoHereLine(['A', 'B'])).toBe('A, B');
    expect(alsoHereLine([])).toBeNull();
  });
});

describe('takeTurns (phase926)', () => {
  it('takes the first of each group, then the second, up to the most', () => {
    expect(takeTurns([['a1', 'a2', 'a3'], ['b1'], ['c1', 'c2']], 4)).toEqual([
      'a1',
      'b1',
      'c1',
      'a2',
    ]);
  });
  it('stops when the groups run out', () => {
    expect(takeTurns([['a1'], [], ['c1']], 8)).toEqual(['a1', 'c1']);
    expect(takeTurns([], 8)).toEqual([]);
  });
});
