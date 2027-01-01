import { describe, expect, it } from 'vitest';
import { changesFrom } from './refresh-window';

const now = new Date('2027-01-01T12:00:00Z');

describe('changesFrom', () => {
  it('reads from ten minutes before the last pass began', () => {
    const state = { readTo: '2027-01-01T11:55:00Z', fullAt: '2027-01-01T09:00:00Z' };
    expect(changesFrom(state, now)?.toISOString()).toBe('2027-01-01T11:45:00.000Z');
  });

  it('misses nothing after hours away, while the last full pass is still fresh', () => {
    const state = { readTo: '2027-01-01T07:00:00Z', fullAt: '2027-01-01T06:30:00Z' };
    expect(changesFrom(state, now)?.toISOString()).toBe('2027-01-01T06:50:00.000Z');
  });

  it('reads everything the first time, and six hours after it last did', () => {
    expect(changesFrom({ readTo: null, fullAt: null }, now)).toBeNull();
    expect(changesFrom({ readTo: '2027-01-01T11:55:00Z', fullAt: null }, now)).toBeNull();
    const old = { readTo: '2027-01-01T11:55:00Z', fullAt: '2027-01-01T06:00:00Z' };
    expect(changesFrom(old, now)).toBeNull();
  });
});
