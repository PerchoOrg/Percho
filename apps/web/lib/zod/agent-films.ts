/**
 * Request bodies of the app's agent routes (`/api/mobile/agent/*`, phase426).
 * The rules they enforce are the owner's (docs/design/agent-films.md): an
 * agent's card needs a name, a brokerage and a way to reach them — phone or
 * email, 「手机邮箱也可以」 — and the licence number is optional.
 */
import { MAX_ITEMS } from '@/lib/agent-films/rules';
import { z } from 'zod';

// Same loose match as the leads form, so a number the card shows is one a
// lead could have been written with.
const PHONE_RE = /^[\d+\-\s()]{7,}$/;

export const AgentJoin = z
  .object({
    name: z.string().trim().min(2).max(120),
    brokerage: z.string().trim().min(2).max(160),
    phone: z.string().trim().regex(PHONE_RE).max(40).nullable().optional(),
    email: z.string().trim().email().max(200).nullable().optional(),
    licence: z.string().trim().max(40).nullable().optional(),
  })
  .refine((d) => Boolean(d.phone) || Boolean(d.email), {
    message: 'phone or email required',
    path: ['phone'],
  });
export type AgentJoin = z.infer<typeof AgentJoin>;

const Point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const PlaceFromPoints = z.object({
  points: z.array(Point).max(MAX_ITEMS),
});

/** The size an agent gives a place on the map (phase448), `AREA_RADIUS_M`. */
export const AreaSize = z.enum(['small', 'medium', 'large']);

/** A name, a pin and a size — what an agent says about a place (phase448). */
export const PlaceFromArea = z.object({
  name: z.string().trim().min(2).max(120),
  lat: Point.shape.lat,
  lng: Point.shape.lng,
  size: AreaSize,
});

export const FilmCreate = z.union([
  z.object({ communityId: z.string().uuid() }),
  z.object({
    newPlace: z.object({
      name: z.string().trim().min(2).max(120),
      lat: Point.shape.lat,
      lng: Point.shape.lng,
      // Older builds send none: the place is then a pin, as before phase448.
      size: AreaSize.optional(),
    }),
  }),
]);
export type FilmCreate = z.infer<typeof FilmCreate>;

/** 30 MB — the `agent-uploads` bucket's own limit. */
export const PHOTO_MAX_BYTES = 31_457_280;
/** Cloudflare's one-shot direct upload takes up to 200 MB. */
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
/** Five minutes, the Stream duration cap of CLAUDE.md §7. */
export const VIDEO_MAX_SECONDS = 300;

export const PHOTO_MIME = ['image/jpeg', 'image/png', 'image/heic', 'image/webp'] as const;

const MediaItem = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('photo'),
    mime: z.enum(PHOTO_MIME),
    bytes: z.number().int().positive().max(PHOTO_MAX_BYTES),
    width: z.number().int().positive().max(20_000).nullable().optional(),
    height: z.number().int().positive().max(20_000).nullable().optional(),
    takenAt: z.string().datetime().nullable().optional(),
    lat: Point.shape.lat.nullable().optional(),
    lng: Point.shape.lng.nullable().optional(),
  }),
  z.object({
    kind: z.literal('video'),
    bytes: z.number().int().positive().max(VIDEO_MAX_BYTES),
    durationS: z.number().positive().max(VIDEO_MAX_SECONDS),
    width: z.number().int().positive().max(20_000).nullable().optional(),
    height: z.number().int().positive().max(20_000).nullable().optional(),
    takenAt: z.string().datetime().nullable().optional(),
    lat: Point.shape.lat.nullable().optional(),
    lng: Point.shape.lng.nullable().optional(),
  }),
]);
export type MediaItem = z.infer<typeof MediaItem>;

export const MediaAdd = z.object({
  // The rights box: "I took these or have the right to use them. They are
  // not MLS listing photos." Nothing is accepted without it.
  rightsConfirmed: z.literal(true),
  items: z.array(MediaItem).min(1).max(MAX_ITEMS),
});

export const MediaUploaded = z.object({
  mediaIds: z.array(z.string().uuid()).min(1).max(MAX_ITEMS),
});

/** A Spotlight's two options (phase439). */
export const FilmOptions = z
  .object({
    showName: z.boolean().optional(),
    narration: z.enum(['percho', 'agent']).optional(),
    /** Switch a live Spotlight off or on (phase451). */
    active: z.boolean().optional(),
    /** The agent's photo speaks the narration in the corner (phase475). */
    portrait: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.showName !== undefined ||
      d.narration !== undefined ||
      d.active !== undefined ||
      d.portrait !== undefined,
    {
      message: 'nothing to change',
    },
  );

/** The agent's photo, after the phone has uploaded it to the path it was given. */
export const PhotoDone = z.object({
  path: z.string().regex(/^agents\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/),
});

/**
 * The agent's voice: a 10–30 s sample and the spoken consent statement, both
 * 16-bit mono WAV from the phone, base64 (phase440). The caps keep the body
 * under Vercel's 4.5 MB: 35 s at 24 kHz is 1.7 MB, 2.3 MB as base64.
 */
export const VoiceCreate = z.union([
  // phase440: the recordings inline, base64.
  z.object({
    sample: z.string().min(1000).max(2_400_000),
    consent: z.string().min(1000).max(1_200_000),
  }),
  // phase458: the recordings uploaded to `voice/<agentId>/` first.
  z.object({
    samplePath: z.string().min(1).max(200),
    consentPath: z.string().min(1).max(200),
  }),
]);
export type VoiceCreate = z.infer<typeof VoiceCreate>;

/** The film an agent shares as a video file (phase592): a community's or a city's. */
export const ShareVideo = z.object({
  kind: z.enum(['community', 'city']),
  slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
});
