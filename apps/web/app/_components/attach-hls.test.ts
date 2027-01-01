import { describe, expect, it } from 'vitest';
import { openingFrame, rungFor } from './attach-hls';

/** A film's own rungs, 240 to 1080 wide (Windward, 2026-12-31). */
const PEAKS = [961_563, 1_475_875, 2_437_561, 3_960_635, 7_319_989];

describe('rungFor', () => {
  it('is the top rung on a line that carries it', () => {
    expect(rungFor(PEAKS, 20_000_000)).toBe(4);
  });

  it('is the highest the line carries', () => {
    expect(rungFor(PEAKS, 3_000_000)).toBe(2);
  });

  it('is the lowest when the line carries none', () => {
    expect(rungFor(PEAKS, 300_000)).toBe(0);
    expect(rungFor(PEAKS, 0)).toBe(0);
  });
});

describe('openingFrame', () => {
  it('is the same film’s first frame, full size', () => {
    expect(openingFrame('https://videodelivery.net/abc/manifest/video.m3u8')).toBe(
      'https://videodelivery.net/abc/thumbnails/thumbnail.jpg?time=0s&height=1576',
    );
  });
});
