/**
 * What goes to Google for one push to an Android phone, and what its refusal
 * means — pure, as `payload.ts` is for Apple, so the sender (`fcm.ts`) and its
 * callers can be tested without the network.
 */
import type { PushMessage } from './payload';

/**
 * The Android notification channel a push is shown in. The app makes the
 * channel under this same id before it asks to notify (`PUSH_CHANNEL_ID` in
 * `apps/mobile/lib/push/rules.ts`); a push naming a channel the phone does not
 * have falls into expo-notifications' own fallback channel, under its name.
 */
export const FCM_CHANNEL_ID = 'default';

export interface FcmRequest {
  message: {
    token: string;
    /**
     * Everything, as flat strings, and NO `notification` block — see
     * `fcmMessage`. The keys are the ones expo-notifications reads off a
     * message of data alone (its Android `NotificationData` and
     * `FirebaseNotificationTrigger`): `title`, `message` for the line under
     * it, `channelId`. `path` is ours, the same an iPhone gets, and reaches
     * the app's `notificationHref` as `data.path` with the rest.
     */
    data: { title: string; message: string; channelId: string; path: string };
    android: { priority: 'high' };
  };
}

/**
 * A message of data alone, which the app draws itself (expo-notifications'
 * `ExpoFirebaseMessagingService`), whatever state it is in.
 *
 * With a `notification` block Firebase drew the push whenever the app was not
 * on screen, and a tap came to the app as its launcher's intent with the data
 * as extras. Expo's activity wrapper drops an intent that comes before the app
 * has finished loading (`ReactActivityDelegateWrapper.onNewIntent`, while
 * expo-updates holds the load) — which is every tap on a phone that had put
 * the app's process away and kept its task: the commonest state there is. The
 * app opened on the feed, not on the message. A notification the app drew
 * answers its tap through the app's own receiver, in every state.
 *
 * It also makes one drawing of the two: the same icon, colour and channel
 * whether the app was open or not.
 *
 * `thread` is left out: Android's nearest thing is a tag, and two pushes with
 * one tag REPLACE each other — a second message would wipe the first off the
 * screen, where an iPhone only stacks them. (A `tag` key in the data is that
 * tag to expo-notifications, so there is none.)
 */
export function fcmMessage(token: string, m: PushMessage): FcmRequest {
  return {
    message: {
      token,
      data: { title: m.title, message: m.body, channelId: FCM_CHANNEL_ID, path: m.path },
      // Delivered now, to a phone that is dozing too: a message is waiting.
      android: { priority: 'high' },
    },
  };
}

export interface FcmRefusal {
  /**
   * FCM's own word for it when it gives one (`UNREGISTERED`,
   * `QUOTA_EXCEEDED`…), else Google's status (`NOT_FOUND`, `UNAUTHENTICATED`…).
   */
  reason: string | null;
  /** The refusal is about the registration token, not the rest of the message. */
  aboutToken: boolean;
}

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * Reads the body of a refused send:
 *
 *   { error: { status: 'NOT_FOUND', message: '…', details: [
 *       { '@type': '…fcm.v1.FcmError', errorCode: 'UNREGISTERED' },
 *       { '@type': '…rpc.BadRequest', fieldViolations: [{ field: 'message.token' }] } ] } }
 *
 * Only the code words are kept; Google's sentence is read, never passed on.
 */
export function fcmRefusal(body: unknown): FcmRefusal {
  const error = record(record(body)?.error);
  if (!error) return { reason: null, aboutToken: false };
  const details = Array.isArray(error.details) ? error.details.map(record) : [];
  const code = details.map((d) => d?.errorCode).find((c) => typeof c === 'string');
  const status = typeof error.status === 'string' ? error.status : null;
  const fields = details.flatMap((d) =>
    Array.isArray(d?.fieldViolations) ? d.fieldViolations.map((v) => record(v)?.field) : [],
  );
  const message = typeof error.message === 'string' ? error.message : '';
  return {
    reason: typeof code === 'string' ? code : status,
    aboutToken: fields.includes('message.token') || /registration token/i.test(message),
  };
}

/**
 * The phone is gone for good and its row should be deleted: `UNREGISTERED`
 * (HTTP 404 `NOT_FOUND`) for an app that was removed or a token that ran out,
 * and `INVALID_ARGUMENT` when it is the token Google will not take.
 *
 * `INVALID_ARGUMENT` is also what a malformed MESSAGE gets, with the token
 * perfectly good — so alone it deletes nothing: a mistake in `fcmMessage`
 * would otherwise forget every Android phone in one pass.
 */
export function fcmGone(refusal: FcmRefusal): boolean {
  if (refusal.reason === 'UNREGISTERED' || refusal.reason === 'NOT_FOUND') return true;
  return refusal.reason === 'INVALID_ARGUMENT' && refusal.aboutToken;
}
