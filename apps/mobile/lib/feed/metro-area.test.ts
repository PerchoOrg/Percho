import { describe, expect, it } from "vitest";
import {
	parseSharedParam,
	shareTargetForCard,
	sharedCardInPool,
} from "../share/share-link";
import { cardPlace } from "./card-page";
import { aroundRouteParams, cityFilmCard } from "./city-film-card";
import { EMPTY_POOL, type FeedPool } from "./generate-feed";
import type { GeoUnit } from "./geo-unit";
import { withoutHidden } from "./hidden";
import { isMetroArea, metroAreaCard, unitHref, unitInPool } from "./metro-area";
import { placeBlockModel } from "./place-block";
import {
	focusDeck,
	narrowPool,
	placeButtonLabel,
	placeDeck,
	placeLinkAccessibilityLabel,
	placeWithin,
} from "./place-deck";
import { parsePoolResponse } from "./pool-dto";
import { readAheadUrls } from "./read-ahead";
import { refreshDeckMedia } from "./refresh-media";

const base = {
	name: "x",
	state: "GA",
	centroid: { lat: 33.7, lng: -84.4 },
	communityCount: 0,
	sampleCommunityNames: [],
	stats: {},
} as const;
const CITY: GeoUnit = {
	...base,
	id: "city:suwanee-ga",
	level: "city",
	citySlug: "suwanee-ga",
};
const BARE: GeoUnit = { ...base, id: "city:duluth-ga", level: "city" };
const AREA: GeoUnit = {
	...base,
	id: "area:greater-atlanta-ga",
	level: "area",
	areaSlug: "greater-atlanta-ga",
};

describe("a metro area's unit", () => {
	it("is told by its slug", () => {
		expect(isMetroArea(AREA)).toBe(true);
		expect(isMetroArea(CITY)).toBe(false);
	});

	it("is dealt under a city card's id rule", () => {
		expect(metroAreaCard(AREA)).toEqual({
			kind: "area",
			id: "area-area:greater-atlanta-ga",
			unit: AREA,
		});
	});

	it("opens its own page, a city its own, a unit with neither none", () => {
		expect(unitHref(AREA)).toBe("/area/greater-atlanta-ga");
		expect(unitHref(CITY)).toBe("/city/suwanee-ga");
		expect(unitHref(BARE)).toBeUndefined();
		expect(unitHref(undefined)).toBeUndefined();
	});

	it("is found by id among the cities or the areas", () => {
		const pool = { geoUnits: [CITY, BARE], areas: [AREA] };
		expect(unitInPool(pool, AREA.id)).toBe(AREA);
		expect(unitInPool(pool, CITY.id)).toBe(CITY);
		expect(unitInPool({ geoUnits: [CITY] }, AREA.id)).toBeUndefined();
	});
});

// ─── the card, through everything that handles a city's ──────────────────────

const FILM = "https://videodelivery.net/atl/manifest/video.m3u8";
const WIRE = {
	id: "area:greater-atlanta-ga",
	level: "area",
	name: "Greater Atlanta",
	state: "GA",
	centroid: { lat: 33.76, lng: -84.42 },
	heroUrl: "https://videodelivery.net/atl/thumbnails/thumbnail.jpg",
	videoUrl: FILM,
	areaSlug: "greater-atlanta-ga",
	citySlugs: ["atlanta-ga", "suwanee-ga"],
	tourSegments: [{ name: "Piedmont Park", endFraction: 1 }],
	glance: {
		place: { lead: "Greater Atlanta" },
		cells: [
			{ value: "$403K", label: "median price" },
			{ value: "32 min", label: "avg commute" },
			{ value: "47", label: "days at 90°F" },
			{ value: "116", label: "wet days a year" },
		],
	},
	communityCount: 0,
	sampleCommunityNames: [],
	stats: {},
};
const body = (areas: unknown) => ({
	pool: { geoUnits: [], listings: [], communities: [], areas },
});

describe("`pool.areas` off the wire", () => {
	it("is read into a field of its own, never among the cities", () => {
		const { pool } = parsePoolResponse(body([WIRE]));
		expect(pool.geoUnits).toEqual([]);
		expect(pool.areas).toHaveLength(1);
		expect(pool.areas?.[0]).toMatchObject({
			id: "area:greater-atlanta-ga",
			level: "area",
			areaSlug: "greater-atlanta-ga",
			videoUrl: FILM,
		});
		expect(pool.areas?.[0]?.glance?.cells).toHaveLength(4);
	});

	it("keeps only an area with a film and a page", () => {
		const { videoUrl: _film, ...noFilm } = WIRE;
		const { areaSlug: _slug, ...noSlug } = WIRE;
		const { pool } = parsePoolResponse(
			body([noFilm, noSlug, { ...WIRE, level: "city" }, "junk"]),
		);
		expect(pool.areas).toBeUndefined();
	});

	it("is absent from a server that sends none", () => {
		const { pool } = parsePoolResponse({
			pool: { geoUnits: [], listings: [], communities: [] },
		});
		expect("areas" in pool).toBe(false);
	});
});

describe("a metro area's card", () => {
	const unit = parsePoolResponse(body([WIRE])).pool.areas?.[0] as GeoUnit;
	const card = metroAreaCard(unit);
	const pool: FeedPool = { ...EMPTY_POOL, geoUnits: [CITY], areas: [unit] };

	it("wears a city's face, by its own slug", () => {
		expect(cityFilmCard(card)).toMatchObject({
			id: "area-area:greater-atlanta-ga",
			slug: "greater-atlanta-ga",
			name: "Greater Atlanta",
			videoUrl: FILM,
		});
	});

	it("is named Metro area over its state, with its four figures", () => {
		const model = placeBlockModel({ card, geoUnits: [CITY], communities: [] });
		expect(model.metro).toBe(true);
		expect(model.named).toMatchObject({
			name: "Greater Atlanta",
			where: "GA",
		});
		expect(model.named?.cells).toHaveLength(4);
		// Nothing of a city's: no page behind a figure, no mark on the map.
		expect(model.explore).toBeNull();
		expect(model.mapUnitId).toBeNull();
		expect(model.mapPoint).toBeNull();
		// A city's own block says nothing of the kind.
		expect(
			placeBlockModel({
				card: metroAreaCard(CITY),
				geoUnits: [CITY],
				communities: [],
			}).metro,
		).toBeUndefined();
	});

	it("has no page after its film and no page in its card", () => {
		expect(aroundRouteParams(card)).toBeNull();
		expect(cardPlace(card, true)).toBeNull();
	});

	it("is the way into its cities, where one of them is in the pool (phase1523)", () => {
		const place = placeWithin(card, pool);
		expect(place).toEqual({
			kind: "area",
			id: "greater-atlanta-ga",
			name: "Greater Atlanta",
			citySlugs: ["atlanta-ga", "suwanee-ga"],
		});
		if (!place) throw new Error("no place");
		expect(placeButtonLabel(place)).toBe("Cities");
		expect(placeLinkAccessibilityLabel(place)).toBe(
			"Cities in Greater Atlanta",
		);
		// The deck it opens: its one city with a film here.
		expect(
			focusDeck(pool, place, { seenIds: new Set(), passedIds: new Set() }),
		).toEqual([{ kind: "area", id: "area-city:suwanee-ga", unit: CITY }]);
		// None of them filmed, or a server that names none: no button.
		expect(placeWithin(card, { ...pool, geoUnits: [BARE] })).toBeNull();
		expect(placeWithin(metroAreaCard(AREA), pool)).toBeNull();
	});

	it("reads its own page ahead and none of a city's", () => {
		const urls = readAheadUrls(card, card);
		expect(urls.length).toBeGreaterThan(0);
		for (const url of urls) {
			expect(url).toMatch(/\/api\/mobile\/area\/greater-atlanta-ga$/);
		}
	});

	it("shares its own film page, by its page's slug", () => {
		expect(shareTargetForCard(card)).toEqual({
			kind: "area",
			slug: "greater-atlanta-ga",
			name: card.unit.name,
		});
	});

	it("is found by a shared `area:` ref, and by nothing else", () => {
		expect(parseSharedParam("area:greater-atlanta-ga")).toEqual({
			kind: "area",
			slug: "greater-atlanta-ga",
		});
		expect(
			sharedCardInPool(pool, { kind: "area", slug: "greater-atlanta-ga" }),
		).toEqual(card);
		expect(
			sharedCardInPool(pool, { kind: "city", slug: "greater-atlanta-ga" }),
		).toBeNull();
		expect(
			sharedCardInPool(
				{ ...pool, areas: [] },
				{ kind: "area", slug: "greater-atlanta-ga" },
			),
		).toBeNull();
	});

	it("is not dealt once hidden, and is in no place's deck", () => {
		expect(withoutHidden(pool, [card.id]).areas).toEqual([]);
		expect(withoutHidden(pool, ["area-city:suwanee-ga"]).areas).toEqual([unit]);
		expect(
			narrowPool(pool, { kind: "city", id: CITY.id, name: "x" }).areas,
		).toBeUndefined();
		// Even from a pool that holds areas, a place's deck deals none.
		const history = {
			seenIds: new Set<string>(),
			passedIds: new Set<string>(),
		};
		for (const kind of ["city", "community"] as const) {
			expect(
				placeDeck(pool, kind, history).some((c) => c.kind === "area"),
			).toBe(false);
		}
	});

	it("takes a new cut of its film when the pool brings one", () => {
		const recut = { ...unit, videoUrl: "https://videodelivery.net/new" };
		const [next] = refreshDeckMedia([card], { ...pool, areas: [recut] });
		expect(next).toMatchObject({
			id: card.id,
			unit: { videoUrl: recut.videoUrl },
		});
		expect(refreshDeckMedia([card], pool)).toEqual([card]);
	});
});
