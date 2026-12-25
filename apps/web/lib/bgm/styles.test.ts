import { describe, expect, it } from 'vitest';
import {
  BGM_STYLES,
  type PlaceForMusic,
  TRACKS_PER_STYLE,
  styledTrack,
  stylesForPlace,
} from './styles';

describe('styledTrack', () => {
  const all = BGM_STYLES.flatMap((s) =>
    Array.from({ length: TRACKS_PER_STYLE }, (_, n) => styledTrack(s, n)),
  );

  it('asks for no two tracks in the same words, and names none alike', () => {
    // The library had four "Maple Street" and five "Warm Welcome".
    expect(new Set(all.map((t) => t.brief)).size).toBe(all.length);
    expect(new Set(all.map((t) => t.title)).size).toBe(all.length);
  });

  it('gives a style every one of its leads', () => {
    for (const s of BGM_STYLES) {
      const briefs = Array.from({ length: TRACKS_PER_STYLE }, (_, n) => styledTrack(s, n).brief);
      for (const lead of s.leads) expect(briefs.some((b) => b.includes(lead))).toBe(true);
    }
  });
});

describe('stylesForPlace', () => {
  const place = (over: Partial<PlaceForMusic>): PlaceForMusic => ({
    own: ['Twin Oaks'],
    around: [],
    built: null,
    lotAcres: null,
    ageRule: false,
    onFoot: false,
    ...over,
  });

  it('hears the course, the lake and the farm in what a place shows of itself', () => {
    expect(stylesForPlace(place({ own: ['The Country Club Of The South'] }))).toContain(
      'string-quartet',
    );
    expect(stylesForPlace(place({ own: ['Windward', 'Windward Lake'] }))).toContain('harp-kalimba');
    expect(stylesForPlace(place({ lotAcres: 1.4 }))).toContain('country-strings');
  });

  it("does not take a neighbour's golf course for the place's own", () => {
    expect(stylesForPlace(place({ around: ['Chattahoochee Golf Club'] }))).toEqual([]);
  });

  it('lets a pool speak only where nothing rarer does', () => {
    const pool = ['Twin Oaks Pool'];
    expect(stylesForPlace(place({ own: pool }))).toEqual(['marimba', 'hand-drum']);
    expect(stylesForPlace(place({ own: [...pool, 'Twin Oaks Lake'] }))).toEqual([
      'harp-kalimba',
      'handpan',
    ]);
  });

  it('names only styles there are', () => {
    const keys = new Set(BGM_STYLES.map((s) => s.key));
    const every = stylesForPlace(
      place({
        own: ['Lake Farm Golf'],
        around: ['BeltLine'],
        ageRule: true,
        onFoot: true,
      }),
    ).concat(stylesForPlace(place({ own: ['Pool'], around: ['Downtown'], built: 1960 })));
    for (const s of every) expect(keys.has(s)).toBe(true);
  });
});
