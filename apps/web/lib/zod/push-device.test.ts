import { describe, expect, it } from 'vitest';
import { pushDeviceForgetSchema, pushDeviceSchema } from './push-device';

const hex = 'AB'.repeat(32);
/** Shaped as FCM's are: the installation id, a colon, `APA91b` and the rest. */
const fcm = `dGVzdC1pbnN0YWxsLWlkLTAx:APA91b${'Qx7_-Zk3'.repeat(17)}`;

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

  it('takes an Android phone’s FCM token as it came, for production alone', () => {
    expect(
      pushDeviceSchema.parse({ token: ` ${fcm} `, environment: 'production', platform: 'android' }),
    ).toEqual({ token: fcm, environment: 'production', platform: 'android' });
    // As long as Google says one may be.
    const long = `${'aB3_-:'.repeat(682)}abcd`;
    expect(long).toHaveLength(4096);
    expect(
      pushDeviceSchema.safeParse({ token: long, environment: 'production', platform: 'android' })
        .success,
    ).toBe(true);
  });

  it('refuses what is not an FCM token, and an Android phone that is not production', () => {
    for (const bad of [
      { token: fcm, environment: 'sandbox', platform: 'android' },
      { token: fcm, platform: 'android' },
      {
        token: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
        environment: 'production',
        platform: 'android',
      },
      { token: fcm.slice(0, 60), environment: 'production', platform: 'android' },
      { token: `${fcm} ${fcm}`, environment: 'production', platform: 'android' },
      { token: `${fcm}/../x`, environment: 'production', platform: 'android' },
      { token: `${fcm}+=`, environment: 'production', platform: 'android' },
      { token: 'a'.repeat(4097), environment: 'production', platform: 'android' },
      { token: hex, environment: 'production', platform: 'android' },
      // An FCM token is not an iPhone's, and no other system is taken.
      { token: fcm, environment: 'production', platform: 'ios' },
      { token: fcm, environment: 'production', platform: 'web' },
      { token: fcm, environment: 'production' },
    ]) {
      expect(pushDeviceSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('forgets by token alone, of either kind', () => {
    expect(pushDeviceForgetSchema.parse({ token: hex })).toEqual({ token: 'ab'.repeat(32) });
    expect(pushDeviceForgetSchema.parse({ token: fcm })).toEqual({ token: fcm });
    expect(pushDeviceForgetSchema.safeParse({ token: 'abcd' }).success).toBe(false);
    expect(pushDeviceForgetSchema.safeParse({ token: `${fcm}?x=1` }).success).toBe(false);
  });
});
