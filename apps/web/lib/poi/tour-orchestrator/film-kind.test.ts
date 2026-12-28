import { describe, expect, it } from 'vitest';
import { type FilmKind, filmKind, inParts, partsOf, regroup } from './film-kind';

const kindOf = (
  bucket: string,
  primaryType: string | null,
  name = 'A place',
  types: string[] = [],
) => filmKind({ bucket, primaryType, types, name });

describe('filmKind', () => {
  it('follows the page where the page has an answer, errands among the shops', () => {
    expect(kindOf('amenities', 'park')).toBe('own');
    expect(kindOf('schools', 'primary_school')).toBe('schools');
    expect(kindOf('outdoor', 'park')).toBe('outdoors');
    expect(kindOf('dining', 'mexican_restaurant')).toBe('eat');
    expect(kindOf('daily_errands', 'supermarket')).toBe('shop');
    expect(kindOf('shopping', 'shopping_mall')).toBe('shop');
    expect(kindOf('fitness', 'gym')).toBe('do');
  });

  it('gives a kind to what a page leaves off', () => {
    expect(kindOf('healthcare', 'hospital')).toBe('around');
    expect(kindOf('transit', 'train_station')).toBe('around');
    expect(kindOf('schools', 'university')).toBe('around');
    expect(kindOf('fitness', 'health')).toBe('do');
    expect(kindOf('shopping', 'farm', 'Alpharetta Farmers Market')).toBe('shop');
    expect(kindOf('dining', 'steak_house')).toBe('eat');
    expect(kindOf('nightlife', 'event_planning_service')).toBe('eat');
    expect(kindOf('', null)).toBe('do');
  });

  it('knows a grill from a venue, a rink from a park, and bike trails from a gym', () => {
    expect(kindOf('other', 'bar_and_grill', "Guston's Grille", ['event_venue'])).toBe('eat');
    expect(kindOf('kids', 'sports_complex', 'Hot Wheels Skate Center', ['park'])).toBe('do');
    expect(kindOf('outdoor', 'sports_activity_location', 'Blankets Creek Bike Trails')).toBe(
      'outdoors',
    );
    expect(kindOf('outdoor', 'sports_complex', 'Robinson Park Complex', ['park'])).toBe('outdoors');
  });
});

type Shot = { id: string; kind: FilmKind; place: string; name: string };
const shot = (id: string, kind: FilmKind, place: string, name = place): Shot => ({
  id,
  kind,
  place,
  name,
});
const ids = (shots: readonly Shot[]) => regroup(shots, (s) => s).map((s) => s.id);

describe('regroup', () => {
  it('puts each kind together, the film opening and ending as it did', () => {
    const film = [
      shot('gate', 'own', 'gate'),
      shot('pool', 'own', 'pool'),
      shot('gate2', 'own', 'gate'),
      shot('park', 'outdoors', 'park'),
      shot('high', 'schools', 'h', 'Lambert High School'),
      shot('tacos', 'eat', 'tacos'),
      shot('trail', 'outdoors', 'trail'),
      shot('lake', 'own', 'home'),
      shot('elem', 'schools', 'e', 'Sharon Elementary School'),
      shot('park2', 'outdoors', 'park'),
      shot('cafe', 'eat', 'cafe'),
      shot('home', 'own', 'home'),
    ];
    expect(ids(film)).toEqual([
      'gate',
      'pool',
      'gate2',
      'lake',
      'park',
      'park2',
      'trail',
      'elem',
      'high',
      'tacos',
      'cafe',
      'home',
    ]);
    expect([...ids(film)].sort()).toEqual(film.map((s) => s.id).sort());
  });

  it('never moves the first picture, though it is a high school', () => {
    const film = [
      shot('high', 'schools', 'h', 'Lambert High School'),
      shot('park', 'outdoors', 'park'),
      shot('pool', 'own', 'home'),
      shot('middle', 'schools', 'm', 'Riverwatch Middle School'),
      shot('elem', 'schools', 'e', 'Sharon Elementary School'),
    ];
    expect(ids(film)).toEqual(['high', 'elem', 'middle', 'park', 'pool']);
  });

  it('does not end a film on errands, unless it comes home', () => {
    const film = [
      shot('gate', 'own', 'home'),
      shot('park', 'outdoors', 'park'),
      shot('tacos', 'eat', 'tacos'),
      shot('elem', 'schools', 'e', 'Sharon Elementary School'),
      shot('depot', 'shop', 'depot'),
    ];
    expect(ids(film)).toEqual(['gate', 'park', 'elem', 'depot', 'tacos']);
    expect(ids([...film, shot('home', 'own', 'home')])).toEqual([
      'gate',
      'park',
      'tacos',
      'elem',
      'depot',
      'home',
    ]);
    // The kind a film opens on is not moved to its end.
    expect(ids([shot('gate', 'own', 'home'), shot('elem', 'schools', 'e')])).toEqual([
      'gate',
      'elem',
    ]);
  });

  it('leaves a film of the community alone as it is', () => {
    const film = [shot('a', 'own', 'home'), shot('b', 'own', 'home')];
    expect(ids(film)).toEqual(['a', 'b']);
  });
});

describe('parts', () => {
  it('are the runs of one kind', () => {
    expect(partsOf(['own', 'own', 'eat', 'schools', 'schools', 'own'])).toEqual([
      { kind: 'own', start: 0, end: 1 },
      { kind: 'eat', start: 2, end: 2 },
      { kind: 'schools', start: 3, end: 4 },
      { kind: 'own', start: 5, end: 5 },
    ]);
  });

  it('make a film of parts only when no kind comes back, but home at the end', () => {
    expect(inParts(['own', 'eat', 'eat', 'schools', 'own'])).toBe(true);
    expect(inParts(['own', 'eat', 'schools', 'eat'])).toBe(false);
    expect(inParts(['own', 'eat', 'own', 'schools'])).toBe(false);
    expect(inParts(['own', undefined])).toBe(false);
    expect(inParts([])).toBe(false);
  });
});
