import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApnsSender, PushOutcome } from './apns';
import type { FcmSender } from './fcm';
import { closeSenders, pushSendersFromEnv, reaches, sendPush } from './senders';

const message = { title: 'New home', body: 'In White Columns', path: '/picks/abc' };
const took = (token: string): PushOutcome => ({
  token,
  ok: true,
  status: 200,
  reason: null,
  gone: false,
});

const apple = () => {
  const send = vi.fn<ApnsSender['send']>(async (d) => took(d.token));
  const close = vi.fn();
  return { send, close };
};
const google = () => ({ send: vi.fn<FcmSender['send']>(async (token) => took(token)) });

const iphone = { token: 'ab'.repeat(32), platform: 'ios', environment: 'sandbox' };
const android = { token: 'fid:APA91b-token', platform: 'android', environment: 'production' };

describe('sendPush', () => {
  it('sends an iPhone to Apple, on its build’s host, and an Android phone to Google', async () => {
    const apns = apple();
    const fcm = google();
    expect(await sendPush({ apns, fcm }, iphone, message)).toEqual(took(iphone.token));
    expect(await sendPush({ apns, fcm }, android, message)).toEqual(took(android.token));

    expect(apns.send).toHaveBeenCalledTimes(1);
    expect(apns.send).toHaveBeenCalledWith(
      { token: iphone.token, environment: 'sandbox' },
      message,
    );
    expect(fcm.send).toHaveBeenCalledTimes(1);
    expect(fcm.send).toHaveBeenCalledWith(android.token, message);
  });

  it('reads any environment but sandbox as production', async () => {
    const apns = apple();
    await sendPush({ apns, fcm: null }, { ...iphone, environment: 'production' }, message);
    await sendPush({ apns, fcm: null }, { ...iphone, environment: 'other' }, message);
    expect(apns.send.mock.calls.map(([d]) => d.environment)).toEqual(['production', 'production']);
  });

  it('passes over a phone whose service is not set up, and keeps its row', async () => {
    const apns = apple();
    const fcm = google();
    expect(reaches({ apns, fcm: null }, iphone)).toBe(true);
    expect(reaches({ apns, fcm: null }, android)).toBe(false);
    expect(reaches({ apns: null, fcm }, iphone)).toBe(false);
    expect(reaches({ apns: null, fcm }, android)).toBe(true);

    expect(await sendPush({ apns, fcm: null }, android, message)).toEqual({
      token: android.token,
      ok: false,
      status: 0,
      reason: 'not set up',
      gone: false,
    });
    expect(await sendPush({ apns: null, fcm }, iphone, message)).toMatchObject({
      ok: false,
      gone: false,
    });
    // An Android phone never goes to Apple, nor an iPhone to Google.
    expect(apns.send).not.toHaveBeenCalled();
    expect(fcm.send).not.toHaveBeenCalled();
  });
});

describe('closeSenders', () => {
  it('closes Apple’s connections when there are any', () => {
    const apns = apple();
    closeSenders({ apns, fcm: google() });
    expect(apns.close).toHaveBeenCalledTimes(1);
    expect(() => closeSenders({ apns: null, fcm: google() })).not.toThrow();
  });
});

describe('pushSendersFromEnv', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is null when neither service has its key', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(pushSendersFromEnv({})).toBeNull();
  });

  it('has Apple alone with an APNs key and no Firebase service account', () => {
    const senders = pushSendersFromEnv({ APNS_KEY_ID: 'ABC123DEFG', APNS_KEY_P8: 'key' });
    expect(senders?.apns).not.toBeNull();
    expect(senders?.fcm).toBeNull();
    if (senders) closeSenders(senders);
  });
});
