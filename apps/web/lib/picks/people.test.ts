import { describe, expect, it } from 'vitest';
import { strayOf } from './people';
import { justTold } from './server';

const list = (id: string, over: object = {}) => ({
  id,
  client_name: 'Lily',
  self_made: true,
  unnamed: false,
  holder: null as string | null,
  browser: 'laptop001' as string | null,
  ...over,
});
const user = { id: 'u1', name: 'Lily' };

describe('answers given on a second device before signing in', () => {
  const own = list('own', { holder: 'u1', browser: 'phone0001' });
  const here = { user, browser: 'laptop001' };

  it('are the list this browser made, under the same name or none', () => {
    expect(strayOf([own, list('x')], own, here)?.id).toBe('x');
    expect(strayOf([own, list('x', { client_name: ' lily ' })], own, here)?.id).toBe('x');
    expect(strayOf([own, list('x', { client_name: 'x', unnamed: true })], own, here)?.id).toBe('x');
  });

  it('are never somebody else’s', () => {
    expect(strayOf([own, list('x', { client_name: 'Tom' })], own, here)).toBeUndefined();
    expect(strayOf([own, list('x', { holder: 'u2' })], own, here)).toBeUndefined();
    expect(strayOf([own, list('x', { browser: 'tablet001' })], own, here)).toBeUndefined();
    expect(strayOf([own, list('x', { self_made: false })], own, here)).toBeUndefined();
    expect(strayOf([own], own, here)).toBeUndefined();
  });
});

describe('a shortlist sent again', () => {
  it('is not a second mail within ten minutes of the first', () => {
    const now = Date.parse('2026-12-31T12:00:00Z');
    expect(justTold(null, now)).toBe(false);
    expect(justTold('2026-12-31T11:55:00Z', now)).toBe(true);
    expect(justTold('2026-12-31T11:49:00Z', now)).toBe(false);
  });
});
