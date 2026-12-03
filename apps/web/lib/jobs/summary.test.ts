import { describe, expect, it } from 'vitest';
import { type JobRow, failureReason, jobState, summarize } from './summary';

const NOW = Date.parse('2026-12-03T12:00:00.000Z');
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const row = (over: Partial<JobRow>): JobRow => ({
  status: 'ready',
  error: null,
  startedAt: ago(2),
  endedAt: ago(1),
  ...over,
});
const SPEC = { key: 'k', group: 'Films', label: 'Community films', hint: '' };

describe('jobState', () => {
  it('reads a film the owner took down as withdrawn, not failed', () => {
    expect(
      jobState({ status: 'failed', error: 'withdrawn 2026-12-02 by the owner (phase530)' }),
    ).toBe('withdrawn');
    expect(jobState({ status: 'failed', error: 'pulled by owner 2026-11-22' })).toBe('withdrawn');
    expect(jobState({ status: 'failed', error: 'CalledProcessError: ffmpeg' })).toBe('failed');
    expect(jobState({ status: 'failed', error: null })).toBe('failed');
  });

  it('sorts the other statuses', () => {
    expect(jobState({ status: 'ready', error: null })).toBe('done');
    expect(jobState({ status: 'pending', error: null })).toBe('waiting');
    expect(jobState({ status: 'requested', error: null })).toBe('waiting');
    expect(jobState({ status: 'processing', error: null })).toBe('running');
    expect(jobState({ status: 'superseded', error: null })).toBe('other');
  });
});

describe('failureReason', () => {
  it('groups the same failure across ids, paths and numbers', () => {
    const a = failureReason(
      "CalledProcessError: Command '['ffmpeg', '-i', '/var/folders/rc/T/assembly-1234/a.mp4']' returned 187",
    );
    const b = failureReason(
      "CalledProcessError: Command '['ffmpeg', '-i', '/var/folders/zz/T/assembly-9876/a.mp4']' returned 187",
    );
    expect(a).toBe(b);
    expect(failureReason('run 3f2b1c9a-1111-2222-3333-444455556666 gone')).toBe('run … gone');
  });

  it('says so when nothing was recorded', () => {
    expect(failureReason(null)).toBe('no reason recorded');
    expect(failureReason('  ')).toBe('no reason recorded');
  });
});

describe('summarize', () => {
  it('counts by day, week and all time, on when the job ended', () => {
    const c = summarize(
      SPEC,
      [
        row({}),
        row({ endedAt: ago(30) }),
        row({ endedAt: ago(24 * 20) }),
        row({ status: 'failed', error: 'boom', endedAt: ago(3) }),
      ],
      NOW,
    );
    expect(c.day).toEqual({ done: 1, failed: 1, rate: 0.5 });
    expect(c.week).toEqual({ done: 2, failed: 1, rate: 2 / 3 });
    expect(c.all).toEqual({ done: 3, failed: 1, rate: 0.75 });
    expect(c.total).toBe(4);
  });

  it('keeps withdrawn films out of the rate', () => {
    const c = summarize(
      SPEC,
      [row({}), row({ status: 'failed', error: 'withdrawn 2026-12-02 by the owner' })],
      NOW,
    );
    expect(c.all).toEqual({ done: 1, failed: 0, rate: 1 });
    expect(c.withdrawn).toBe(1);
    expect(c.reasons).toEqual([]);
  });

  it('has no rate where nothing finished', () => {
    expect(summarize(SPEC, [], NOW).week.rate).toBeNull();
  });

  it('counts what is open and finds the oldest of it', () => {
    const c = summarize(
      SPEC,
      [
        row({ status: 'pending', startedAt: ago(5), endedAt: null }),
        row({ status: 'processing', startedAt: ago(9), endedAt: ago(8) }),
      ],
      NOW,
    );
    expect(c.waiting).toBe(1);
    expect(c.running).toBe(1);
    expect(c.oldestOpenAt).toBe(ago(9));
    expect(c.all.done).toBe(0);
  });

  it('takes the middle time of the week and the provider bill of a paid kind', () => {
    const rows = [
      row({ startedAt: ago(2), endedAt: ago(1), costUsd: 0.14 }),
      row({ startedAt: ago(4), endedAt: ago(1), costUsd: 0.14 }),
      row({ startedAt: ago(24 * 9 + 1), endedAt: ago(24 * 9), costUsd: 5 }),
    ];
    const paid = summarize({ ...SPEC, paid: true }, rows, NOW);
    expect(paid.medianSec).toBe(7200);
    expect(paid.weekUsd).toBeCloseTo(0.28);
    expect(summarize(SPEC, rows, NOW).weekUsd).toBeNull();
  });

  it('lists why jobs failed, most frequent first', () => {
    const c = summarize(
      SPEC,
      [
        row({ status: 'failed', error: 'stopped: the TTS model hit its quota', endedAt: ago(50) }),
        row({ status: 'failed', error: 'stopped: the TTS model hit its quota', endedAt: ago(40) }),
        row({ status: 'failed', error: 'ffmpeg exploded', endedAt: ago(1) }),
      ],
      NOW,
    );
    expect(c.reasons).toEqual([
      { reason: 'stopped: the TTS model hit its quota', count: 2, lastAt: ago(40) },
      { reason: 'ffmpeg exploded', count: 1, lastAt: ago(1) },
    ]);
  });
});
