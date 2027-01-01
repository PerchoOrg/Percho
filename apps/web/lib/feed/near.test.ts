import { describe, expect, it } from 'vitest';
import { nearOf } from './near';

const from = (lat?: string, lng?: string) =>
  nearOf(
    new Headers({
      ...(lat ? { 'x-vercel-ip-latitude': lat } : {}),
      ...(lng ? { 'x-vercel-ip-longitude': lng } : {}),
    }),
  );

describe('nearOf', () => {
  it('is the city, never the street', () => {
    expect(from('33.74832', '-84.39111')).toBe('33.7,-84.4');
  });

  it('is absent when the network does not say', () => {
    expect(from()).toBeUndefined();
    expect(from('33.7')).toBeUndefined();
    expect(from('x', '-84.4')).toBeUndefined();
  });
});
