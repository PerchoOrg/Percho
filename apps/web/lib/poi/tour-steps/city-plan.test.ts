import { describe, expect, it } from 'vitest';
import { withoutPeople } from './city-plan';

describe('withoutPeople (phase1022.3)', () => {
  const line = (say: string, ...photos: string[]) => ({
    say,
    shots: photos.map((photo) => ({ photo })),
  });
  const people = (photo: string) => photo.startsWith('man');

  it('drops a photo of people from a line that keeps another', () => {
    const got = withoutPeople(
      [line('Falcons Training Camp.', 'facade01', 'man00001'), line('The depot.', 'depot001')],
      people,
    );
    expect(got.lines[0]?.shots.map((s) => s.photo)).toEqual(['facade01']);
    expect(got.lines[1]?.shots.map((s) => s.photo)).toEqual(['depot001']);
    expect(got.dropped).toEqual(['man00001']);
    expect(got.held).toEqual([]);
  });

  it('keeps a line whose only photos show people, and says so', () => {
    const got = withoutPeople([line('A market.', 'man00001', 'man00002')], people);
    expect(got.lines[0]?.shots).toHaveLength(2);
    expect(got.dropped).toEqual([]);
    expect(got.held[0]).toMatch(/line 1 .* only photos with people/);
  });
});
