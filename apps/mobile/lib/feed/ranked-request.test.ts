/**
 * The body the phone sends `POST /api/mobile/feed/ranked`, and the round trip
 * through the shared ranking the server runs (phase461).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defaultWeights } from "@percho/shared/priorities";
import {
	cityUnitOf,
	communityItem,
	homeItem,
	rankCatalogue,
} from "@percho/shared/recommend";
import { describe, expect, it } from "vitest";
import type { ListingCardV3, TradeoffCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import { parsePoolResponse } from "./pool-dto";
import { rankedBody } from "./ranked-request";
import { EMPTY_SIGNALS, applySwipe } from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-11-29.json"), "utf8"),
	),
).pool;

describe("rankedBody", () => {
	it("asks for homes, with what was seen and hidden, newest kept", () => {
		const seen = Array.from({ length: 6000 }, (_, i) => `s-${i}`);
		const body = rankedBody({
			stage: 4,
			signals: EMPTY_SIGNALS,
			seen: [...seen, "s-5999"],
			hidden: ["h-1"],
			limit: 12,
		});
		expect(body.kinds).toEqual(["home"]);
		expect(body.seen).toHaveLength(5000);
		expect(body.seen.at(-1)).toBe("s-5999");
		expect(body.hidden).toEqual(["h-1"]);
		expect(body.fixture).toBeUndefined();
		expect(
			rankedBody({
				stage: 4,
				signals: EMPTY_SIGNALS,
				seen: [],
				hidden: [],
				limit: 12,
				synthetic: true,
			}).fixture,
		).toBe("synthetic");
	});

	it("carries answers as matchers, and weights the server will accept", () => {
		const club = TRADEOFFS.find((q) => q.id === "to-club") as TradeoffCardV3;
		const signals = {
			...applySwipe(EMPTY_SIGNALS, club, "left"),
			interest: { x: 5, y: -3 },
		};
		const body = rankedBody({
			stage: 4,
			signals,
			priorities: { ...defaultWeights(), schools: 3 },
			seen: [],
			hidden: [],
			limit: 12,
		});
		expect(body.profile.answers).toEqual([
			{
				chosen: { place: { field: "tag", tag: "club" } },
				other: { place: { field: "notTag", tag: "club" } },
			},
		]);
		expect(body.profile.weights).toEqual({ x: 1, y: -1 });
		expect(body.profile.stated.schools).toBe(1);
	});
});

describe("the round trip the server runs", () => {
	// A few homes shaped as the wire sends them: the neighbourhood by SLUG.
	const homes: ListingCardV3[] = pool.communities.flatMap((c, i) =>
		[0, 1, 2].map((k) => ({
			kind: "listing" as const,
			id: `h-${i}-${k}`,
			slug: `h-${i}-${k}`,
			address: `Home ${i}-${k}`,
			priceLabel: "$700K",
			bedBathSqft: "4 bd",
			heroUrl: c.heroUrl,
			price: 700_000 + k * 50_000,
			communityId: c.slug,
			...(c.geoUnitId ? { geoUnitId: c.geoUnitId } : {}),
		})),
	);
	const bySlug = new Map(
		pool.communities.map((c) => [c.slug, communityItem(c)]),
	);
	const items = [
		...pool.communities.map(communityItem),
		...homes.map((h) =>
			homeItem(h, h.communityId ? bySlug.get(h.communityId) : undefined),
		),
	];

	it("a liked neighbourhood — liked by its id — brings its homes, joined by slug, first", () => {
		const windward = pool.communities.find((c) => c.name === "Windward");
		if (!windward) throw new Error("fixture");
		const body = rankedBody({
			stage: 4,
			signals: applySwipe(EMPTY_SIGNALS, windward, "right"),
			seen: [windward.id],
			hidden: [],
			limit: 12,
		});
		const order = rankCatalogue(items, pool.geoUnits.map(cityUnitOf), {
			profile: body.profile,
			seen: body.seen,
			hidden: body.hidden,
			limit: body.limit,
			kinds: body.kinds,
		});
		const inWindward = (id: string) =>
			homes.find((h) => h.id === id)?.communityId === windward.slug;
		// The first two are "fit" slots; the third is "near" — another city.
		expect(order.home.slice(0, 2).every(inWindward)).toBe(true);
		expect(order.home.slice(0, 5).filter(inWindward)).toHaveLength(3);
	});
});
