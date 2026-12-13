import { describe, expect, it } from 'vitest';
import { swapCityPhotos } from './city-swap';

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
