import { describe, expect, it } from 'vitest';
import { spendRows } from './ledgers';

const line = (o: object) => JSON.stringify(o);

describe('spendRows', () => {
  it('adds up each ledger per Eastern day and item', () => {
    const rows = spendRows(
      {
        claude: [
          line({
            at: '2026-12-13T15:00:00Z',
            label: 'research abc',
            model: 'claude-opus-5-5',
            ok: true,
            cost: 0.8,
          }),
          line({
            at: '2026-12-13T16:00:00Z',
            label: 'research def',
            model: 'claude-opus-5-5',
            ok: true,
            cost: 0.7,
          }),
        ].join('\n'),
        gemini: [
          line({
            at: '2026-12-13T15:00:00Z',
            label: 'tag',
            model: 'gemini-9-unknown',
            ok: true,
          }),
          // Written before its model had a price: priced from its tokens.
          line({
            at: '2026-12-13T15:00:00Z',
            label: 'tag',
            model: 'gemini-3.1-flash-lite',
            ok: true,
            input: 1_000_000,
            output: 100_000,
            thinking: 0,
          }),
          line({
            at: '2026-12-13T15:00:01Z',
            label: 'script x',
            model: 'gemini-4-carbon',
            ok: true,
            cost: 0.25,
          }),
          line({
            at: '2026-12-13T15:00:02Z',
            label: 'script y',
            model: 'gemini-4-carbon',
            ok: false,
          }),
        ].join('\n'),
        places: [
          line({ at: '2026-12-13T15:00:00Z', method: 'GetPhotoMedia', step: 'photos', place: 'a' }),
          line({ at: '2026-12-13T15:00:00Z', method: 'GetPhotoMedia', step: 'photos', place: 'b' }),
          line({ at: '2026-12-13T15:00:00Z', method: 'Brand new', step: null, place: null }),
        ].join('\n'),
      },
      '2026-12-01',
    );
    const by = (item: string) => rows.find((r) => r.item === item);
    expect(by('research · claude-opus-5-5')).toMatchObject({ calls: 2, usd: 1.5, unpriced: 0 });
    expect(by('tag · gemini-9-unknown')).toMatchObject({ calls: 1, usd: 0, unpriced: 1 });
    expect(by('tag · gemini-3.1-flash-lite')).toMatchObject({ calls: 1, usd: 0.4, unpriced: 0 });
    // A failed call without a cost billed nothing — not an unpriced call.
    expect(by('script · gemini-4-carbon')).toMatchObject({
      calls: 2,
      failed: 1,
      usd: 0.25,
      unpriced: 0,
    });
    expect(by('GetPhotoMedia · photos')).toMatchObject({
      provider: 'google-maps',
      calls: 2,
      usd: 0.014,
    });
    expect(by('Brand new · no step')).toMatchObject({ unpriced: 1, usd: 0 });
  });

  it('dates a call by its Eastern day and leaves out days before `since`', () => {
    const rows = spendRows(
      {
        claude: [
          // 02:00 UTC on the 14th is the evening of the 13th in Atlanta.
          line({ at: '2026-12-14T02:00:00Z', label: 'x', model: 'm', ok: true, cost: 1 }),
          line({ at: '2026-12-01T12:00:00Z', label: 'x', model: 'm', ok: true, cost: 1 }),
        ].join('\n'),
        gemini: '{"at": "2026-12-13T1', // half-written
        places: '',
      },
      '2026-12-10',
    );
    expect(rows).toEqual([
      {
        day: '2026-12-13',
        provider: 'claude',
        item: 'x · m',
        calls: 1,
        failed: 0,
        unpriced: 0,
        usd: 1,
      },
    ]);
  });
});
