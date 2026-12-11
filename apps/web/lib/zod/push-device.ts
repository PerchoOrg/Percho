/**
 * Zod schemas for `/api/mobile/push-device` (phaseXXX) — the app registering
 * the phone it runs on for pushes, and forgetting it on sign-out.
 *
 * `token` is the native APNs device token as expo-notifications hands it
 * over: hex, 32 bytes today (64 characters); Apple says not to rely on the
 * length, so up to 200 is taken.
 */
import { z } from 'zod';

const token = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{64,200}$/, 'a hex APNs device token')
  .transform((t) => t.toLowerCase());

export const pushDeviceSchema = z.object({
  token,
  environment: z.enum(['sandbox', 'production']),
  platform: z.literal('ios'),
});

export const pushDeviceForgetSchema = z.object({ token });

export type PushDeviceInput = z.infer<typeof pushDeviceSchema>;
