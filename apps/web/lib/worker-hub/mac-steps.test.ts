import { macStepArgs } from '@/lib/zod/mac-steps';
import { describe, expect, it } from 'vitest';
import { isMacStep, macStepState, macStepStatuses } from './mac-steps';

const row = (over: object) => ({
  target: 'explore',
  requested_at: '2026-12-03T05:00:00Z',
  started_at: null,
  done_at: null,
  ok: null,
  message: null,
  ...over,
});

describe('macStepStatuses', () => {
  it('reads a row as waiting, running, done or failed', () => {
    expect(macStepStatuses([row({})]).explore?.state).toBe('waiting');
    expect(macStepStatuses([row({ started_at: '2026-12-03T05:00:20Z' })]).explore).toEqual({
      state: 'running',
      at: '2026-12-03T05:00:20Z',
      message: null,
    });
    expect(
      macStepStatuses([
        row({ started_at: 'a', done_at: '2026-12-03T05:11:00Z', ok: true, message: '27 links' }),
      ]).explore,
    ).toEqual({ state: 'done', at: '2026-12-03T05:11:00Z', message: '27 links' });
    expect(
      macStepStatuses([row({ done_at: 'b', ok: false, message: 'parcel service 403' })]).explore
        ?.state,
    ).toBe('failed');
  });

  it('keeps the newest row of each step and ignores other commands', () => {
    const out = macStepStatuses([
      row({ target: 'listings' }),
      row({ target: 'explore', done_at: 'x', ok: true }),
      row({ target: 'explore', done_at: 'y', ok: false }),
      row({ target: 'share-cuts' }),
    ]);
    expect(out.listings?.state).toBe('waiting');
    expect(out.explore?.state).toBe('done');
    expect(Object.keys(out).sort()).toEqual(['explore', 'listings']);
  });
});

describe('what the Mac is told', () => {
  it('accepts a slug and two ids', () => {
    expect(
      macStepArgs.safeParse({
        slug: 'suwanee-green',
        runId: '11111111-1111-4111-8111-111111111111',
        communityId: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(true);
  });

  it('refuses anything a shell could read as more than a name', () => {
    const base = {
      runId: '11111111-1111-4111-8111-111111111111',
      communityId: '22222222-2222-4222-8222-222222222222',
    };
    for (const slug of ['a; rm -rf ~', '--steps', '../x', 'A', '']) {
      expect(macStepArgs.safeParse({ ...base, slug }).success).toBe(false);
    }
    expect(macStepArgs.safeParse({ ...base, slug: 'ok', runId: 'nope' }).success).toBe(false);
  });

  it('knows its two steps', () => {
    expect(isMacStep('explore')).toBe(true);
    expect(isMacStep('assemble')).toBe(false);
  });
});

describe('macStepState', () => {
  const done = { state: 'done' as const, at: '2026-12-03T05:11:00Z', message: '27 links' };
  it('reads a step run from the terminal off the run itself', () => {
    expect(macStepState(undefined, undefined).state).toBe('idle');
    expect(macStepState(undefined, { ran_at: '2026-12-03T05:00:00Z' }).state).toBe('done');
    expect(macStepState(undefined, { error: 'explore_incomplete' })).toEqual({
      state: 'failed',
      message: 'explore_incomplete',
    });
  });
  it('lets a waiting or running queue row win', () => {
    const running = { state: 'running' as const, at: '2026-12-03T06:00:00Z', message: null };
    expect(macStepState(running, { ran_at: '2026-12-03T07:00:00Z' }).state).toBe('running');
  });
  it('takes the newer of a finished row and the run', () => {
    const failed = { state: 'failed' as const, at: '2026-12-03T06:00:00Z', message: '403' };
    expect(macStepState(failed, { ran_at: '2026-12-03T05:00:00Z' }).state).toBe('failed');
    expect(macStepState(failed, { ran_at: '2026-12-03T07:00:00Z' }).state).toBe('done');
    expect(macStepState(done, undefined)).toEqual({ state: 'done', message: '27 links' });
  });
});
