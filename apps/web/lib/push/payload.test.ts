import { describe, expect, it } from 'vitest';
import { apnsPayload, isGone } from './payload';

describe('apnsPayload', () => {
  it('puts the alert under aps and the path where expo-notifications reads data', () => {
    expect(
      apnsPayload({
        title: '2 new homes for Lily & Tom Chen',
        body: 'White Columns $649K and Sugarloaf $712K. Choose which to send.',
        path: '/agent/picks/send?id=abc',
        thread: 'abc',
      }),
    ).toEqual({
      aps: {
        alert: {
          title: '2 new homes for Lily & Tom Chen',
          body: 'White Columns $649K and Sugarloaf $712K. Choose which to send.',
        },
        sound: 'default',
        'thread-id': 'abc',
      },
      body: { path: '/agent/picks/send?id=abc' },
    });
  });

  it('leaves the thread out when there is none', () => {
    expect(apnsPayload({ title: 't', body: 'b', path: '/picks/x' }).aps).not.toHaveProperty(
      'thread-id',
    );
  });
});

describe('isGone', () => {
  it('is true for an unregistered or bad token only', () => {
    expect(isGone(410, 'Unregistered')).toBe(true);
    expect(isGone(400, 'BadDeviceToken')).toBe(true);
    expect(isGone(200, null)).toBe(false);
    expect(isGone(403, 'ExpiredProviderToken')).toBe(false);
    expect(isGone(429, 'TooManyRequests')).toBe(false);
    expect(isGone(0, 'timeout')).toBe(false);
  });
});
