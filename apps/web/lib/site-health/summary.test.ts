import { describe, expect, it } from 'vitest';
import {
  type CheckBucket,
  formatMs,
  formatUptime,
  minutesDown,
  outages,
  typical,
  uptime,
  worst,
} from './summary';

const bucket = (
  at: string,
  expected: number,
  up: number,
  feed: number | null = 900,
): CheckBucket => ({
  bucket: at,
  expected,
  up,
  feed_p50: feed,
  feed_p95: feed,
  db_p50: 20,
  db_p95: 40,
  total_p50: feed,
  total_p95: feed,
});

describe('site health summary', () => {
  const day = [
    bucket('2026-12-16T00:00:00Z', 15, 15),
    bucket('2026-12-16T00:15:00Z', 15, 12, 20000),
    bucket('2026-12-16T00:30:00Z', 15, 0, null),
    bucket('2026-12-16T00:45:00Z', 15, 16),
    bucket('2026-12-16T01:00:00Z', 15, 14),
  ];

  it('counts a missed check as down and never more up than were due', () => {
    expect(minutesDown(day)).toBe(3 + 15 + 1);
    expect(uptime(day)).toBeCloseTo((15 + 12 + 0 + 15 + 14) / 75);
    expect(uptime([])).toBeNull();
  });

  it('joins neighbouring bad buckets into one outage, newest first', () => {
    expect(outages(day, 15)).toEqual([
      { from: '2026-12-16T01:00:00Z', minutes: 15, down: 1 },
      { from: '2026-12-16T00:15:00Z', minutes: 30, down: 18 },
    ]);
  });

  it('reads the typical and the worst figure past the empty buckets', () => {
    const feed = day.map((b) => b.feed_p50);
    expect(typical(feed)).toBe(900);
    expect(worst(feed)).toBe(20000);
    expect(worst([null])).toBeNull();
  });

  it('writes figures the way the card shows them', () => {
    expect(formatMs(850)).toBe('850 ms');
    expect(formatMs(2449)).toBe('2.4 s');
    expect(formatUptime(0.99996)).toBe('99.99%');
    expect(formatUptime(1)).toBe('100.00%');
  });
});
