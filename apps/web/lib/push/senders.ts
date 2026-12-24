/**
 * Which service a phone's push goes to: Apple for an iPhone (`apns.ts`),
 * Google for an Android phone (`fcm.ts`). The one place that decides, for the
 * site (`lib/messages/notify.ts`) and for the Mac's half-hourly look
 * (`scripts/admin/notify-community-picks.ts`).
 *
 * Either service may be missing its key. A phone whose service is not set up
 * is not reached and its row is kept: callers ask `reaches` first, so such a
 * phone counts as no phone at all and the email goes out as it would have.
 *
 * Plain Node (no `@/` imports), so `scripts/admin/` can run it under tsx.
 */
import { type ApnsSender, type PushOutcome, apnsFromEnv } from './apns';
import { type FcmSender, fcmFromEnv } from './fcm';
import type { PushMessage } from './payload';

/** A row of `push_devices`, as far as sending goes. */
export interface StoredDevice {
  token: string;
  /** `ios` or `android`. */
  platform: string;
  /** The APNs host of an iPhone's build; an Android row always says `production`. */
  environment: string;
}

export interface PushSenders {
  apns: ApnsSender | null;
  fcm: FcmSender | null;
}

/** The senders that are set up; null when neither is, and then nothing is pushed. */
export function pushSendersFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): PushSenders | null {
  const senders = { apns: apnsFromEnv(env), fcm: fcmFromEnv(env) };
  return senders.apns || senders.fcm ? senders : null;
}

/** Whether the service this phone listens to is set up. */
export function reaches(senders: PushSenders, device: StoredDevice): boolean {
  return (device.platform === 'android' ? senders.fcm : senders.apns) !== null;
}

export function sendPush(
  senders: PushSenders,
  device: StoredDevice,
  message: PushMessage,
): Promise<PushOutcome> {
  const unreached: PushOutcome = {
    token: device.token,
    ok: false,
    status: 0,
    reason: 'not set up',
    gone: false,
  };
  if (device.platform === 'android') {
    return senders.fcm ? senders.fcm.send(device.token, message) : Promise.resolve(unreached);
  }
  if (!senders.apns) return Promise.resolve(unreached);
  return senders.apns.send(
    {
      token: device.token,
      environment: device.environment === 'sandbox' ? 'sandbox' : 'production',
    },
    message,
  );
}

/** Apple's connections are closed; Google's sender holds none open. */
export function closeSenders(senders: PushSenders): void {
  senders.apns?.close();
}
