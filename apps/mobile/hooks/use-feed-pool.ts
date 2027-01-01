/**
 * `useFeedPool` — fetches and accumulates the server pool for the current stage.
 *
 * §1.9's system states are all decided here rather than in the screen:
 *   - `loading` drives the skeleton (first load only, never on a prefetch),
 *   - `offline` is inferred from CONSECUTIVE fetch failures, not from a network
 *     API: `expo-network` is not installed and §1.9 does not justify a new
 *     dependency for a signal fetch already gives us (PLAN B10),
 *   - `exhausted` means the server said `done` — the engine decides separately
 *     whether the cards it can still compose are all repeats.
 *
 * Pages ACCUMULATE. The engine is pure over one pool and dedupes by `seenIds`,
 * so growing the pool is what lets a later page compose from everything fetched
 * so far instead of only the newest slice.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
	basicCardUrl,
	basicWithinUrl,
	feedPoolUrl,
	feedRankedUrl,
} from "../lib/api/base";
import type { FeedCardV3, FunnelStage } from "../lib/feed/card-types";
import { samplerEnabled } from "../lib/feed/dev-sampler";
import { EMPTY_POOL, type FeedPool } from "../lib/feed/generate-feed";
import { readStoredPool, storePool, storedPool } from "../lib/feed/pool-cache";
import { parsePoolResponse } from "../lib/feed/pool-dto";
import type { RankedBody } from "../lib/feed/ranked-request";
import { FIRST_PAGE_SIZE, PAGE_RETRIES } from "../lib/feed/ratios";
import { type WholePool, askWhole } from "../lib/feed/whole-ask";
import { type SharedRef, sharedCardInPool } from "../lib/share/share-link";

/** The server's word for about where this phone is (`apps/web/lib/feed/near.ts`). */
const NEAR_HEADER = "x-percho-near";

/** The feed endpoint's own ceiling (`lib/zod/feed-pool.ts`). */
const SAMPLER_PAGE_SIZE = 40;

/** §1.9: two consecutive failures is offline; one is a blip worth retrying. */
const OFFLINE_AFTER_FAILURES = PAGE_RETRIES;

/**
 * A request that has not answered in this long has failed (2026-12-07). The
 * endpoint answers in 1–4 s; under a busy database some requests hung for
 * minutes, and with no limit the feed waited on them with its skeleton up.
 */
const FETCH_TIMEOUT_MS = 20_000;

/**
 * The first try at a page gives up sooner (phase844): the endpoint answers in
 * about three seconds, and a request still hanging at eight is better asked
 * again than waited on. Later tries keep the long limit, so a slow network
 * that needs longer than eight still gets its page.
 */
const FIRST_TRY_TIMEOUT_MS = 8_000;

/** A failed load tries again after 2 s, 4 s, 8 s … at most 30 s apart. */
const RETRY_FIRST_MS = 2_000;
const RETRY_MAX_MS = 30_000;

// The page kept from the last visit is read while the stores hydrate.
void readStoredPool();

async function fetchWithin(
	url: string,
	init?: RequestInit,
	timeoutMs = FETCH_TIMEOUT_MS,
): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...init, signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
}

interface UseFeedPoolArgs {
	stage: FunnelStage;
	/** Funnel city scope + liked communities — the stage-3 preview join keys. */
	cities: readonly string[];
	likedCommunityIds: readonly string[];
	/** Hold off until the persisted stage has been read back (§1.7). */
	enabled: boolean;
	/**
	 * One place to narrow the pool to (phase404) — a place's own deck, and the
	 * Explore page asking whether there is one to open. A different place is a
	 * different pool, so a change refetches from the start, as a stage change
	 * does.
	 */
	focus?: { kind: "city" | "community"; id: string } | undefined;
	/**
	 * Homes ranked by the server (phase461, `RANKED_HOMES`): the request body
	 * for the next ranked page, read when it is sent so it carries the buyer as
	 * they are now. Absent → homes come from the pool endpoint's pages, as
	 * before. Ignored on a place's own page, whose homes are that place's.
	 */
	ranked?: (() => RankedBody) | undefined;
}

interface UseFeedPoolResult {
	pool: FeedPool;
	loading: boolean;
	offline: boolean;
	/** The server has no more inventory behind the current offset. */
	exhausted: boolean;
	/** Fetch the next page. No-op while a fetch is in flight or when exhausted. */
	fetchMore: () => void;
	/** Retry after an offline stretch. Clears the failure streak. */
	retry: () => void;
	/**
	 * Ask the server for the best homes again, for the buyer as they are now —
	 * after a like, an answer, a look. A no-op without `ranked`.
	 */
	refreshRanked: () => void;
}

/**
 * Pools for places about to be opened, by `kind:id` (phase404.10). Whoever
 * sends the buyer to a place's page already holds that place's cards — the
 * feed in its own pool, the Explore page from the request it made to decide
 * whether to draw its button — and hands them over here, so the page's first
 * render has a deck instead of a skeleton and a round trip.
 */
const primed = new Map<string, FeedPool>();

/**
 * The last whole pool any screen read (phase474) — every filmed neighbourhood
 * and city, as the pool endpoint sends them on every page. A screen that asks
 * for the whole pool starts from it, and its own request then refreshes it:
 * "You may also like" on an Explore page was blank for the seconds that
 * request took, though the feed had read the same pool at launch (owner,
 * 2026-11-29: 「这部分内容总是打开页面后过几秒才出来」).
 */
let lastWhole: FeedPool | null = null;

/** The whole pool as last read, or null before any screen has read it. */
export function wholePool(): FeedPool | null {
	return lastWhole;
}

/** A buyer is waiting on the tap: past this the place opens its page instead. */
const ASK_TIMEOUT_MS = 5_000;

/**
 * One place's card, asked of the server by name (phase1469) — for a place the
 * phone's pool does not hold. The pool is read once, as the app opens, so a
 * place put on show since is not in it, and it opened on its Explore page
 * from a shared link and from Search (owner, 2026-12-29, with Bothell: on show
 * at 10:42, the app open since 10:35). A place with no film has the card of
 * its photographs (phase1554); both are asked at once, and that one answers
 * first. Null when the place has neither, or the server did not say.
 */
export async function askPlaceCard(ref: SharedRef): Promise<FeedCardV3 | null> {
	const [basic, film] = [
		askCard(basicCardUrl(ref.kind, ref.slug), ref),
		// The server narrows a pool to a city or a community, not to a metro area.
		ref.kind === "area" ? null : askFilmCard({ ...ref, kind: ref.kind }),
	];
	return (await basic) ?? (await film);
}

/** A pool holding one place, by the server's answer; null when it has none. */
async function askPool(url: string): Promise<FeedPool | null> {
	try {
		const res = await fetchWithin(url, undefined, ASK_TIMEOUT_MS);
		return res.ok ? parsePoolResponse(await res.json()).pool : null;
	} catch {
		return null;
	}
}

async function askCard(
	url: string,
	ref: SharedRef,
): Promise<FeedCardV3 | null> {
	const pool = await askPool(url);
	return pool && sharedCardInPool(pool, ref);
}

/** A city's communities that have no film, as cards; none when the server did not say. */
export async function askBasicWithin(
	citySlug: string,
): Promise<readonly FeedCardV3[]> {
	return (await askPool(basicWithinUrl(citySlug)))?.communities ?? [];
}

function askFilmCard(ref: {
	kind: "city" | "community";
	slug: string;
}): Promise<FeedCardV3 | null> {
	return askCard(
		feedPoolUrl({
			stage: 4,
			offset: 0,
			limit: FIRST_PAGE_SIZE,
			videosOnly: true,
			listings: false,
			focus: {
				kind: ref.kind,
				// A city's unit id (`cityUnitId` on the server).
				id: ref.kind === "city" ? `city:${ref.slug}` : ref.slug,
			},
		}),
		ref,
	);
}

export function primePlacePool(
	focus: { kind: "city" | "community"; id: string },
	pool: FeedPool,
): void {
	primed.set(`${focus.kind}:${focus.id}`, pool);
}

function mergePool(prev: FeedPool, next: FeedPool): FeedPool {
	const byId = <T extends { id: string }>(
		a: readonly T[],
		b: readonly T[],
	): T[] => {
		const seen = new Set(a.map((x) => x.id));
		return [...a, ...b.filter((x) => !seen.has(x.id))];
	};
	return {
		// Geo units are the full city set on every response, not a page, so the
		// newest response wins rather than accumulating duplicates.
		geoUnits: next.geoUnits.length > 0 ? next.geoUnits : prev.geoUnits,
		// The metro areas likewise: every one of them on every response.
		areas: next.areas && next.areas.length > 0 ? next.areas : prev.areas,
		near: next.near ?? prev.near,
		listings: byId(prev.listings, next.listings),
		communities: byId(prev.communities, next.communities),
		// Trade-off door photos ACCUMULATE, newest winning a key it fills. Each
		// page resolves them over its own listings only, so a dim lit on page 1
		// must survive a page 2 whose rows happen to have no photo for it —
		// otherwise a door that was lit goes dark as the buyer pages.
		dimPhotos: { ...prev.dimPhotos, ...next.dimPhotos },
		roomPhotos: { ...prev.roomPhotos, ...next.roomPhotos },
	};
}

/**
 * The pool at `url`. With `wholeAt`, the stage it is read for, it is the whole
 * pool's first page: asked for once whoever wants it (`askWhole`), and kept on
 * the phone for the next cold open to deal from.
 */
async function poolAt(
	url: string,
	timeoutMs: number,
	wholeAt: FunnelStage | null,
): Promise<WholePool> {
	const ask = async () => {
		const res = await fetchWithin(url, undefined, timeoutMs);
		if (!res.ok) throw new Error(`feed pool: HTTP ${res.status}`);
		// Where the phone is comes beside the answer, which is one for everyone.
		// Kept with it, so the next cold open deals by it too.
		const body: unknown = {
			...(await res.json()),
			near: res.headers.get(NEAR_HEADER),
		};
		if (wholeAt !== null) storePool(wholeAt, body);
		return parsePoolResponse(body);
	};
	return wholeAt === null ? ask() : askWhole(url, ask);
}

/**
 * One ranked page of homes, merged into `pool` by the caller. Returns `done`:
 * the server had nothing left to deal.
 */
async function rankedPage(
	body: RankedBody,
): Promise<{ pool: FeedPool; done: boolean }> {
	const res = await fetchWithin(feedRankedUrl(), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!res.ok) throw new Error(`feed ranked: HTTP ${res.status}`);
	const parsed = parsePoolResponse(await res.json());
	return { pool: parsed.pool, done: parsed.done };
}

export function useFeedPool({
	stage,
	cities,
	likedCommunityIds,
	enabled,
	focus,
	ranked,
}: UseFeedPoolArgs): UseFeedPoolResult {
	// A place's page starts from what its opener handed over; the request
	// below still runs and its answer takes over.
	const [pool, setPool] = useState<FeedPool>(
		() =>
			(focus ? primed.get(`${focus.kind}:${focus.id}`) : lastWhole) ||
			EMPTY_POOL,
	);
	const [loading, setLoading] = useState(false);
	const [offline, setOffline] = useState(false);
	const [exhausted, setExhausted] = useState(false);

	// Refs, not state: these are read inside the fetch to decide whether to run
	// at all, and reading them from state would capture a stale value in the
	// closure and let two fetches race for the same offset.
	const offsetRef = useRef(0);
	const inFlight = useRef(false);
	const failures = useRef(0);
	// A stage change invalidates in-flight work; the token lets a late response
	// from the old stage be discarded instead of merged into the new pool.
	const token = useRef(0);
	/**
	 * The next try after a failure. Nothing else asks again: the deck's
	 * prefetch only runs once a deck exists, so a first page that failed left
	 * the feed on its skeleton until the app was restarted (2026-12-07), and
	 * the offline bar, once up, stopped every later page.
	 */
	const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const clearRetry = useCallback(() => {
		if (retryTimer.current) clearTimeout(retryTimer.current);
		retryTimer.current = null;
	}, []);
	useEffect(() => clearRetry, [clearRetry]);

	// Joined, because the caller derives these arrays per render: depending on
	// array identity would re-run the effect every render and refetch forever.
	const citiesKey = cities.join(",");
	const likedKey = likedCommunityIds.join(",");

	/**
	 * The scope keys are read through refs inside `load`, not closed over as
	 * dependencies.
	 *
	 * `cities` is derived from the buyer's geo signals, so it changes on almost
	 * every right-swipe. When `load` depended on it, the identity of `load`
	 * changed with it, which re-ran the reset effect below: a full refetch from
	 * offset 0 that threw away every accumulated page, mid-session, while the
	 * buyer was mid-deck. Combined with the screen's old `pool` dependency this
	 * was what replaced a card the buyer had already peeked at, about a
	 * round-trip after they swiped.
	 *
	 * Newly liked cities legitimately widen the pool, but that belongs in the
	 * NEXT page — `fetchMore` picks the current values up from these refs — never
	 * in a reset. Only a stage change invalidates what has already been fetched.
	 */
	const citiesRef = useRef(citiesKey);
	citiesRef.current = citiesKey;
	const likedRef = useRef(likedKey);
	likedRef.current = likedKey;

	// By value, for the same reason: the caller builds the object per render.
	const focusKind = focus?.kind;
	const focusId = focus?.id;

	// What this screen read of the whole pool is what the next one starts from.
	useEffect(() => {
		if (focusKind === undefined && pool.communities.length > 0) {
			lastWhole = pool;
		}
	}, [pool, focusKind]);

	const rankedRef = useRef(ranked);
	rankedRef.current = ranked;
	/** Ranked homes are on for this pool: never on a place's own page. */
	const rankedMode = ranked !== undefined && focusKind === undefined;
	/** This pool is one neighbourhood's: its homes for sale. */
	const homesOfPlace = focusKind === "community";

	const load = useCallback(
		async (reset: boolean) => {
			if (inFlight.current) return;
			inFlight.current = true;
			const mine = token.current;
			const offset = reset ? 0 : offsetRef.current;
			if (reset || offset === 0) setLoading(true);

			try {
				// Ranked: the pool endpoint gave every neighbourhood and city on its
				// first page (`videosOnly`), so a later page is homes only — asked of
				// the ranking, not read off the pool's fixed order.
				if (rankedMode && offset > 0) {
					const body = rankedRef.current?.();
					if (!body) return;
					const page = await rankedPage(body);
					if (mine !== token.current) return;
					failures.current = 0;
					setOffline(false);
					setExhausted(page.done);
					setPool((prev) => mergePool(prev, page.pool));
					return;
				}
				const scopedCities = citiesRef.current;
				const scopedLiked = likedRef.current;
				// The whole pool is one request for every screen that reads it.
				const whole =
					offset === 0 && focusKind === undefined && !samplerEnabled();
				const parsed = await poolAt(
					feedPoolUrl({
						// DEV SAMPLER: request the pool as stage 4 so listings and
						// communities are in the payload at all. The §0.2 gate is not
						// bypassed — stage 4 IS the unlocked stage, and the funnel store's
						// real stage is untouched; only this fetch asks for a fuller pool so
						// every card kind is testable without walking the funnel.
						// A neighbourhood's own deck likewise: the buyer asked for its
						// homes by name, which is what stage 4 is — the gate is on what
						// the feed offers unasked (`hooks/use-test-homes.ts` asks the
						// same way).
						stage: samplerEnabled() || homesOfPlace ? 4 : stage,
						offset,
						// The sampler asks for the server's maximum in one go. Its deck
						// is composed from whatever the pool holds, so a 12-card page
						// meant only the first twelve filmed cards were ever reachable —
						// with fifteen listings filmed, three were invisible however far
						// you swiped (owner 2026-08-21).
						limit: samplerEnabled() ? SAMPLER_PAGE_SIZE : FIRST_PAGE_SIZE,
						cities: scopedCities ? scopedCities.split(",") : [],
						likedCommunityIds: scopedLiked ? scopedLiked.split(",") : [],
						/**
						 * Every card in the deck has a video (owner 2026-08-21: "on ios,
						 * only show cards with videos, either community or listing").
						 *
						 * This overrides spec-v3 §0.7, which treats "no video" as a
						 * first-class card state — that stays true of the schema and of
						 * every other surface, but the phone deck now shows only what has
						 * been filmed. It is a deliberate narrowing of the inventory, not
						 * a rendering change: 15 listings and ~8 communities have a ready
						 * video today, out of 260 and 8,684.
						 *
						 * `videoFirst` is still what the dev sampler wants — it keeps the
						 * whole pool and only reorders, so the sampler can still exercise
						 * a photo-only card.
						 *
						 * A neighbourhood's own deck is the exception (phase783; owner,
						 * 2026-12-07: 「现在把fmls 的listing全面接入communities」): every
						 * home for sale there, filmed or not — a home's card is drawn
						 * from its photos (`HomePhotoFace`), not from a film.
						 */
						videosOnly: !homesOfPlace,
						// Dev sampler wants the video cards in the payload at all; the
						// server has to FETCH them, sorting a page cannot surface a row it
						// never read. See lib/feed/dev-sampler.ts.
						...(samplerEnabled() ? { videoFirst: true } : {}),
						...(focusKind && focusId
							? { focus: { kind: focusKind, id: focusId } }
							: {}),
						// Ranked: no homes from the pool's pages — the ranking sends them.
						// A neighbourhood's deck: its homes, whatever the build shows
						// elsewhere (`useHomesOn` — everyone since phase562).
						...(rankedMode
							? { listings: false }
							: homesOfPlace
								? { listings: true }
								: {}),
					}),
					failures.current === 0 ? FIRST_TRY_TIMEOUT_MS : FETCH_TIMEOUT_MS,
					whole ? stage : null,
				);
				if (mine !== token.current) return;

				failures.current = 0;
				setOffline(false);
				offsetRef.current =
					offset + (samplerEnabled() ? SAMPLER_PAGE_SIZE : FIRST_PAGE_SIZE);
				let next = parsed.pool;
				let done = parsed.done;
				if (rankedMode) {
					const body = rankedRef.current?.();
					if (body) {
						// A ranked page that fails leaves the places standing: the feed
						// works without homes, as the store build does.
						try {
							const page = await rankedPage(body);
							next = mergePool(next, page.pool);
							done = page.done;
						} catch {
							done = false;
						}
					}
					if (mine !== token.current) return;
				}
				setExhausted(done);
				setPool((prev) => (reset ? next : mergePool(prev, next)));
			} catch {
				if (mine !== token.current) return;
				failures.current += 1;
				// §1.9 "两次静默重试": the first failure shows nothing at all. The bar
				// appears only once the network looks genuinely gone, so a single slow
				// request does not flash an offline warning at a buyer who is online.
				if (failures.current >= OFFLINE_AFTER_FAILURES) setOffline(true);
				clearRetry();
				retryTimer.current = setTimeout(
					() => {
						retryTimer.current = null;
						if (mine === token.current) void loadRef.current(reset);
					},
					Math.min(RETRY_FIRST_MS * 2 ** (failures.current - 1), RETRY_MAX_MS),
				);
			} finally {
				if (mine === token.current) setLoading(false);
				inFlight.current = false;
			}
		},
		[stage, focusKind, focusId, rankedMode, homesOfPlace, clearRetry],
	);
	const loadRef = useRef(load);
	loadRef.current = load;

	/**
	 * The whole pool starts from the page kept on the phone, if this launch
	 * has nothing yet (phase844, `lib/feed/pool-cache.ts`): the deck is dealt
	 * from it at once, and the request below replaces it when it answers.
	 */
	useEffect(() => {
		if (!enabled || focusKind !== undefined || samplerEnabled()) return;
		let live = true;
		void storedPool(stage).then((kept) => {
			if (!live || !kept) return;
			setPool((p) =>
				p.geoUnits.length + p.communities.length + p.listings.length === 0
					? kept
					: p,
			);
		});
		return () => {
			live = false;
		};
	}, [enabled, focusKind, stage]);

	// ONLY a stage change rebuilds the pool: the server gates its listing rows by
	// stage, so a stage-4 deck must not be composed from the stage-1 payload.
	// Nothing else may reset — see the note on `citiesRef` above. (A different
	// `focus` is a different pool altogether; no screen changes its own.)
	useEffect(() => {
		if (!enabled) return;
		token.current += 1;
		clearRetry();
		offsetRef.current = 0;
		failures.current = 0;
		setExhausted(false);
		void load(true);
	}, [enabled, load, clearRetry]);

	const fetchMore = useCallback(() => {
		if (exhausted || offline) return;
		void load(false);
	}, [exhausted, offline, load]);

	const retry = useCallback(() => {
		clearRetry();
		failures.current = 0;
		setOffline(false);
		void load(offsetRef.current === 0);
	}, [load, clearRetry]);

	/*
	 * A fresh ranked page for the buyer as they are now. Not through `load`:
	 * it must not wait behind, or be dropped by, a page already in flight —
	 * a like should reach the server even while the next page is loading.
	 */
	const refreshing = useRef(false);
	const refreshRanked = useCallback(() => {
		if (!rankedMode || refreshing.current) return;
		const body = rankedRef.current?.();
		if (!body) return;
		refreshing.current = true;
		const mine = token.current;
		rankedPage(body)
			.then((page) => {
				if (mine !== token.current) return;
				setPool((prev) => mergePool(prev, page.pool));
			})
			.catch(() => {})
			.finally(() => {
				refreshing.current = false;
			});
	}, [rankedMode]);

	return {
		pool,
		loading,
		offline,
		exhausted,
		fetchMore,
		retry,
		refreshRanked,
	};
}
