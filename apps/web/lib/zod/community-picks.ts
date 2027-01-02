/**
 * Zod schemas for Community Picks (phase888): the agent's routes under
 * `/api/mobile/agent/picks` and the client's under `/api/picks/<code>`.
 *
 * The conditions are the Search finder's (`FinderFilters`), sent as an object
 * here rather than the finder endpoint's query string; every value but a
 * city's or a school district's name is one of a known few. Search's own
 * groups since phase1127; the bands and the highway minutes are what older
 * apps send and lists made before hold.
 */
import {
  HOME_AMENITIES,
  HOME_FEATURES,
  HOME_KINDS,
  HOME_TRAITS,
  SEARCH_AMENITIES,
  WORK_PLACES,
} from '@percho/shared/community-profile';
import { FINDER_KINDS, type FinderKind, PRICE_BANDS, type PriceBand } from '@percho/shared/finder';
import { SCHOOL_GRADES } from '@percho/shared/glance';
import { type Lang, isLang } from '@percho/shared/lang';
import { HOMES_MAX, MESSAGE_MAX } from '@percho/shared/messages';
import { PASS_REASONS, PICKS_HELD_MAX, PICKS_REASON_MAX } from '@percho/shared/picks';
import { z } from 'zod';

const bands = PRICE_BANDS.map((b) => b.value) as [PriceBand, ...PriceBand[]];
const kindKeys = FINDER_KINDS.map((k) => k.key) as [FinderKind, ...FinderKind[]];

const amenities = [...new Set([...HOME_AMENITIES, ...SEARCH_AMENITIES])];

const dollars = z.number().int().min(0).max(100_000_000);
/** One number, or not asked. */
const maybe = (n: z.ZodNumber) => n.nullable().default(null);

export const pickFiltersSchema = z.object({
  where: z.array(z.string().trim().min(1).max(100)).max(40).default([]),
  price: z.array(z.enum(bands)).max(bands.length).default([]),
  kinds: z.array(z.enum(HOME_KINDS)).max(HOME_KINDS.length).default([]),
  grade: z
    .number()
    .int()
    .min(0)
    .max(SCHOOL_GRADES.length - 1)
    .nullable()
    .default(null),
  minutes: z.number().int().min(1).max(180).nullable().default(null),
  amenities: z
    .array(z.custom<(typeof amenities)[number]>((v) => amenities.some((a) => a === v)))
    .max(amenities.length)
    .default([]),
  built: z
    .array(z.enum(['new', 'mid', 'old']))
    .max(3)
    .default([]),
  size: z
    .array(z.enum(['small', 'mid', 'large']))
    .max(3)
    .default([]),
  dues: z
    .array(z.enum(['low', 'mid', 'high']))
    .max(3)
    .default([]),
  budget: z.object({ min: dollars.nullable(), max: dollars.nullable() }).nullable().default(null),
  commute: z
    .object({ to: z.enum(WORK_PLACES), max: z.number().int().min(5).max(240).nullable() })
    .nullable()
    .default(null),
  bedsMin: maybe(z.number().int().min(1).max(12)),
  sqftMin: maybe(z.number().int().min(300).max(30_000)),
  lotMin: maybe(z.number().min(0).max(100)),
  builtSince: maybe(z.number().int().min(1800).max(2100)),
  duesMax: maybe(z.number().int().min(0).max(20_000)),
  features: z.array(z.enum(HOME_FEATURES)).max(HOME_FEATURES.length).default([]),
  newHomes: z.boolean().default(false),
  districts: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  bathsMin: maybe(z.number().int().min(1).max(12)),
  traits: z.array(z.enum(HOME_TRAITS)).max(HOME_TRAITS.length).default([]),
  /**
   * Chosen by the homes for sale (phase1653): each of the list's homes then
   * meets every condition. Without it a list is held to what it was made by,
   * the price, the bedrooms and the size.
   */
  by: z.literal('homes').optional(),
});

export type PickFilters = z.infer<typeof pickFiltersSchema>;

/** A stored list's conditions, whichever version wrote them; none when unreadable. */
export function storedFilters(value: unknown): PickFilters {
  const read = pickFiltersSchema.safeParse(value ?? {});
  return read.success ? read.data : pickFiltersSchema.parse({});
}

export const pickPreviewSchema = z.object({
  filters: pickFiltersSchema,
  kind: z.enum(kindKeys).default('all'),
});

const note = z.string().trim().max(1000);

const lang = z.custom<Lang>(isLang);

const uuid = z.string().uuid();

const clientName = z.string().trim().min(1).max(80);

/** A city as `city_geo_units` names it: "city:suwanee-ga" (phase916). */
const cityId = z.string().regex(/^city:[a-z0-9-]{1,80}$/);

/** A place of a list: a community's uuid or a city's id. */
const placeId = z.union([uuid, cityId]);

/**
 * At least one place, communities and cities together (phase916), and at most
 * what a list may hold: the app offers `PICKS_MAX`, five since phase1214.
 */
const placesInBounds = (v: {
  communityIds?: string[] | undefined;
  cityIds?: string[] | undefined;
}) => {
  const n = (v.communityIds?.length ?? 0) + (v.cityIds?.length ?? 0);
  return n >= 1 && n <= PICKS_HELD_MAX;
};

/**
 * New picks (phase893): the saved picks they come from — new, or one the
 * agent saved before and may have changed — and the clients, each with their
 * own title and note.
 */
export const pickCreateSchema = z
  .object({
    saved: z
      .object({
        id: uuid.optional(),
        name: z.string().trim().min(1).max(120),
        filters: pickFiltersSchema,
        kind: z.enum(kindKeys).default('all'),
        communityIds: z.array(uuid).max(PICKS_HELD_MAX).default([]),
        cityIds: z.array(cityId).max(PICKS_HELD_MAX).default([]),
        reasons: z.record(placeId, z.string().max(PICKS_REASON_MAX)).default({}),
      })
      .refine(placesInBounds, { message: 'one to ten places' }),
    clients: z
      .array(
        z.object({
          name: clientName,
          title: z.string().trim().max(120).optional(),
          note: note.optional(),
          /** What they read their page in (phase1135); an older app sends none. */
          lang: lang.default('en'),
          /** Made from the client's messages (phase1137). */
          threadId: uuid.optional(),
        }),
      )
      .max(10)
      .default([]),
    watchNew: z.boolean().default(true),
    /** Send picks makes the list before it is shared (phase921). */
    draft: z.boolean().optional(),
    /**
     * One link for all of them, or with no clients for anyone who opens it
     * (phase1636). The app offers the second no more (phase1647); the ones on
     * phones before that do, and links sent so stay as they are.
     */
    link: z
      .object({
        /** A link made before, which these clients are added to. */
        id: uuid.optional(),
        title: z.string().trim().max(120).optional(),
        note: note.optional(),
        lang: lang.default('en'),
      })
      .optional(),
  })
  .refine((v) => v.clients.length > 0 || v.link !== undefined, {
    message: 'a client, or a link for anyone',
    path: ['clients'],
  });

/** Changing saved picks (phase902). */
export const savedPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    communityIds: z.array(z.string().uuid()).max(PICKS_HELD_MAX),
    cityIds: z.array(cityId).max(PICKS_HELD_MAX),
    reasons: z.record(placeId, z.string().max(PICKS_REASON_MAX)),
  })
  .partial();

export const pickPatchSchema = z
  .object({
    clientName,
    title: z.string().trim().min(1).max(120),
    note: note.nullable(),
    communityIds: z.array(z.string().uuid()).max(PICKS_HELD_MAX),
    cityIds: z.array(cityId).max(PICKS_HELD_MAX),
    watchNew: z.boolean(),
    closed: z.boolean(),
    shared: z.literal(true),
    /** Sent in the app, not by the share sheet (phase1137): tell the client. */
    notify: z.literal(true),
    reasons: z.record(placeId, z.string().max(PICKS_REASON_MAX)),
    lang,
  })
  .partial();

/** The agent sends some new homes and passes over the rest. */
export const pickSendSchema = z.object({
  sent: z.array(z.string().uuid()).max(200),
  // All there are, as the page opens (phase1671).
  skipped: z.array(z.string().uuid()).max(1000),
  notify: z.literal(true).optional(),
  /**
   * What goes into the conversation (phase1672): the agent's line, then each
   * home as a card. Every message's id is made on the phone, so a second try
   * sends nothing twice.
   */
  say: z
    .object({
      id: z.string().uuid(),
      body: z.string().trim().max(MESSAGE_MAX),
      homes: z
        .array(z.object({ id: z.string().uuid(), listingId: z.string().uuid() }))
        .min(1)
        .max(HOMES_MAX),
    })
    .optional(),
});
export type HomesSaid = NonNullable<z.infer<typeof pickSendSchema>['say']>;

// ─── The client's page ────────────────────────────────────────────────────────

export const pickCodeSchema = z.string().regex(/^[a-z0-9]{6,16}$/);

/**
 * Which browser an act on the page came from (phase1071): a random id the page
 * keeps in the browser, so one phone's visits read as one visitor's and ours
 * can be told from the buyer's. The app sends none.
 */
export const browserIdSchema = z.string().regex(/^[a-z0-9]{8,32}$/);
const browser = browserIdSchema.optional();

/** A request that says nothing but who sent it: the shortlist's send. */
export const pickBrowserSchema = z.object({
  browser,
  /** Who they are, from somebody who had not said it (phase1636). */
  name: clientName.optional(),
});

/** A person says who they are at a link: a name it offers, or their own (phase1636). */
export const pickWhoSchema = z
  .object({ id: uuid.optional(), name: clientName.optional(), browser })
  .refine((v) => (v.id === undefined) !== (v.name === undefined), {
    message: 'one of id and name',
    path: ['id'],
  });

/** `communityId` names a city of the list too (phase916). */
export const pickReactSchema = z.object({
  communityId: placeId,
  /** null takes a heart, a maybe or a pass back. */
  verdict: z.enum(['like', 'maybe', 'pass']).nullable().optional(),
  note: note.nullable().optional(),
  /** Why a place was passed (phase1063): one of the page's few, or null to take it back. */
  passReason: z.enum(PASS_REASONS).nullable().optional(),
  browser,
});

/**
 * What only the page can tell (phase1063): how far a tour was watched, the
 * map of the picks opened, a community's homes opened — and a place's card
 * come to rest on the screen (`view`, phase1071), which tells a card passed
 * over from one never scrolled to.
 */
export const pickEventSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('watch'),
    placeId,
    pct: z.union([z.literal(25), z.literal(50), z.literal(90)]),
    browser,
  }),
  z.object({ kind: z.literal('map'), placeId: placeId.optional(), browser }),
  z.object({ kind: z.literal('homes'), placeId, browser }),
  z.object({ kind: z.literal('view'), placeId, browser }),
]);
export type PickEvent = z.infer<typeof pickEventSchema>;

/** What the page saw: the list opened, a tour played, a home opened. */
export const pickSeenSchema = z.object({
  communityId: placeId.optional(),
  watched: z.boolean().optional(),
  homeId: z.string().uuid().optional(),
  browser,
  /** The browser this link was handed on from (phase1636). */
  me: browser,
});

export const pickFollowSchema = z.object({
  browser,
  email: z.string().trim().toLowerCase().email().max(200),
  /** A field people do not see; a bot fills it. */
  website: z.string().max(200).optional(),
});

/**
 * `GET /api/picks/<code>/explore/<placeId>` (phase923): what a card opens
 * under its figures. The place is a community's uuid or a city's id.
 */
export const pickExploreParamsSchema = z.object({
  code: pickCodeSchema,
  placeId,
});

/** A buyer keeps a list they opened in the app (phase931). */
export const pickClaimSchema = z.object({
  code: pickCodeSchema,
  /** The app's own id, as a page's `browser`, and the one its link carried over (phase1636). */
  browser,
  me: browser,
  /** They open what the agent wrote to them before they had an account. */
  open: z.literal(true).optional(),
});
