import { describe, expect, it } from 'vitest';
import { type PickAsk, pickPrompt, plainest, readPicks } from './pick-pictures';

const shot = (photo_id: string, bucket: string, poi_id: string = bucket) => ({
  photo_id,
  poi_id,
  bucket,
});
type S = ReturnType<typeof shot>;
const stop = (id: string, bucket: string, photos: string[], over = {}) => ({
  id,
  home: false,
  name: id,
  shots: photos.map((p) => shot(p, bucket, id)),
  seen: photos.map((p) => `a picture of ${p}`),
  ...over,
});
const ask: PickAsk<S> = {
  name: 'Windward',
  city: 'Alpharetta',
  state: 'GA',
  stops: [
    stop('home', 'amenities', ['gate', 'street', 'roofs', 'lawn'], { home: true }),
    stop('own:Pool', 'amenities', ['pool', 'slide'], { own: true }),
    stop('park', 'outdoor', ['pond', 'path', 'swings', 'bench'], { away: '0.6 mi' }),
    stop('high', 'schools', ['front']),
  ],
  own: [
    { side: 'good', line: 'Fish on the lake', why: 'Owners may.', source: 'https://hoa.org' },
    { side: 'watch', line: 'No swimming', why: 'Its rules.', source: 'https://hoa.org' },
  ],
  room: 26,
};
const said = (open: string, ...show: string[]) => JSON.stringify({ open, show });
const every = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p11'];

describe('plainest', () => {
  const photo = (id: string, tags: object, size: [number, number] = [1600, 1000]) => ({
    id,
    tags,
    width: size[0],
    height: size[1],
  });
  const of = (p: ReturnType<typeof photo>) => p;
  const day = (id: string) => photo(id, { primary_category: 'landscape', description: 'A lawn.' });

  it('leaves out the upright, the rooms and the dark while three are left', () => {
    const upright = photo('upright', {}, [1000, 1600]);
    const room = photo('room', { primary_category: 'interior' });
    const night = photo('night', { description: 'The fields at night under lights.' });
    const all = [upright, room, night, day('a'), day('b'), day('c')];
    expect(plainest(all, of).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    // A diner known by its room keeps it: nothing better would be left.
    expect(plainest([room, day('a'), day('b')], of).map((p) => p.id)).toEqual(['room', 'a', 'b']);
  });

  it('goes by the view where a photograph has one', () => {
    const view = { shows: 'street', life: 'none', warped: false, opens: 'fair' };
    const dusk = photo('dusk', { view: { ...view, vantage: 'street', light: 'dusk' } });
    const inside = photo('inside', { view: { ...view, vantage: 'inside', light: 'day' } });
    expect(plainest([dusk, inside, day('a'), day('b'), day('c')], of)).toHaveLength(3);
  });

  it('does not take dark brown for the dark', () => {
    const sign = photo('sign', { description: 'A sign with dark brown letters.' });
    expect(plainest([sign, day('a'), day('b'), day('c')], of)).toHaveLength(4);
  });
});

describe('pickPrompt', () => {
  it('gives each picture by what it shows, and what the voice will have to tell', () => {
    const p = pickPrompt(ask);
    expect(p).toContain('(p1) a picture of gate');
    expect(p).toContain('Windward: own:Pool');
    expect(p).toContain('park [0.6 mi]');
    expect(p).toContain('- Fish on the lake');
    expect(p).not.toContain('No swimming');
    expect(p).toContain('About 26 in all');
  });
});

describe('readPicks', () => {
  it('opens on the one named, the rest in the order of the places', () => {
    const s = readPicks(said('p5', 'p11', 'p7', 'p1', 'p2', 'p3', 'p6', 'p8'), ask);
    expect(s?.shots.map((x) => x.photo_id)).toEqual([
      'pool',
      'gate',
      'street',
      'roofs',
      'slide',
      'pond',
      'path',
      'front',
    ]);
    expect(s?.problems).toEqual([]);
  });

  it('opens on its own gate where the gate is shown, whatever was named', () => {
    const named = {
      ...ask,
      stops: ask.stops.map((x) => ({
        ...x,
        shots: x.shots.map((sh) =>
          sh.photo_id === 'gate' ? { ...sh, poi_name: 'Windward Entrance' } : sh,
        ),
      })),
    };
    const ids = (text: string) => readPicks(text, named)?.shots.map((x) => x.photo_id) ?? [];
    expect(ids(said('p3', ...every)).slice(0, 3)).toEqual(['gate', 'street', 'roofs']);
    // Not chosen, it is not brought in.
    expect(ids(said('p3', ...every.slice(1)))[0]).toBe('roofs');
  });

  it('keeps three of a place, and all of the community itself', () => {
    const s = readPicks(said('p1', ...every, 'p10'), ask);
    const ids = s?.shots.map((x) => x.photo_id) ?? [];
    expect(ids.filter((id) => ['pond', 'path', 'swings', 'bench'].includes(id))).toHaveLength(3);
    expect(ids).toEqual(expect.arrayContaining(['gate', 'street', 'roofs', 'lawn']));
  });

  it('sends back a film that opens elsewhere, shows no school or is thin', () => {
    const s = readPicks(said('p7', 'p7', 'p1'), ask);
    const problems = s?.problems.join('; ') ?? '';
    expect(problems).toContain('opens on a picture of Windward itself, not park');
    expect(problems).toContain('no school is shown');
    expect(problems).toContain('2 pictures are chosen');
    // And opens on the community all the same.
    expect(s?.shots[0]?.photo_id).toBe('gate');
  });

  it('is null when it was no choice', () => {
    expect(readPicks('sorry', ask)).toBeNull();
    expect(readPicks(said('p99', 'p98'), ask)).toBeNull();
  });
});
