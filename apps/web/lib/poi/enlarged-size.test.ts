import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_EDGE, SR_SKIP_EDGE, enlargedSize, playedSize } from './enlarged-size';
import { isTooLowRes } from './tour-orchestrator/scheduler';

describe('enlargedSize', () => {
  it('goes by the limits the worker goes by', () => {
    const worker = readFileSync(
      path.join(__dirname, '../../../../scripts/render-worker/enhance.py'),
      'utf8',
    );
    const limit = (name: string) => Number(worker.match(new RegExp(`^${name} = (\\d+)`, 'm'))?.[1]);
    expect(limit('SR_SKIP_EDGE')).toBe(SR_SKIP_EDGE);
    expect(limit('MAX_EDGE')).toBe(MAX_EDGE);
  });

  // As the worker made them, 2026-12.
  it.each([
    ['a listing’s photo doubled', 1024, 683, 2048, 1366],
    ['doubled past the limit and brought back to it', 1920, 1275, 3200, 2125],
    ['one already large left as it is', 2400, 1800, 2400, 1800],
    ['one larger than the limit brought down to it', 4000, 3000, 3200, 2400],
  ])('%s', (_, w, h, width, height) => {
    expect(enlargedSize(w, h)).toEqual({ width, height });
  });
});

describe('playedSize', () => {
  const taken = { width_px: 1024, height_px: 683 };

  it('counts a photo not enlarged yet as large as it will be, so it can be chosen', () => {
    for (const enhanced_status of ['none', 'queued', 'processing', null, undefined]) {
      expect(playedSize({ ...taken, enhanced_status })).toEqual({ width: 2048, height: 1366 });
    }
    expect(isTooLowRes(1024, 683)).toBe(true);
    expect(isTooLowRes(2048, 1366)).toBe(false);
  });

  it('is the enlarged file’s own size once it is made', () => {
    // A band of words was cut off it: less tall than twice as taken.
    const enhanced_meta = { width: 2048, height: 1100 };
    expect(playedSize({ ...taken, enhanced_status: 'approved', enhanced_meta })).toEqual({
      width: 2048,
      height: 1100,
    });
  });

  it('is as taken where enlarging it failed, or a person turned the enlarged file down', () => {
    const enhanced_meta = { width: 2048, height: 1366 };
    for (const enhanced_status of ['failed', 'rejected']) {
      expect(playedSize({ ...taken, enhanced_status, enhanced_meta })).toEqual({
        width: 1024,
        height: 683,
      });
    }
  });

  it('is nothing where the row says no size', () => {
    expect(playedSize({ enhanced_status: 'none' })).toEqual({ width: 0, height: 0 });
  });
});
