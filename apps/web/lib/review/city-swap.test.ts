import { describe, expect, it } from 'vitest';
import { swapCityPhotos, swapMarked } from './city-swap';

const photo = (id: string, poiId: string, extra: Record<string, unknown> = {}) => ({
  id,
  poiId,
  usable: true,
  score: 1,
  ...extra,
});

const pool = [
  photo('aaaaaaaa-1', 'park', { scene: 'aaaaaaaa-1', sceneRank: 1 }),
  photo('aaaaaaaa-2', 'park', { scene: 'aaaaaaaa-1', sceneRank: 2 }),
  photo('aaaaaaaa-3', 'park', { scene: 'aaaaaaaa-3', sceneRank: 1 }),
  photo('bbbbbbbb-1', 'school'),
  photo('cccccccc-1', 'square'),
  photo('cccccccc-2', 'square', { usable: false }),
];

const lines = [
  {
    say: 'The park.',
    chapter: 'life',
    shots: [{ photo: 'aaaaaaaa-1', label: 'Park', move: 'pan_lr', seedance: true }],
  },
  { say: 'The school and the square.', shots: [{ photo: 'bbbbbbbb' }, { photo: 'cccccccc-1' }] },
];

describe('swapCityPhotos', () => {
  it('leaves a script nobody marked as it is', () => {
    const out = swapCityPhotos(lines, new Set(), pool);
    expect(out.lines).toEqual(lines);
  });

  it('takes another photo of the same place, a different scene first, and keeps the label', () => {
    const out = swapCityPhotos(lines, new Set(['aaaaaaaa-1']), pool);
    expect(out.lines[0]?.shots).toEqual([{ photo: 'aaaaaaaa-3', label: 'Park' }]);
    expect(out.lines[0]?.say).toBe('The park.');
    expect(out.swapped).toEqual([{ from: 'aaaaaaaa-1', to: 'aaaaaaaa-3' }]);
  });

  it('resolves an eight-character reference to the photo it names', () => {
    const out = swapCityPhotos(lines, new Set(['bbbbbbbb-1']), pool);
    // The school has no other photo; its line keeps the square.
    expect(out.lines[1]?.shots).toEqual([{ photo: 'cccccccc-1' }]);
    expect(out.dropped).toEqual(['bbbbbbbb-1']);
  });

  it('holds a line’s only shot when its place has nothing else usable', () => {
    const one = [{ say: 'The square.', shots: [{ photo: 'cccccccc-1' }] }];
    const out = swapCityPhotos(one, new Set(['cccccccc-1']), pool);
    expect(out.lines[0]?.shots).toEqual([{ photo: 'cccccccc-1' }]);
    expect(out.held).toEqual(['cccccccc-1']);
  });
});

describe('swapMarked (phase1287)', () => {
  const marks =
    (...ids: string[]) =>
    async (asked: string[]) =>
      asked.filter((id) => ids.includes(id));

  it('leaves a film with no marked photo as it is, asking of each photo once', async () => {
    const asked: string[] = [];
    const out = await swapMarked(lines, pool, async (ids) => {
      asked.push(...ids);
      return [];
    });
    expect(out.lines).toEqual(lines);
    expect(out.marked).toEqual([]);
    expect(asked).toEqual(['aaaaaaaa-1', 'bbbbbbbb-1', 'cccccccc-1']);
  });

  it('looks at the photo swapped in too, until one is clean', async () => {
    const out = await swapMarked(lines, pool, marks('aaaaaaaa-1', 'aaaaaaaa-3'));
    // -3 is another scene, so it comes first; marked as well, it gives way to -2.
    expect(out.lines[0]?.shots[0]?.photo).toBe('aaaaaaaa-2');
    expect(out.marked).toEqual(['aaaaaaaa-1', 'aaaaaaaa-3']);
  });

  it('drops the shot where its place has nothing else and the line keeps another', async () => {
    const out = await swapMarked(lines, pool, marks('bbbbbbbb-1'));
    expect(out.lines[1]?.shots.map((s) => s.photo)).toEqual(['cccccccc-1']);
    expect(out.dropped).toEqual(['bbbbbbbb-1']);
    expect(out.held).toEqual([]);
  });

  // Holly Springs v3, 2026-12-30: the look came first, and the photo swapped in for
  // a refused one was a competitor's.
  it('swaps what was refused first, and looks at what it put in its place', async () => {
    const asked: string[] = [];
    const out = await swapMarked(
      lines,
      pool,
      (ids) => {
        asked.push(...ids);
        return marks('aaaaaaaa-3')(ids);
      },
      new Set(['aaaaaaaa-1']),
    );
    expect(out.lines[0]?.shots).toEqual([{ photo: 'aaaaaaaa-2', label: 'Park' }]);
    expect(out.swapped).toEqual([
      { from: 'aaaaaaaa-1', to: 'aaaaaaaa-3' },
      { from: 'aaaaaaaa-3', to: 'aaaaaaaa-2' },
    ]);
    // The refused one is no competitor's, and is not looked at.
    expect(out.marked).toEqual(['aaaaaaaa-3']);
    expect(asked).toEqual(['aaaaaaaa-3', 'bbbbbbbb-1', 'cccccccc-1', 'aaaaaaaa-2']);
  });

  it('says a line it cannot mend: the plan then stops on the refused photo', async () => {
    const one = [{ say: 'The square.', shots: [{ photo: 'cccccccc-1' }] }];
    const out = await swapMarked(one, pool, marks('cccccccc-1'));
    expect(out.held).toEqual(['cccccccc-1']);
    expect(out.marked).toEqual(['cccccccc-1']);
  });
});
