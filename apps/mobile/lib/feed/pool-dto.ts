/**
 * Wire → engine narrowing for `/api/mobile/feed`'s pool payload.
 *
 * The server hand-types its DTOs (`apps/web/lib/feed/*`) because
 * `database.types.ts` is a stub, so there is no generated contract binding the
 * two sides. This module is that binding, and it is deliberately strict: an
 * unparseable row is DROPPED, never defaulted. A listing without a price label
 * or a unit without a centroid would otherwise reach a card as an empty string or
 * a (0,0) coordinate — a fabricated value, which §3's "real or absent" rule
 * forbids more strongly than it forbids a short deck.
 *
 * Pure: no react/react-native/expo/zustand, so it is testable on its own.
 */
import {
	type CommunityCommute,
	type CommunityHomeFacts,
	HOME_AMENITIES,
	HOME_FEATURES,
	HOME_KINDS,
	type HomeSpan,
	WORK_PLACES,
	type WorkPlace,
} from "@percho/shared/community-profile";
import { DIMS } from "@percho/shared/dims";
import { GLANCE_MAX_CELLS, GLANCE_TOPICS } from "@percho/shared/glance";
import type { GlanceCell, PlaceGlance } from "@percho/shared/glance";
import type { CardIconName } from "@percho/shared/icons";
import { CARD_ICON_NAMES } from "@percho/shared/icons";
import type { DimKey } from "@percho/shared/types";
import type {
	CommunityCardV3,
	CommunityReasonV3,
	CommunitySignalV3,
	DoorPhoto,
	ListingCardV3,
	ListingPhoto,
	NeighborhoodScores,
	ScoreDimension,
	ScoreDimensionKey,
	SpotlightBy,
} from "./card-types";
import { TRADEOFFS } from "./content";
import { mostSold } from "./for-sale";
import type { FeedPool } from "./generate-feed";
import type { GeoLevel, GeoStats, GeoUnit } from "./geo-unit";
import { GEO_LEVELS } from "./geo-unit";
import { parseSubtitles } from "./subtitles";

function str(v: unknown): string | undefined {
	return typeof v === "string" && v.length > 0 ? v : undefined;
}

function num(v: unknown): number | undefined {
	return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function rec(v: unknown): Record<string, unknown> | null {
	return typeof v === "object" && v !== null && !Array.isArray(v)
		? (v as Record<string, unknown>)
		: null;
}

function level(v: unknown): GeoLevel | undefined {
	return GEO_LEVELS.find((l) => l === v);
}

/** Only dims the shared vocabulary actually defines — no unknown keys. */
function dims(v: unknown): DimKey[] {
	if (!Array.isArray(v)) return [];
	return v.filter((d): d is DimKey => typeof d === "string" && d in DIMS);
}

/**
 * The three "why people love it" tiles.
 *
 * Strict for the same reason the rest of this module is: a reason whose `icon` is
 * not in the shipped font renders a TOFU BOX on device and nowhere else — the
 * exact failure class `theme/icon-font.test.ts` exists to catch on the app side,
 * except here the bad name comes off the wire where no test can see it. An
 * unknown icon drops the whole tile rather than substituting a default glyph:
 * a wrong picture under a resident's words is a fabricated claim, and three
 * tiles is a target, not a quota.
 *
 * `fact` is optional and absent on most real tiles (57.1% of communities have
 * none at all) — see `CommunityCardV3.reasons`.
 */
function reasons(v: unknown): CommunityReasonV3[] {
	if (!Array.isArray(v)) return [];
	const out: CommunityReasonV3[] = [];
	for (const item of v) {
		const raw = rec(item);
		if (!raw) continue;
		const label = str(raw.label);
		const icon = CARD_ICON_NAMES.find((n) => n === raw.icon) as
			| CardIconName
			| undefined;
		if (!label || !icon) continue;
		const fact = str(raw.fact);
		out.push({ label, icon, ...(fact ? { fact } : {}) });
	}
	return out;
}

/**
 * The lifestyle signals, each with the glyph the server picked for it.
 *
 * The glyph is dropped when the shipped subset font cannot draw it — the same
 * check the reason tiles do, and for the same reason: an icon name now crosses
 * the wire, and a name this build's font lacks renders as a tofu box. Dropping
 * the icon keeps the LABEL, which is the part that carries meaning.
 */
function signals(v: unknown): CommunitySignalV3[] {
	if (!Array.isArray(v)) return [];
	const out: CommunitySignalV3[] = [];
	for (const item of v) {
		const raw = rec(item);
		if (!raw) continue;
		const label = str(raw.label);
		if (!label) continue;
		const icon = CARD_ICON_NAMES.find((n) => n === raw.icon) as
			| CardIconName
			| undefined;
		out.push({ label, ...(icon ? { icon } : {}) });
	}
	return out;
}

function strings(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	return v.filter((s): s is string => typeof s === "string" && s.length > 0);
}

/**
 * The tour's per-place progress segments.
 *
 * Validated harder than `signals` is, and for a different reason: a bad string
 * costs a wrong chip, whereas a bad `endFraction` lays out the whole dashed bar
 * wrong. Every entry must be a finite fraction in (0, 1] and the sequence must
 * RISE — that is what makes each dash's width (this end minus the last) a
 * positive number. Anything else yields `[]` and the card draws a plain bar,
 * which needs no structure to be correct.
 */
export function tourSegments(v: unknown): {
	name: string;
	endFraction: number;
	distance?: string;
}[] {
	if (!Array.isArray(v)) return [];
	const out: ReturnType<typeof tourSegments> = [];
	let prev = 0;
	for (const raw of v) {
		const r = rec(raw);
		if (r === null) return [];
		const endFraction = num(r.endFraction);
		if (endFraction === undefined || endFraction <= prev || endFraction > 1)
			return [];
		prev = endFraction;
		// The distance is a free string the server formats ("0.9 mi"); unlike
		// `endFraction` a bad one costs a wrong word on the label, not a wrong
		// bar, so it is dropped on its own rather than failing the whole tour.
		const distance = str(r.distance);
		out.push({
			name: str(r.name) ?? "",
			endFraction,
			...(distance ? { distance } : {}),
		});
	}
	return out;
}

/**
 * The place line and figures printed with a card.
 *
 * The server words these and the block draws them as sent, so the check is
 * only that each piece is something to print: a place with no lead is no
 * glance, and a cell missing its figure or its label is dropped on its own —
 * two figures are better than none. An unknown `topic` (a newer server) keeps
 * the figure and loses the way in.
 */
function glance(v: unknown): PlaceGlance | undefined {
	const raw = rec(v);
	const place = rec(raw?.place);
	const lead = str(place?.lead);
	if (!raw || !lead) return undefined;
	const rest = str(place?.rest);
	const cells = glanceCells(raw.cells);
	const named = glanceCells(raw.named);
	return {
		place: { lead, ...(rest ? { rest } : {}) },
		cells,
		...(named.length > 0 ? { named } : {}),
	};
}

function glanceCells(v: unknown): GlanceCell[] {
	const cells: GlanceCell[] = [];
	for (const item of Array.isArray(v) ? v : []) {
		const cell = rec(item);
		const value = str(cell?.value);
		const label = str(cell?.label);
		if (!value || !label) continue;
		const topic = GLANCE_TOPICS.find((t) => t === cell?.topic);
		cells.push({ value, label, ...(topic ? { topic } : {}) });
		if (cells.length === GLANCE_MAX_CELLS) break;
	}
	return cells;
}

function homeSpan(v: unknown): HomeSpan | undefined {
	const raw = rec(v);
	const lo = num(raw?.lo);
	const mid = num(raw?.mid);
	const hi = num(raw?.hi);
	return lo !== undefined && mid !== undefined && hi !== undefined
		? { lo, mid, hi }
		: undefined;
}

/**
 * What the homes sold in a community are. Without the count the figures have
 * no basis to print, so the block is dropped whole; a kind or an amenity this
 * build does not know (a newer server) is left out on its own.
 */
function homeFacts(v: unknown): CommunityHomeFacts | undefined {
	const raw = rec(v);
	const sales = num(raw?.sales);
	const since = str(raw?.since);
	if (!raw || sales === undefined || !since) return undefined;
	const built = homeSpan(raw.built);
	const sqft = homeSpan(raw.sqft);
	const lotAcres = homeSpan(raw.lotAcres);
	const duesMonthly = num(raw.duesMonthly);
	const beds = homeSpan(raw.beds);
	return {
		sales,
		since,
		// The server's order — commonest first — is kept.
		kinds: strings(raw.kinds).flatMap(
			(k) => HOME_KINDS.find((known) => known === k) ?? [],
		),
		...(built ? { built } : {}),
		...(sqft ? { sqft } : {}),
		...(lotAcres ? { lotAcres } : {}),
		...(duesMonthly !== undefined ? { duesMonthly } : {}),
		amenities: HOME_AMENITIES.filter((a) => strings(raw.amenities).includes(a)),
		...(beds ? { beds } : {}),
		// Absent from a server before phase1093; an empty list is a count with none.
		...(Array.isArray(raw.features)
			? {
					features: HOME_FEATURES.filter((f) =>
						strings(raw.features).includes(f),
					),
				}
			: {}),
	};
}

/**
 * The drive to each place of work (phase1095). A place this build does not
 * know is left out; a drive without both figures, or with rush under
 * off-peak, is no drive; a block with none is dropped whole.
 */
function commute(v: unknown): CommunityCommute | undefined {
	const raw = rec(v);
	const asOf = str(raw?.asOf);
	const to = rec(raw?.to);
	if (!asOf || !to) return undefined;
	const out: Partial<Record<WorkPlace, { offPeak: number; rush: number }>> = {};
	for (const place of WORK_PLACES) {
		const drive = rec(to[place]);
		const offPeak = num(drive?.offPeak);
		const rush = num(drive?.rush);
		if (offPeak !== undefined && rush !== undefined && rush >= offPeak) {
			out[place] = { offPeak, rush };
		}
	}
	return Object.keys(out).length > 0 ? { asOf, to: out } : undefined;
}

/** What homes here cost; dropped whole when a figure or its basis is missing. */
function priceRange(v: unknown): CommunityCardV3["priceRange"] {
	const raw = rec(v);
	const span = homeSpan(v);
	const count = num(raw?.count);
	const basis = raw?.basis;
	if (!span || count === undefined) return undefined;
	if (basis !== "sold" && basis !== "asking") return undefined;
	return { ...span, basis, count };
}

/** The Spotlight's agent; dropped whole when the name or email is missing. */
function spotlightBy(v: unknown): SpotlightBy | undefined {
	const raw = rec(v);
	const name = str(raw?.name);
	const email = str(raw?.email);
	if (!raw || !name || !email) return undefined;
	const agentId = str(raw.agentId);
	return {
		...(agentId ? { agentId } : {}),
		name,
		brokerage: str(raw.brokerage) ?? null,
		phone: str(raw.phone) ?? null,
		email,
		photoUrl: str(raw.photoUrl) ?? null,
	};
}

function stats(v: unknown): GeoStats {
	const raw = rec(v);
	if (!raw) return {};
	const out: GeoStats = {};
	const median = rec(raw.medianListPrice);
	const value = num(median?.value);
	const sampleSize = num(median?.sampleSize);
	// Both or neither: a median with no sample size is exactly the unqualified
	// statistic the server's 8-listing floor exists to prevent.
	if (value !== undefined && sampleSize !== undefined) {
		out.medianListPrice = { value, sampleSize };
	}
	const active = num(raw.activeListings);
	if (active !== undefined && active > 0) out.activeListings = active;
	return out;
}

export function parseGeoUnit(v: unknown): GeoUnit | null {
	const raw = rec(v);
	if (!raw) return null;
	const id = str(raw.id);
	const name = str(raw.name);
	const state = str(raw.state);
	const lvl = level(raw.level);
	const centroid = rec(raw.centroid);
	const lat = num(centroid?.lat);
	const lng = num(centroid?.lng);
	if (!id || !name || !state || !lvl) return null;
	// No coordinates → no map thumb and no distance math. (0,0) is the Gulf of
	// Guinea, so a missing centroid drops the unit rather than relocating it.
	if (lat === undefined || lng === undefined) return null;

	const parentId = str(raw.parentId);
	const heroUrl = str(raw.heroUrl);
	const videoUrl = str(raw.videoUrl);
	const stills = videoUrl ? [] : strings(raw.stills);
	const within = num(raw.basicCommunities);
	const citySlug = str(raw.citySlug);
	const areaName = str(raw.areaName);
	const areaSlug = str(raw.areaSlug);
	const citySlugs = areaSlug ? strings(raw.citySlugs) : [];
	const also = areaSlug ? str(raw.also) : undefined;
	const segments = tourSegments(raw.tourSegments);
	// Same shape, same checks: a chapter bar with a bad boundary is as wrong
	// as a place bar with one.
	const chapters = tourSegments(raw.tourChapters).map(
		({ name, endFraction }) => ({ name, endFraction }),
	);
	const placeGlance = glance(raw.glance);
	const heat = num(raw.heat);
	const frameCredits = parseSubtitles(raw.frameCredits);
	return {
		id,
		level: lvl,
		name,
		state,
		...(parentId ? { parentId } : {}),
		centroid: { lat, lng },
		...(heroUrl ? { heroUrl } : {}),
		...(videoUrl ? { videoUrl } : {}),
		...(stills.length > 0 ? { stills } : {}),
		...(within ? { basicCommunities: within } : {}),
		...(citySlug ? { citySlug } : {}),
		...(areaName ? { areaName } : {}),
		...(areaSlug ? { areaSlug } : {}),
		...(citySlugs.length > 0 ? { citySlugs } : {}),
		...(also ? { also } : {}),
		...(segments.length > 0 ? { tourSegments: segments } : {}),
		...(chapters.length > 0 ? { tourChapters: chapters } : {}),
		...(frameCredits.length > 0 ? { frameCredits } : {}),
		...(placeGlance ? { glance: placeGlance } : {}),
		...(heat !== undefined ? { heat } : {}),
		communityCount: num(raw.communityCount) ?? 0,
		sampleCommunityNames: strings(raw.sampleCommunityNames).slice(0, 3),
		stats: stats(raw.stats),
	};
}

/**
 * Neighborhood scores off the wire.
 *
 * Validated field by field rather than cast, like everything else in this file:
 * a malformed `dims` entry must not reach the renderer as a partially-shaped
 * object. In particular `score` distinguishes three states —
 *
 *   a finite number → show it
 *   explicit null    → "no source", the card shows an em dash
 *   anything else    → treat as null; never coerce to 0
 *
 * That last line is the whole point. `Number(undefined)` is NaN and
 * `Number(null)` is 0, so a sloppy parse here would silently claim a
 * neighbourhood scored zero on Safety.
 */
function scores(v: unknown): NeighborhoodScores | undefined {
	const raw = rec(v);
	if (!raw) return undefined;
	if (!Array.isArray(raw.dims)) return undefined;

	const valid: ScoreDimensionKey[] = [
		"safety",
		"schools",
		"convenience",
		"potential",
	];
	const dims: ScoreDimension[] = [];
	for (const entry of raw.dims) {
		const d = rec(entry);
		if (!d) continue;
		const key = str(d.key);
		const label = str(d.label);
		if (!key || !label) continue;
		if (!valid.includes(key as ScoreDimensionKey)) continue;
		const score = num(d.score);
		dims.push({
			key: key as ScoreDimensionKey,
			label,
			// `num` returns undefined for null/NaN/non-numbers alike, which is
			// exactly the "unknown" case — normalise it to null.
			score: score === undefined ? null : score,
			count: num(d.count) ?? 0,
			...(num(d.nearestM) !== undefined ? { nearestM: num(d.nearestM) } : {}),
			...(str(d.reason) ? { reason: str(d.reason) } : {}),
		});
	}
	if (dims.length === 0) return undefined;

	const overall = num(raw.overall);
	return { overall: overall === undefined ? null : overall, dims };
}

/** The home card's photos: entries without a URL are dropped, sizes kept when real. */
function listingPhotos(v: unknown): ListingPhoto[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((p): ListingPhoto[] => {
		if (typeof p !== "object" || p === null) return [];
		const r = p as Record<string, unknown>;
		const url = str(r.url);
		if (!url) return [];
		const w = num(r.w);
		const h = num(r.h);
		return [
			{
				url,
				w: w !== undefined && w > 0 ? w : null,
				h: h !== undefined && h > 0 ? h : null,
			},
		];
	});
}

export function parseListing(v: unknown): ListingCardV3 | null {
	const raw = rec(v);
	if (!raw) return null;
	const id = str(raw.id);
	const slug = str(raw.slug);
	const address = str(raw.address);
	const priceLabel = str(raw.priceLabel);
	const heroUrl = str(raw.heroUrl);
	// A listing card is a photo with a price on it. Missing either makes it a
	// blank card, which is worse than one fewer card in the deck.
	if (!id || !slug || !address || !priceLabel || !heroUrl) return null;

	const videoUrl = str(raw.videoUrl);
	const communityId = str(raw.communityId);
	const communityName = str(raw.communityName);
	const communityCounty = str(raw.communityCounty);
	const geoUnitId = str(raw.geoUnitId);
	const matchScore = num(raw.matchScore);
	// Both or neither — a lone coordinate cannot place a pin.
	const lat = num(raw.lat);
	const lng = num(raw.lng);
	const mapUrl = str(raw.mapUrl);
	// "Peachtree Corners, GA" — both parts or nothing. A lone state reads as a
	// broken sub-line under the street address.
	const city = str(raw.city);
	const state = str(raw.state);
	const locality = city && state ? `${city}, ${state}` : city;
	const zip = str(raw.zip);
	const description = strings(raw.description);
	const sc = scores(raw.scores);
	const d = dims(raw.dims);
	// >1 guard repeated client-side: a stale/hand-rolled server must not be able
	// to make the pill read "1 Photos".
	const photos = listingPhotos(raw.photos);
	const pc = num(raw.photoCount);
	const photoCount = pc !== undefined && pc > 1 ? Math.floor(pc) : undefined;
	return {
		kind: "listing",
		id,
		slug,
		address,
		priceLabel,
		...(num(raw.price) === undefined
			? {}
			: { price: num(raw.price) as number }),
		/*
		 * The three structured axes the trade-off bank measures against
		 * (`SideMatch`). The server has sent them since 2026-08-29; this parser
		 * silently dropped them until 08-30, which made every matcher-based
		 * question score nothing and rank nothing — the feature was inert on
		 * device while its unit tests passed on fixtures that set the fields by
		 * hand. `pool-dto.test.ts` now asserts them off the wire.
		 */
		...(num(raw.yearBuilt) === undefined
			? {}
			: { yearBuilt: num(raw.yearBuilt) as number }),
		...(num(raw.sqft) === undefined ? {} : { sqft: num(raw.sqft) as number }),
		...(num(raw.beds) === undefined ? {} : { beds: num(raw.beds) as number }),
		...(str(raw.styleTag) ? { styleTag: str(raw.styleTag) as string } : {}),
		bedBathSqft: str(raw.bedBathSqft) ?? "",
		heroUrl,
		...(videoUrl ? { videoUrl } : {}),
		...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
		...(mapUrl ? { mapUrl } : {}),
		...(locality ? { locality } : {}),
		...(zip ? { zip } : {}),
		...(description.length > 0 ? { description } : {}),
		...(sc ? { scores: sc } : {}),
		...(communityId ? { communityId } : {}),
		...(communityName ? { communityName } : {}),
		...(communityCounty ? { communityCounty } : {}),
		...(geoUnitId ? { geoUnitId } : {}),
		...(matchScore !== undefined ? { matchScore } : {}),
		...(d.length > 0 ? { dims: d } : {}),
		...(photoCount !== undefined ? { photoCount } : {}),
		...(str(raw.mlsNumber) ? { mlsNumber: str(raw.mlsNumber) as string } : {}),
		...(str(raw.fmlsUpdatedAt)
			? { fmlsUpdatedAt: str(raw.fmlsUpdatedAt) as string }
			: {}),
		...(str(raw.fmlsStatus)
			? { fmlsStatus: str(raw.fmlsStatus) as string }
			: {}),
		...(str(raw.listAgentName)
			? { listAgentName: str(raw.listAgentName) as string }
			: {}),
		...(str(raw.listOfficeName)
			? { listOfficeName: str(raw.listOfficeName) as string }
			: {}),
		...(photos.length > 1 ? { photos } : {}),
		...(str(raw.musicUrl) ? { musicUrl: str(raw.musicUrl) as string } : {}),
		// The server flags the gate variant; the client engine re-applies its own
		// gate on top, so these are carried through verbatim rather than inferred.
		...(raw.tease === true ? { tease: true as const } : {}),
		...(raw.preview === true ? { preview: true as const } : {}),
	};
}

export function parseCommunity(v: unknown): CommunityCardV3 | null {
	const raw = rec(v);
	if (!raw) return null;
	const id = str(raw.id);
	const slug = str(raw.slug);
	const name = str(raw.name);
	const city = str(raw.city);
	const state = str(raw.state);
	const heroUrl = str(raw.heroUrl);
	if (!id || !slug || !name || !city || !state || !heroUrl) return null;

	const county = str(raw.county);
	const videoUrl = str(raw.videoUrl);
	const stills = videoUrl ? [] : strings(raw.stills);
	const posterUrl = str(raw.posterUrl);
	const geoUnitId = str(raw.geoUnitId);
	// Both or neither — a lone coordinate cannot place a point.
	const lat = num(raw.lat);
	const lng = num(raw.lng);
	const priceLabel = str(raw.priceLabel);
	const homes = num(raw.homes);
	const pills = strings(raw.pills);
	const d = dims(raw.dims);
	const r = reasons(raw.reasons);
	// Distinctive lifestyle signals — the chip row's primary content
	// (2026-08-15). No validation beyond non-empty strings: the server owns the
	// vocabulary, and a stale build must not drop pills for the whole pool.
	const signalList = signals(raw.signals);
	const shows = strings(raw.filmTags);
	const segments = tourSegments(raw.tourSegments);
	const frameCredits = parseSubtitles(raw.frameCredits);
	const placeGlance = glance(raw.glance);
	const facts = homeFacts(raw.homeFacts);
	const drives = commute(raw.commute);
	const district = str(raw.schoolDistrict);
	const ramp = rec(raw.highway);
	const rampDisplay = str(ramp?.display);
	const rampLabel = str(ramp?.label);
	const prices = priceRange(raw.priceRange);
	const forSale = num(raw.homesForSale);
	const by = spotlightBy(raw.spotlightBy);
	return {
		kind: "community",
		id,
		slug,
		name,
		city,
		state,
		...(county ? { county } : {}),
		heroUrl,
		...(videoUrl ? { videoUrl } : {}),
		...(videoUrl && posterUrl ? { posterUrl } : {}),
		...(stills.length > 0 ? { stills } : {}),
		...(geoUnitId ? { geoUnitId } : {}),
		...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
		...(priceLabel ? { priceLabel } : {}),
		...(homes !== undefined ? { homes } : {}),
		...(pills.length > 0 ? { pills } : {}),
		...(d.length > 0 ? { dims: d } : {}),
		...(r.length > 0 ? { reasons: r } : {}),
		...(signalList.length > 0 ? { signals: signalList } : {}),
		...(shows.length > 0 ? { filmTags: shows } : {}),
		...(segments.length > 0 ? { tourSegments: segments } : {}),
		...(frameCredits.length > 0 ? { frameCredits } : {}),
		...(placeGlance ? { glance: placeGlance } : {}),
		...(facts ? { homeFacts: facts } : {}),
		...(drives ? { commute: drives } : {}),
		...(district ? { schoolDistrict: district } : {}),
		...(rampDisplay && rampLabel
			? { highway: { display: rampDisplay, label: rampLabel } }
			: {}),
		...(prices ? { priceRange: prices } : {}),
		...(forSale !== undefined && forSale > 0 ? { homesForSale: forSale } : {}),
		...(by ? { spotlightBy: by } : {}),
		...(by && raw.spotlightPortrait === true
			? { spotlightPortrait: true as const }
			: {}),
	};
}

export interface ParsedPoolPage {
	pool: FeedPool;
	/** True when the server has no more inventory behind this offset. */
	done: boolean;
}

/**
 * Parses one `/api/mobile/feed` response. Never throws on shape: a malformed
 * body yields an empty pool and `done: true`, which the caller treats as
 * exhaustion (§1.9) rather than as a crash mid-swipe.
 */
/**
 * The server's per-dimension detail photos (`apps/web/lib/feed/dim-photos.ts`).
 *
 * Strict like every other parser here: an entry with no usable `url` is dropped
 * rather than defaulted, and an unknown dim key never reaches the engine. A
 * missing map is not an error — it means no listing in the page had a tagged
 * photo, and the trade-off card draws its unlit doors.
 */
function doorPhotoList(entries: unknown): DoorPhoto[] {
	if (!Array.isArray(entries)) return [];
	const photos: DoorPhoto[] = [];
	for (const entry of entries) {
		const row = rec(entry);
		if (row === null) continue;
		const url = str(row.url);
		if (url === undefined) continue;
		const caption = str(row.caption);
		const listingId = str(row.listingId);
		photos.push({
			url,
			...(caption === undefined ? {} : { caption }),
			...(listingId === undefined ? {} : { listingId }),
		});
	}
	return photos;
}

function dimPhotos(v: unknown): Record<string, DoorPhoto[]> {
	const raw = rec(v);
	if (raw === null) return {};
	const out: Record<string, DoorPhoto[]> = {};
	for (const key of Object.keys(DIMS)) {
		const photos = doorPhotoList(raw[key]);
		if (photos.length > 0) out[key] = photos;
	}
	return out;
}

/**
 * The server's per-ROOM photos (`pickRoomPhotos`), for the questions that name
 * a room rather than a lifestyle dim.
 *
 * The accepted keys are derived from the question bank itself, so the strictness
 * rule above still holds — a room no question asks for never reaches the engine
 * — and adding a room to a side in `content.ts` needs no edit here.
 */
const ASKED_ROOMS: ReadonlySet<string> = new Set(
	TRADEOFFS.flatMap((card) => [
		...(card.left.rooms ?? []),
		...(card.right.rooms ?? []),
	]),
);

function roomPhotos(v: unknown): Record<string, DoorPhoto[]> {
	const raw = rec(v);
	if (raw === null) return {};
	const out: Record<string, DoorPhoto[]> = {};
	for (const key of ASKED_ROOMS) {
		const photos = doorPhotoList(raw[key]);
		if (photos.length > 0) out[key] = photos;
	}
	return out;
}

/** "33.8,-84.4", as `NEAR_HEADER` says where the phone is. */
function nearPoint(v: unknown): FeedPool["near"] {
	const [lat, lng] = (str(v) ?? "").split(",").map(Number.parseFloat);
	return Number.isFinite(lat) && Number.isFinite(lng)
		? { lat: lat as number, lng: lng as number }
		: undefined;
}

export function parsePoolResponse(body: unknown): ParsedPoolPage {
	const raw = rec(body);
	const pool = rec(raw?.pool);
	// A body with no `pool` object at all is not a page we can page past: the
	// caller would keep asking for the next offset of something unreadable. Report
	// it as done so the §1.9 terminal card takes over instead.
	if (pool === null) {
		return {
			pool: {
				geoUnits: [],
				listings: [],
				communities: [],
				dimPhotos: {},
				roomPhotos: {},
			},
			done: true,
		};
	}
	const geoUnits = Array.isArray(pool.geoUnits) ? pool.geoUnits : [];
	const listings = Array.isArray(pool.listings) ? pool.listings : [];
	const communities = Array.isArray(pool.communities) ? pool.communities : [];
	// The metro areas' cards (phase1461), a field of their own. Only one with a
	// film — or the photographs that stand in for it (phase1554) — and a page
	// is a card: this deck has no other face for an area.
	const areas = (Array.isArray(pool.areas) ? pool.areas : [])
		.map(parseGeoUnit)
		.filter(
			(u): u is GeoUnit =>
				u !== null &&
				u.level === "area" &&
				!!u.areaSlug &&
				!!(u.videoUrl || u.stills),
		);

	const near = nearPoint(raw?.near);

	const parsedListings = listings
		.map(parseListing)
		.filter((l): l is ListingCardV3 => l !== null);

	return {
		pool: {
			geoUnits: geoUnits
				.map(parseGeoUnit)
				.filter((u): u is GeoUnit => u !== null),
			listings: parsedListings,
			communities: mostSold(
				communities
					.map(parseCommunity)
					.filter((c): c is CommunityCardV3 => c !== null),
			),
			dimPhotos: dimPhotos(pool.dimPhotos),
			roomPhotos: roomPhotos(pool.roomPhotos),
			...(areas.length > 0 ? { areas } : {}),
			...(near ? { near } : {}),
		},
		done: raw?.done === true,
	};
}
