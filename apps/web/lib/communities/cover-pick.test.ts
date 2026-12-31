import { describe, expect, it } from 'vitest';
import { type CoverPhotoTags, coverStands, isImportedCover, pickCoverPhotoId } from './cover-pick';

const own = (photo_id: string, label: string) => ({ photo_id, bucket: 'amenities', label });

function pick(
  shots: Array<{ photo_id: string; bucket: string; label: string }>,
  tags: Record<string, CoverPhotoTags>,
) {
  return pickCoverPhotoId(shots, (id) => tags[id]);
}

describe('pickCoverPhotoId', () => {
  it('passes over the entrance the film opens on', () => {
    expect(
      pick([own('sign', 'Edinburgh Entrance'), own('club', 'Edinburgh Clubhouse')], {
        sign: { dominant_subject: 'building_facade', emotional_weight: 0.9 },
        club: { dominant_subject: 'building_facade', emotional_weight: 0.6 },
      }),
    ).toBe('club');
  });

  it('prefers water and greens to a building, whatever their weight', () => {
    expect(
      pick([own('club', 'Clubhouse'), own('lake', 'Lake')], {
        club: { dominant_subject: 'building_facade', emotional_weight: 0.9 },
        lake: { dominant_subject: 'nature', emotional_weight: 0.5 },
      }),
    ).toBe('lake');
  });

  it('takes the heavier of two alike, and the earlier on a tie', () => {
    const tags = {
      a: { dominant_subject: 'open_space', emotional_weight: 0.7 },
      b: { dominant_subject: 'open_space', emotional_weight: 0.8 },
      c: { dominant_subject: 'open_space', emotional_weight: 0.8 },
    };
    expect(pick([own('a', 'Pool'), own('b', 'Pool'), own('c', 'Courts')], tags)).toBe('b');
  });

  it('never picks people close up, a sign, an interior, a street or homes', () => {
    expect(
      pick(
        [
          own('swimmers', 'Pool'),
          own('board', 'Amenities'),
          own('gym', 'Fitness Center'),
          own('road', 'Green Space'),
          own('houses', 'Bellmoore Park Neighborhood'),
          own('courts', 'Courts'),
        ],
        {
          swimmers: { dominant_subject: 'open_space', people_prominence: 'midground' },
          board: { dominant_subject: 'open_space', primary_category: 'signage' },
          gym: { dominant_subject: 'interior_close' },
          road: { dominant_subject: 'street_perspective' },
          houses: { dominant_subject: 'building_facade' },
          courts: { dominant_subject: 'open_space', people_prominence: 'background' },
        },
      ),
    ).toBe('courts');
  });

  it('leaves the surrounding places out', () => {
    expect(
      pick(
        [{ photo_id: 'park', bucket: 'outdoor', label: 'Sims Lake Park' }, own('pool', 'Pool')],
        {
          park: { dominant_subject: 'nature', emotional_weight: 1 },
          pool: { dominant_subject: 'open_space' },
        },
      ),
    ).toBe('pool');
  });

  it('falls back to the first shot when nothing qualifies', () => {
    expect(
      pick([own('sign', 'Entrance'), own('map', 'Neighborhood')], {
        sign: { dominant_subject: 'signage' },
        map: { dominant_subject: 'signage' },
      }),
    ).toBe('sign');
    expect(pick([], {})).toBeNull();
  });

  it('falls back to a shot of its own before the town the film opens on', () => {
    const town = { photo_id: 'town', bucket: 'outdoor', label: 'Decatur' };
    expect(pick([town, own('row', 'New Talley Station Neighborhood')], {})).toBe('row');
    expect(pick([town], {})).toBe('town');
  });
});

describe('isImportedCover', () => {
  it('is the cover the community came with, not one of its own shots', () => {
    expect(isImportedCover('nextdoor/chestnut-hill-2.jpg')).toBe(true);
    expect(isImportedCover('b7ff8a76-9d18-4e61-a82e-504b2d8d1d68/1f2e.jpg')).toBe(false);
    expect(isImportedCover(null)).toBe(false);
  });
});

describe('coverStands', () => {
  it('holds while the photograph it copies is in the film', () => {
    expect(coverStands('"a"', ['"b"', '"a"'])).toBe(true);
  });

  it('falls once that photograph has left the film', () => {
    expect(coverStands('"a"', ['"b"', undefined])).toBe(false);
  });

  it('is left alone when its own file could not be read', () => {
    expect(coverStands(undefined, ['"b"', undefined])).toBe(true);
  });
});
