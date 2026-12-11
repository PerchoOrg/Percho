/**
 * What goes to Apple for one push (phase945) — pure, so the sender
 * (`lib/push/apns.ts`) and its callers can be tested without the network.
 *
 * Owner, 2026-12-10: 「watch for new home 可以有app提示」. A push says a line
 * or two and carries the app path it opens (`/agent/picks/send?id=…`,
 * `/picks/<code>`).
 */

export type ApnsEnvironment = 'sandbox' | 'production';

export interface PushMessage {
  title: string;
  body: string;
  /** The app route the notification opens. */
  path: string;
  /** Pushes with the same thread are grouped on the lock screen: one per list. */
  thread?: string;
}

export interface ApnsPayload {
  aps: {
    alert: { title: string; body: string };
    sound: 'default';
    'thread-id'?: string;
  };
  /**
   * expo-notifications reads a remote push's `content.data` from the
   * `body` key of the payload, not from the top level (its iOS
   * `serializedNotificationData`), so the path goes there.
   */
  body: { path: string };
}

export function apnsPayload(m: PushMessage): ApnsPayload {
  return {
    aps: {
      alert: { title: m.title, body: m.body },
      sound: 'default',
      ...(m.thread ? { 'thread-id': m.thread } : {}),
    },
    body: { path: m.path },
  };
}

/**
 * The device is gone for good and its row should be deleted: Apple answers
 * 410 (Unregistered) for an app that was removed, and 400 BadDeviceToken for
 * a token that is not one, or not one for this environment.
 */
export function isGone(status: number, reason: string | null): boolean {
  return status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered';
}
