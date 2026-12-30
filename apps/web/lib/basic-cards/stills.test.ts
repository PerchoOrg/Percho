import { expect, it } from 'vitest';
import type { Still } from './card';
import { coverPhoto } from './stills';

const still = (id: string): Still => ({ id, url: id, thumbUrl: id, label: id });

it('an Explore page shows the cover and none of the others', () => {
  expect(coverPhoto([still('lake'), still('gate'), still('pool')]).map((p) => p.name)).toEqual([
    'lake',
  ]);
  expect(coverPhoto([])).toEqual([]);
});
