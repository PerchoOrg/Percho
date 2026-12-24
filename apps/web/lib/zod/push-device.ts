/**
 * Zod schemas for `/api/mobile/push-device` (phase945) — the app registering
 * the phone it runs on for pushes, and forgetting it on sign-out.
 *
 * An iPhone's `token` is the native APNs device token as expo-notifications
 * hands it over: hex, 32 bytes today (64 characters); Apple says not to rely
 * on the length, so up to 200 is taken.
 *
 * An Android phone's is its FCM registration token: URL-safe base64 with a
 * `:` after the installation id, 150 to 250 characters today; Google says
 * only that it may be as long as 4096. Kept as it came — its case matters.
 * FCM has no sandbox, so an Android phone's environment is `production`.
 */
import { z } from 'zod';

const apnsToken = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{64,200}$/, 'a hex APNs device token')
  .transform((t) => t.toLowerCase());

const fcmToken = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_:-]{100,4096}$/, 'an FCM registration token');

export const pushDeviceSchema = z.discriminatedUnion('platform', [
  z.object({
    token: apnsToken,
    environment: z.enum(['sandbox', 'production']),
    platform: z.literal('ios'),
  }),
  z.object({
    token: fcmToken,
    environment: z.literal('production'),
    platform: z.literal('android'),
  }),
]);

/**
 * Forgetting is by token alone, of either kind. Apple's is tried first and
 * lowercased, as it was stored; an FCM token carries its `:` and letters past
 * `f`, so it is not taken for one and keeps its case.
 */
export const pushDeviceForgetSchema = z.object({ token: z.union([apnsToken, fcmToken]) });

export type PushDeviceInput = z.infer<typeof pushDeviceSchema>;
