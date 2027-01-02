/**
 * API base resolution (PLAN §2 "API base", a 05 §5.6 prerequisite).
 *
 * The legacy feed screen hardcoded a `trycloudflare.com` tunnel URL that is long
 * dead — every ephemeral tunnel URL eventually is, which is exactly why this
 * cannot live in a source constant. Resolution order:
 *
 *   1. `EXPO_PUBLIC_API_BASE` — set in the shell for LAN / tunnel dev. Expo
 *      inlines `EXPO_PUBLIC_*` at bundle time, so this works in Expo Go with no
 *      native rebuild.
 *   2. `app.json` → `expo.extra.apiBase` — the committed default (production).
 *   3. A hardcoded production fallback, so a malformed config degrades to the
 *      real API rather than to `undefined/api/...`.
 *
 * Trailing slashes are stripped here so callers can always write `${apiBase()}/api/...`.
 */
import Constants from "expo-constants";
import { useLangStore } from "../../state/lang";
import { LISTINGS_IN_APP } from "../listings-in-app";

const PRODUCTION = "https://www.percho.co";

function trimSlash(url: string): string {
	return url.replace(/\/+$/, "");
}

export function apiBase(): string {
	const fromEnv = process.env.EXPO_PUBLIC_API_BASE;
	if (fromEnv && fromEnv.trim().length > 0) return trimSlash(fromEnv.trim());

	const extra = Constants.expoConfig?.extra as
		| { apiBase?: unknown }
		| undefined;
	const configured = extra?.apiBase;
	if (typeof configured === "string" && configured.trim().length > 0) {
		return trimSlash(configured.trim());
	}

	return PRODUCTION;
}

/** `/api/mobile/listing/<id-or-slug>` — the task-2 detail endpoint (§2.1). */
export function listingDetailUrl(idOrSlug: string): string {
	return `${apiBase()}/api/mobile/listing/${encodeURIComponent(idOrSlug)}`;
}

/**
 * What Saved writes of these places (phase1595): `/api/mobile/communities?ids=`
 * and `/api/mobile/listings?ids=`, 24 ids at most.
 */
export function savedPlacesUrl(
	kind: "community" | "listing",
	ids: readonly string[],
): string {
	const path = kind === "listing" ? "listings" : "communities";
	return `${apiBase()}/api/mobile/${path}?ids=${ids.join(",")}`;
}

/**
 * `/api/mobile/finder/homes` — every home for sale or under contract, as
 * Filters read them (phase1653); `ids`, with which listing each is (phase1668).
 */
export function liveHomesUrl(ids = false): string {
	return `${apiBase()}/api/mobile/finder/homes${ids ? "?ids=1" : ""}`;
}

/**
 * An answer with its lines in the buyer's language beside its English
 * (`inLang`, phase1593). In English the address is as it was.
 */
function inTheirLanguage(url: string): string {
	const { lang } = useLangStore.getState();
	if (lang === "en") return url;
	return `${url}${url.includes("?") ? "&" : "?"}lang=${lang}`;
}

/** `/api/mobile/community/<id-or-slug>` — the community detail endpoint. */
export function communityDetailUrl(idOrSlug: string): string {
	return inTheirLanguage(
		`${apiBase()}/api/mobile/community/${encodeURIComponent(idOrSlug)}`,
	);
}

/**
 * `/api/mobile/community/<id-or-slug>/around?film=1` — the page after a film
 * (phase663). `film=1` (phase714): the kinds hold the film's own places too.
 */
export function communityAroundUrl(idOrSlug: string): string {
	return inTheirLanguage(
		`${apiBase()}/api/mobile/community/${encodeURIComponent(idOrSlug)}/around?film=1`,
	);
}

/**
 * A community cover cut small by the site's own `/api/photo/<size>/…`
 * (`apps/web/lib/photos/sizes.ts`) instead of the Storage original, a
 * megabyte of it and up to 2.6. A picture that is not in `community-covers`
 * comes back as it is.
 */
function coverAt(
	size: "cover" | "coverWide" | "coverThird",
	heroUrl: string,
): string {
	const m = /\/storage\/v1\/object\/public\/community-covers\/(.+)$/.exec(
		heroUrl,
	);
	return m ? `${apiBase()}/api/photo/${size}/${m[1]}` : heroUrl;
}

/** As a portrait card, half a row wide (phase1000). */
export const coverCardUrl = (heroUrl: string): string =>
	coverAt("cover", heroUrl);

/** As a small square or 4:3: a list's row (phase1597). */
export const coverWideUrl = (heroUrl: string): string =>
	coverAt("coverWide", heroUrl);

/**
 * As a mark on the map: a file of its own beside the cover
 * (`apps/web/lib/communities/cover-mark.ts`). Seventy are drawn at once and an
 * iPhone asks for four at a time, so it must not wait on our server. One that
 * is not there is an error the mark answers with `coverWideUrl`.
 */
export const coverMarkUrl = (heroUrl: string): string =>
	heroUrl.replace("/community-covers/", "/community-covers/marks/");

/** As one of the three under "You may also like" (phase1597). */
export const coverThirdUrl = (heroUrl: string): string =>
	coverAt("coverThird", heroUrl);

/** `/api/mobile/city/<slug>` — a city's Explore page. */
export function cityDetailUrl(slug: string): string {
	return inTheirLanguage(
		`${apiBase()}/api/mobile/city/${encodeURIComponent(slug)}`,
	);
}

/** `/api/mobile/area/<slug>` — a metro area's page (phase1461; `AreaDetailDTO`). */
export function areaDetailUrl(slug: string): string {
	return inTheirLanguage(
		`${apiBase()}/api/mobile/area/${encodeURIComponent(slug)}`,
	);
}

/** `/api/mobile/city/<slug>/around` — the same page after a city's film (phase714). */
export function cityAroundUrl(slug: string): string {
	return inTheirLanguage(
		`${apiBase()}/api/mobile/city/${encodeURIComponent(slug)}/around`,
	);
}

/** `/api/mobile/film/<uid>` — what a card draws over one film (phase1593, `FilmWords`). */
export function filmUrl(uid: string): string {
	return inTheirLanguage(`${apiBase()}/api/mobile/film/${uid}`);
}

/** `/api/mobile/feed` — the stage-aware pool endpoint (spec-v3 §1.7). */
export function feedPoolUrl(params: {
	stage: number;
	offset: number;
	limit: number;
	/** Funnel city scope; also the stage-3 preview join key. */
	cities?: readonly string[];
	likedCommunityIds?: readonly string[];
	videosOnly?: boolean;
	/**
	 * Dev-only: ask the server to hoist listings that have a 9:16 video into the
	 * page. Distinct from `videosOnly`, which DROPS photo-only listings and so
	 * hides §0.7's "no video is a first-class state".
	 */
	videoFirst?: boolean;
	/**
	 * Narrow the pool to one place (phase404): a city by its unit id
	 * (`city:suwanee-ga`), a neighbourhood by slug. The server does the
	 * narrowing — `apps/web/lib/feed/pool-focus.ts`.
	 */
	focus?: { kind: "city" | "community"; id: string };
	/**
	 * Ask for homes whatever the build shows — only `hooks/use-test-homes.ts`
	 * passes it, and only in a development bundle. Absent, the build decides.
	 */
	listings?: boolean;
	/** False: the homes alone, none of the filmed places (phase1597). */
	places?: boolean;
}): string {
	const q = new URLSearchParams({
		stage: String(params.stage),
		offset: String(params.offset),
		limit: String(params.limit),
	});
	const listings = params.listings ?? LISTINGS_IN_APP;
	// Filmed places only and no homes: the server answers with every filmed
	// place whoever asks, so the buyer's cities and likes would only make the
	// URL theirs alone and keep it out of the CDN's cache (phase844).
	const scoped = !params.videosOnly || listings;
	if (scoped && params.cities?.length) q.set("cities", params.cities.join(","));
	if (scoped && params.likedCommunityIds?.length) {
		q.set("likedCommunityIds", params.likedCommunityIds.join(","));
	}
	if (params.videosOnly) q.set("videosOnly", "1");
	if (params.videoFirst) q.set("videoFirst", "1");
	if (params.focus) q.set(params.focus.kind, params.focus.id);
	// What is drawn over a film is asked for as it comes up (`filmUrl`): every
	// film's was 5 of this answer's 7 MB (phase1593).
	q.set("words", "0");
	if (!listings) q.set("listings", "0");
	if (params.places === false) q.set("places", "0");
	return `${apiBase()}/api/mobile/feed?${q.toString()}`;
}

/** `/api/mobile/account` — DELETE with a Bearer token removes the account. */
export function accountUrl(): string {
	return `${apiBase()}/api/mobile/account`;
}

/** `/api/mobile/events` — the telemetry queue's drain target (phase C). */
export function eventsUrl(): string {
	return `${apiBase()}/api/mobile/events`;
}

/**
 * `/api/leads` — the web app's public lead endpoint, shared as-is: it
 * validates, derives the agent server-side, and its DB trigger owns the
 * notification email. The tour sheet POSTs here.
 */
export function leadsUrl(): string {
	return `${apiBase()}/api/leads`;
}

/** `/api/mobile/rates` — this week's Freddie Mac averages (phase D). */
export function ratesUrl(): string {
	return `${apiBase()}/api/mobile/rates`;
}

/**
 * Appended to every listing-bearing request when this build shows no homes
 * (`lib/listings-in-app.ts`): the server then reads no listing rows at all.
 */
const LISTINGS_FLAG = LISTINGS_IN_APP ? "" : "&listings=0";

/**
 * `/api/mobile/search?q=…` — listings + communities by text (phase D).
 * `basic=1` (phase1554): this build has a card for a place with no film, so
 * Search may answer with one.
 */
export function searchUrl(q: string): string {
	return `${apiBase()}/api/mobile/search?q=${encodeURIComponent(q)}&basic=1${LISTINGS_FLAG}`;
}

/** `/api/mobile/basic?kind=…&slug=…` — the card of a place with no film (phase1554). */
export function basicCardUrl(kind: string, slug: string): string {
	return `${apiBase()}/api/mobile/basic?kind=${kind}&slug=${encodeURIComponent(slug)}`;
}

/** `/api/mobile/basic?in=<city>` — the cards of a city's communities with no film. */
export function basicWithinUrl(citySlug: string): string {
	return `${apiBase()}/api/mobile/basic?in=${encodeURIComponent(citySlug)}`;
}

/**
 * `/api/mobile/lookup` — the community a home is in (phase977). `keep` when
 * the lookup is opened (logged); the Search row's preview sends without it.
 * `homes` is `useHomesOn()` — the house itself is shown under the rule the
 * filmed homes are (open to everyone since phase562), not `LISTINGS_IN_APP`,
 * which still keeps homes out of Search's results and the map (phase989:
 * with `LISTINGS_FLAG` here the server was told to leave the house out).
 */
export function lookupUrl(
	q: string,
	from: "agent" | "search",
	keep: boolean,
	homes: boolean,
): string {
	return `${apiBase()}/api/mobile/lookup?q=${encodeURIComponent(q)}&from=${from}&keep=${keep ? 1 : 0}&listings=${homes ? 1 : 0}`;
}

/** `/api/mobile/community-request` — "Request this community" (phase507). */
export function communityRequestUrl(): string {
	return `${apiBase()}/api/mobile/community-request`;
}

/** `/api/mobile/map/places` — every live place as a point, for the
 *  zoomed-out map (phase531). */
export function mapPlacesUrl(): string {
	return `${apiBase()}/api/mobile/map/places`;
}

/** The box a map read asks about. */
export interface MapBounds {
	minLat: number;
	maxLat: number;
	minLng: number;
	maxLng: number;
}

const boundsQuery = (b: MapBounds) =>
	new URLSearchParams({
		minLat: String(b.minLat),
		maxLat: String(b.maxLat),
		minLng: String(b.minLng),
		maxLng: String(b.maxLng),
	});

/** `/api/mobile/map/basic` — the places with no film (phase1566): a box's
 *  communities, or with no box every city and metro area. */
export function mapBasicUrl(b?: MapBounds): string {
	const url = `${apiBase()}/api/mobile/map/basic`;
	return b ? `${url}?${boundsQuery(b).toString()}` : url;
}

/** `/api/mobile/map?minLat=…` — communities + homes in the viewport
 *  (phase281, the zoom-band map). */
export function mapUrl(b: MapBounds): string {
	const q = boundsQuery(b);
	if (!LISTINGS_IN_APP) q.set("listings", "0");
	return `${apiBase()}/api/mobile/map?${q.toString()}`;
}

/**
 * `/api/mobile/similar?likedIds=…` — "buyers who liked these also liked",
 * scored 0..1 per listing id (phase303). Caller caps the id count; the
 * server re-caps at 50 regardless.
 */
/** `POST /api/mobile/feed/ranked` — a page of the whole catalogue for one buyer. */
export function feedRankedUrl(): string {
	return `${apiBase()}/api/mobile/feed/ranked`;
}

export function similarUrl(likedIds: readonly string[]): string {
	return `${apiBase()}/api/mobile/similar?likedIds=${likedIds
		.map(encodeURIComponent)
		.join(",")}`;
}

/** `/api/mobile/areas` — county shapes + their metrics, for the lens map. */
export function areasUrl(): string {
	return `${apiBase()}/api/mobile/areas`;
}

/** `/api/mobile/schools` — every GA school as a point, for the school layer. */
export function schoolsUrl(): string {
	return `${apiBase()}/api/mobile/schools`;
}
