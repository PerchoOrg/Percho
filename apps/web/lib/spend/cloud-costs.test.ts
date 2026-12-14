import { describe, expect, it } from 'vitest';
import { type CloudCostRow, cloudByDay, monthToDate, parsePulled } from './cloud-costs';

const GEMINI = '7639f9c6-ef65-4242-81cd-479fde663fbd';

const message = (budgetId: string, body: object | string, publishTime: string, ackId = 'a1') => ({
  ackId,
  message: {
    data: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)).toString('base64'),
    attributes: { budgetId, schemaVersion: '1.0' },
    publishTime,
  },
});

describe('parsePulled', () => {
  it('reads our budgets and acknowledges everything', () => {
    const out = parsePulled([
      message(
        GEMINI,
        {
          budgetDisplayName: 'Percho dashboard · Gemini API',
          costAmount: 219.9,
          costIntervalStart: '2026-12-01T08:00:00Z',
          budgetAmount: 100000,
          currencyCode: 'USD',
        },
        '2026-12-13T23:00:00Z',
        'a1',
      ),
      message(
        'someone-elses-budget',
        { costAmount: 1, costIntervalStart: 'x' },
        '2026-12-13T23:00:00Z',
        'a2',
      ),
      message(GEMINI, 'not json', '2026-12-13T23:00:00Z', 'a3'),
    ]);
    expect(out.ackIds).toEqual(['a1', 'a2', 'a3']);
    expect(out.rows).toEqual([
      {
        budget: 'gemini-api',
        cost_mtd: 219.9,
        currency: 'USD',
        period_start: '2026-12-01',
        published_at: '2026-12-13T23:00:00Z',
      },
    ]);
    expect(parsePulled({ nope: true })).toEqual({ ackIds: [], rows: [] });
  });
});

const row = (
  budget: CloudCostRow['budget'],
  cost_mtd: number,
  published_at: string,
  period_start = '2026-12-01',
): CloudCostRow => ({ budget, cost_mtd, currency: 'USD', period_start, published_at });

describe('cloudByDay', () => {
  it('turns running totals into what each day added', () => {
    const rows = [
      // Noon Eastern each day.
      row('gemini-api', 200, '2026-12-13T17:00:00Z'),
      row('google-maps', 100, '2026-12-13T17:00:00Z'),
      row('all-google', 310, '2026-12-13T17:00:00Z'),
      row('gemini-api', 230, '2026-12-14T17:00:00Z'),
      row('gemini-api', 260, '2026-12-14T22:00:00Z'),
      row('google-maps', 120, '2026-12-14T22:00:00Z'),
      row('all-google', 395, '2026-12-14T22:00:00Z'),
    ];
    expect(cloudByDay(rows, ['2026-12-12', '2026-12-13', '2026-12-14'])).toEqual([
      { day: '2026-12-12', gemini: null, maps: null, other: null },
      // The first figure has nothing before it to subtract.
      { day: '2026-12-13', gemini: null, maps: null, other: null },
      { day: '2026-12-14', gemini: 60, maps: 20, other: 5 },
    ]);
  });

  it('starts over with a new month', () => {
    const rows = [
      row('gemini-api', 900, '2026-12-31T20:00:00Z'),
      row('gemini-api', 12, '2027-01-01T20:00:00Z', '2027-01-01'),
    ];
    expect(cloudByDay(rows, ['2027-01-01'])[0]?.gemini).toBe(12);
  });
});

describe('monthToDate', () => {
  it('takes each budget’s newest figure in the newest month', () => {
    const rows = [
      row('gemini-api', 900, '2026-12-31T20:00:00Z'),
      row('gemini-api', 12, '2027-01-01T20:00:00Z', '2027-01-01'),
      row('all-google', 20, '2027-01-01T21:00:00Z', '2027-01-01'),
    ];
    expect(monthToDate(rows)).toEqual({
      period: '2027-01-01',
      at: '2027-01-01T21:00:00Z',
      gemini: 12,
      maps: 0,
      all: 20,
    });
    expect(monthToDate([])).toBeNull();
    // Before the account's own budget publishes, its total is the two projects'.
    expect(
      monthToDate([
        row('gemini-api', 308.21, '2026-12-14T01:15:00Z'),
        row('google-maps', 198.36, '2026-12-14T01:16:00Z'),
      ])?.all,
    ).toBeCloseTo(506.57);
  });
});
