import { describe, expect, it } from 'vitest';
import { pushDeviceForgetSchema, pushDeviceSchema } from './push-device';

const hex = 'AB'.repeat(32);

describe('pushDeviceSchema', () => {
  it('takes a hex token, lowercased, with its environment', () => {
    expect(
      pushDeviceSchema.parse({ token: hex, environment: 'production', platform: 'ios' }),
    ).toEqual({ token: 'ab'.repeat(32), environment: 'production', platform: 'ios' });
  });

  it('refuses an Expo push token, a short token and an unknown environment', () => {
    for (const bad of [
      { token: 'ExponentPushToken[xxxxxxxx]', environment: 'production', platform: 'ios' },
      { token: 'abcd', environment: 'production', platform: 'ios' },
      { token: hex, environment: 'staging', platform: 'ios' },
      { token: hex, environment: 'sandbox', platform: 'android' },
    ]) {
      expect(pushDeviceSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('forgets by token alone', () => {
    expect(pushDeviceForgetSchema.parse({ token: hex })).toEqual({ token: 'ab'.repeat(32) });
  });
});
