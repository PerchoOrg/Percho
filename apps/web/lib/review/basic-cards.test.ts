import { wordsOf } from '@/app/review/words';
import { KINDS } from '@/lib/basic-cards/photos';
import { describe, expect, it, vi } from 'vitest';
import { basicPhotoChange, changeBasicPhoto, typedPattern } from './basic-cards';

describe('basic cards on /review', () => {
  it('looks a name up without the letters the filter reads as its own', () => {
    expect(typedPattern('Windward')).toBe('*Windward*');
    expect(typedPattern('St. Ives, (GA)')).toBe('*St* Ives* *GA**');
  });

  it('has a Chinese word for every kind of photograph', () => {
    for (const k of KINDS) expect(wordsOf('zh').basicKind(k)).not.toBe(k);
  });

  it('puts a cover on the card, and takes the choice away with a photograph taken off', () => {
    const now = '2026-12-30T23:45:00Z';
    expect(basicPhotoChange({ cover: true }, 'me', now)).toEqual({
      cover_at: now,
      cover_by: 'me',
      out_at: null,
      out_by: null,
    });
    expect(basicPhotoChange({ out: true }, 'me', now)).toEqual({
      cover_at: null,
      cover_by: null,
      out_at: now,
      out_by: 'me',
    });
    expect(basicPhotoChange({ out: false }, 'me', now)).toEqual({ out_at: null, out_by: null });
  });

  it('answers with the cover the card has after each tap', async () => {
    const rows = [
      { id: 'lake', kind: 'landmark', city_id: 'morrow' },
      { id: 'hall', kind: 'landmark', city_id: 'morrow' },
      { id: 'park', kind: 'landmark', city_id: 'morrow' },
      { id: 'elsewhere', kind: 'landmark', city_id: 'conley' },
    ].map((r) => ({ ...r, community_id: null, metro_area_id: null, out_at: null, cover_at: null }));
    type Row = Record<string, unknown>;
    // As much of the table as the two statements ask of it.
    const from = () => {
      const tests: ((r: Row) => boolean)[] = [];
      let set: Row = {};
      const q = {
        update: (v: Row) => {
          set = v;
          return q;
        },
        select: () => q,
        order: () => q,
        eq: (c: string, v: unknown) => {
          tests.push((r) => r[c] === v);
          return q;
        },
        is: (c: string, v: unknown) => {
          tests.push((r) => r[c] === v);
          return q;
        },
        // biome-ignore lint/suspicious/noThenProperty: the client's query is awaited itself
        then: (done: (got: { data: Row[]; error: null }) => void) => {
          const data = rows.filter((r) => tests.every((t) => t(r)));
          for (const r of data) Object.assign(r, set);
          done({ data, error: null });
        },
      };
      return q;
    };
    const sb = { from } as unknown as Parameters<typeof changeBasicPhoto>[0];
    vi.useFakeTimers();
    const tap = (id: string, change: Parameters<typeof changeBasicPhoto>[2]) => {
      vi.advanceTimersByTime(1000);
      return changeBasicPhoto(sb, id, change, 'me');
    };
    expect(await tap('park', { cover: true })).toEqual({ cover: 'park' });
    expect(await tap('hall', { cover: true })).toEqual({ cover: 'hall' });
    expect(await tap('hall', { out: true })).toEqual({ cover: 'park' });
    expect(await tap('hall', { out: false })).toEqual({ cover: 'park' });
    expect(await tap('park', { out: true })).toEqual({ cover: 'lake' });
    expect(await tap('none', { cover: true })).toBeNull();
    expect(rows[3]).toMatchObject({ out_at: null, cover_at: null });
    vi.useRealTimers();
  });
});
