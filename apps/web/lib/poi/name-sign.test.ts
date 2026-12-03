import { describe, expect, it } from 'vitest';
import { NAME_SIGN_MAX_FRAMES, nameSignFrameTimes, parseNameSignAnswer } from './name-sign';

describe('nameSignFrameTimes', () => {
  it('takes about a frame a second from half a second in', () => {
    const t = nameSignFrameTimes(8.665);
    expect(t[0]).toBe(0.5);
    expect(t).toHaveLength(8);
    expect(t.at(-1)).toBeLessThanOrEqual(8.4);
  });

  it('spreads a long video over the cap', () => {
    const t = nameSignFrameTimes(60);
    expect(t).toHaveLength(NAME_SIGN_MAX_FRAMES);
    expect(t.at(-1)).toBeLessThanOrEqual(59.7);
  });

  it('gives one frame for a very short video and none for no length', () => {
    expect(nameSignFrameTimes(1)).toEqual([0.5]);
    expect(nameSignFrameTimes(0)).toEqual([]);
  });
});

describe('parseNameSignAnswer', () => {
  it('reads the frame number, fenced or not', () => {
    expect(parseNameSignAnswer('{"frame": 0}', 8)).toBe(0);
    expect(parseNameSignAnswer('```json\n{"frame": 3}\n```', 8)).toBe(3);
  });

  it('is null for no sign, a frame out of range, or nonsense', () => {
    expect(parseNameSignAnswer('{"frame": null}', 8)).toBeNull();
    expect(parseNameSignAnswer('{"frame": 8}', 8)).toBeNull();
    expect(parseNameSignAnswer('{"frame": 1.5}', 8)).toBeNull();
    expect(parseNameSignAnswer('no idea', 8)).toBeNull();
  });
});
