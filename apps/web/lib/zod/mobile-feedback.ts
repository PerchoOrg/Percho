/**
 * Zod schema for POST /api/mobile/feedback (phase665) — the app's "Send
 * feedback" form and a place page's "Something wrong on this page?".
 *
 * `screenshots` describes the pictures the app is about to upload, one entry
 * each; the server answers with a signed target per entry.
 */
import { z } from 'zod';

export const FEEDBACK_KINDS = ['idea', 'problem', 'question'] as const;
export const FEEDBACK_SCREENS = ['you', 'community', 'city', 'area'] as const;
export const FEEDBACK_MAX_SCREENSHOTS = 3;

export const mobileFeedbackSchema = z
  .object({
    installId: z.string().uuid(),
    kind: z.enum(FEEDBACK_KINDS),
    body: z.string().trim().min(1).max(4000),
    email: z.string().trim().email().max(254).optional(),
    screen: z.enum(FEEDBACK_SCREENS),
    communityId: z.string().uuid().optional(),
    cityId: z.string().uuid().optional(),
    /** A metro area's page (phase1467): `metro_areas.id`, `AreaDetailDTO.id`. */
    areaId: z.string().uuid().optional(),
    appVersion: z.string().max(40).optional(),
    appBuild: z.string().max(40).optional(),
    os: z.string().max(40).optional(),
    screenshots: z
      .array(z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/heic']) }))
      .max(FEEDBACK_MAX_SCREENSHOTS)
      .default([]),
  })
  .refine(
    (f) => [f.communityId, f.cityId, f.areaId].filter(Boolean).length <= 1,
    'a community, a city or an area, never two',
  );

export type MobileFeedback = z.infer<typeof mobileFeedbackSchema>;

export const adminFeedbackHandledSchema = z.object({
  id: z.string().uuid(),
  handled: z.boolean(),
});
