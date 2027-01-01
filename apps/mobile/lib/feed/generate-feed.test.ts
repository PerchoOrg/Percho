import { NO_FILTERS } from "@percho/shared/finder";
import { describe, expect, it } from "vitest";
import type {
	CommunityCardV3,
	FeedCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import { TRADEOFFS } from "./content";
import type { FeedPool } from "./generate-feed";
import {
	generateFeed,
	lightHouseQuestion,
	mixFor,
	rerankTail,
} from "./generate-feed";
import type { GeoUnit } from "./geo-unit";
import { homeFeatures, scoreContext, scorePlace } from "./place-score";
import { STAGE_MIX, WINDOW } from "./ratios";
import type { SignalState } from "./signals";
import { EMPTY_SIGNALS, applyLike, applyScope, applySwipe } from "./signals";

// ─── Fixtures: shaped like the real Supabase rows, no invented stats ──────────

function unit(id: string, level: GeoUnit["level"], name: string): GeoUnit {
	return {
		id: `${level}:${id}`,
		level,
		name,
		state: "GA",
		centroid: { lat: 33.7, lng: -84.4 },
		communityCount: 12,
		sampleCommunityNames: ["Waterside", "Vinings Estates"],
		stats: {},
	};
}

function community(
	id: string,
	dims: CommunityCardV3["dims"] = [],
): CommunityCardV3 {
	return {
		kind: "community",
		id,
		slug: id,
		name: `Community ${id}`,
		city: "Atlanta",
		state: "GA",
		heroUrl: `https://img/${id}.jpg`,
		geoUnitId: "city:atlanta-ga",
		dims,
	};
}

function listing(
	id: string,
	communityId?: string,
	dims: ListingCardV3["dims"] = undefined,
	price?: number,
): ListingCardV3 {
	return {
		kind: "listing",
		id,
		slug: id,
		address: `${id} Peachtree St`,
		priceLabel: "$625,000",
		bedBathSqft: "4 bd · 3 ba · 2,400 sqft",
		heroUrl: `https://img/${id}.jpg`,
		matchScore: 88,
		...(communityId ? { communityId } : {}),
		...(dims ? { dims } : {}),
		...(price === undefined ? {} : { price }),
	};
}

const CITIES = [
	unit("atlanta-ga", "city", "Atlanta"),
	unit("decatur-ga", "city", "Decatur"),
	unit("marietta-ga", "city", "Marietta"),
	unit("alpharetta-ga", "city", "Alpharetta"),
	unit("smyrna-ga", "city", "Smyrna"),
	unit("roswell-ga", "city", "Roswell"),
];

const POOL: FeedPool = {
	geoUnits: CITIES,
	listings: [
		listing("l1", "c1"),
		listing("l2", "c2"),
		listing("l3", "c1"),
		listing("l4"),
	],
	communities: [
		community("c1", ["schools"]),
		community("c2", ["walkable"]),
		community("c3", ["quiet"]),
		community("c4"),
		community("c5"),
		community("c6"),
		community("c7"),
		community("c8"),
	],
};

function gen(stage: 4, over: Partial<Parameters<typeof generateFeed>[0]> = {}) {
	return generateFeed({
		stage,
		signals: EMPTY_SIGNALS,
		pool: POOL,
		seenIds: [],
		count: WINDOW,
		...over,
	});
}

/** A listing with the structured axes the v2 bank measures. */
function built(id: string, yearBuilt: number, price: number): ListingCardV3 {
	return {
		...listing(id),
		yearBuilt,
		price,
		sqft: 1600 + price / 1000,
		beds: 3,
	};
}

/**
 * Every question EXCEPT the one under test, marked seen.
 *
 * The engine prefers whichever question its data can ground, so a test that
 * wants a specific one has to clear the field rather than hope for a rotation.
 */
const except = (id: string): string[] =>
	TRADEOFFS.filter((q) => q.id !== id).map((q) => q.id);
const EXCEPT_ERA = except("to-era");
const EXCEPT_SPREAD = except("to-spread-vs-upkeep");

/**
 * The place questions, marked seen: a place question is open until it is
 * answered (phase485) and pictured from the whole catalogue, so a test of the
 * deck's composition clears them rather than count around them.
 */
const NO_QUESTIONS = TRADEOFFS.filter((q) => q.places).map((q) => q.id);

const countKind = (cards: readonly FeedCardV3[], kind: string) =>
	cards.filter((c) => c.kind === kind).length;

// ─── §1.7 the stage-4 mix ─────────────────────────────────────────────────────

describe("§1.7 stage 4 mix", () => {
	it("the mix table holds listing, community and trade-off slots", () => {
		// 2026-08-22 removed the geo AND trade-off slots; 2026-08-29 put the
		// trade-off back with the Two Doors face. Geo is still out.
		expect(new Set(STAGE_MIX[4].map((s) => s.fill))).toEqual(
			new Set(["listing", "community", "tradeoff"]),
		);
		expect(STAGE_MIX[4].length).toBeLessThanOrEqual(WINDOW);
	});

	it("asks exactly one trade-off per cycle", () => {
		// The length was load-bearing while `loopedFallback` indexed every list
		// by the shared rotation (coprimality — see the note in `ratios.ts`);
		// the per-kind cursors of 2026-09-08 lifted that, so only the trade-off
		// rate is asserted here.
		expect(STAGE_MIX[4].filter((s) => s.fill === "tradeoff")).toHaveLength(1);
	});

	it("stage 4 is listing-dominant", () => {
		const { cards } = gen(4);
		expect(countKind(cards, "listing")).toBeGreaterThanOrEqual(4);
	});

	it("emits the three surviving kinds and nothing else", () => {
		const { cards } = gen(4);
		expect(countKind(cards, "listing")).toBeGreaterThan(0);
		expect(countKind(cards, "community")).toBeGreaterThan(0);
		expect(countKind(cards, "tradeoff")).toBeGreaterThan(0);
		expect(countKind(cards, "area")).toBe(0);
	});

	it("mixFor returns the stage-4 table", () => {
		expect(mixFor(4, "city")).toHaveLength(STAGE_MIX[4].length);
		expect(mixFor(4, "zip")).toHaveLength(STAGE_MIX[4].length);
	});

	it("always returns exactly the requested count when the pool can fill it", () => {
		expect(gen(4, { count: 12 }).cards).toHaveLength(12);
	});

	it("emits no geo card when the pool has no units at all", () => {
		const { cards } = gen(4, { pool: { ...POOL, geoUnits: [] } });
		expect(countKind(cards, "area")).toBe(0);
		expect(cards).toHaveLength(WINDOW);
	});
});

// ─── the communities-only build (phase308) ────────────────────────────────────

describe("listings: false — the communities-only deck", () => {
	const deck = (count: number) =>
		gen(4, { listings: false, count, seenIds: NO_QUESTIONS });

	it("emits only community cards, even with listings in the pool", () => {
		const { cards } = deck(8);
		expect(cards).toHaveLength(8);
		expect(cards.every((c) => c.kind === "community")).toBe(true);
	});

	it("serves every community fresh before it loops", () => {
		const { cards, exhausted } = deck(POOL.communities.length);
		expect(new Set(cards.map((c) => c.id)).size).toBe(POOL.communities.length);
		expect(exhausted).toBe(false);
	});

	it("keeps going past the rhythm ceiling instead of stopping at three", () => {
		// One fill, no limit: the deck loops the films rather than ending early.
		const { cards, exhausted } = deck(12);
		expect(cards).toHaveLength(12);
		expect(countKind(cards, "community")).toBe(12);
		expect(exhausted).toBe(true);
	});
});

// ─── a city with a film joins the communities-only deck (phase327) ───────────

describe("listings: false — a city with a film", () => {
	const filmed: GeoUnit = {
		...unit("suwanee-ga", "city", "Suwanee"),
		videoUrl: "https://videodelivery.net/abc/manifest/video.m3u8",
		citySlug: "suwanee-ga",
	};
	const pool: FeedPool = { ...POOL, geoUnits: [...CITIES, filmed] };
	const deck = (count: number, over = {}) =>
		gen(4, { listings: false, pool, count, seenIds: NO_QUESTIONS, ...over });

	// Owner, 2026-12-31, of Greater Atlanta first: 「我们的这个特色就没有呈现出来」.
	it("opens on a community; the city is the fifth card, after the question", () => {
		const { cards } = deck(6, { seenIds: [] });
		expect(cards.map((c) => c.kind)).toEqual([
			"community",
			"community",
			"community",
			"tradeoff",
			"area",
			"community",
		]);
		expect(cards[4]).toMatchObject({ id: "area-city:suwanee-ga" });
	});

	it("never shows a city that has no film — this deck is films only", () => {
		const { cards } = deck(24);
		const cities = cards.filter((c) => c.kind === "area").map((c) => c.id);
		expect(new Set(cities)).toEqual(new Set(["area-city:suwanee-ga"]));
	});

	it("shows the city once while there are communities it has not shown", () => {
		const { cards, exhausted } = deck(1 + POOL.communities.length);
		expect(countKind(cards, "area")).toBe(1);
		expect(countKind(cards, "community")).toBe(POOL.communities.length);
		expect(exhausted).toBe(false);
	});

	// Owner 2026-12-02: 「feed swipe的时候有很多重复的卡 比如city」. Looping at the
	// mix's one-in-four brought each of a few city films back several times for
	// one lap of the communities.
	it("past the last new film, every film comes round once before any twice", () => {
		const cities = ["suwanee-ga", "buford-ga"].map(
			(slug): GeoUnit => ({ ...filmed, id: `city:${slug}`, citySlug: slug }),
		);
		const loopPool: FeedPool = {
			...POOL,
			geoUnits: cities,
			communities: Array.from({ length: 14 }, (_, i) => community(`lc${i}`)),
		};
		const films = cities.length + loopPool.communities.length;
		// The screen's own paging: twelve at a time, the deck so far as seen.
		const dealt: string[] = [];
		for (let page = 0; page < 6; page++) {
			const { cards } = generateFeed({
				stage: 4,
				signals: EMPTY_SIGNALS,
				pool: loopPool,
				seenIds: [...NO_QUESTIONS, ...dealt],
				count: 12,
				rotate: page * 12,
				listings: false,
			});
			dealt.push(...cards.map((c) => c.id));
		}
		expect(dealt).toHaveLength(72);
		const last = new Map<string, number>();
		dealt.forEach((id, i) => {
			const before = last.get(id);
			// A lap of the films, give or take the seam where the fresh deal
			// (cities one in four) hands over to the loop (cities at their share),
			// and the first card, a community in a city's slot.
			if (before !== undefined) {
				expect(i - before).toBeGreaterThanOrEqual(films - cities.length - 1);
			}
			last.set(id, i);
		});
		// And once looping, a city is one card in eight here, not one in four.
		const loop = dealt.slice(films);
		const cityCards = loop.filter((id) => id.startsWith("area-")).length;
		expect(cityCards).toBeLessThanOrEqual(Math.ceil(loop.length / 8) + 1);
	});

	it("a buyer who has seen it all starts from the film shown longest ago", () => {
		const { cards } = deck(3, {
			seenIds: [
				...NO_QUESTIONS,
				"c3",
				"area-city:suwanee-ga",
				...POOL.communities.map((c) => c.id).filter((id) => id !== "c3"),
				// Shown again since: no longer the oldest.
				"c3",
			],
		});
		expect(cards.map((c) => c.id)).toEqual([
			"area-city:suwanee-ga",
			"c1",
			"c2",
		]);
	});

	it("is the communities-only deck again when no city has a film", () => {
		const { cards } = gen(4, {
			listings: false,
			count: 8,
			seenIds: NO_QUESTIONS,
		});
		expect(cards.every((c) => c.kind === "community")).toBe(true);
	});
});

// ─── seenIds / determinism / exhaustion (§1.9) ────────────────────────────────

describe("seenIds and exhaustion", () => {
	it("never re-emits a seen card while fresh content exists", () => {
		// POOL holds 12 real cards (4 listings + 8 communities), so a 10-card
		// first page leaves exactly TWO unseen — and two cards is the whole of
		// "while fresh content exists". A longer second page is the looped tail,
		// which repeats on purpose; that contract is the next test.
		//
		// This asked for ten before 2026-08-23 and passed for the wrong reason:
		// the tail could only loop communities, and a looped community straight
		// after the fresh ones broke the run limit, so `loopedFallback` returned
		// null and the page ended early with nothing to overlap.
		const first = gen(4, { count: 10 });
		const firstIds = first.cards.map((c) => c.id);
		const second = gen(4, {
			count: 2,
			seenIds: firstIds,
			rotate: first.nextRotate,
		});
		const overlap = second.cards
			.map((c) => c.id)
			.filter((id) => firstIds.includes(id));
		expect(overlap).toEqual([]);
		expect(second.loopedIds).toEqual([]);
	});

	it("loops LISTINGS too, and walks the whole pool doing it", () => {
		// Owner 2026-08-23: "why cant i see listing videos multiple times, but
		// community videos i can see multiple times… they should be same", and
		// on what the loop is for — "it is for testing, we should see all ready
		// ones in a loop". Listings were the one kind `loopedFallback` refused,
		// so past the end of the pool every card was a community.
		const long = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: POOL,
			seenIds: [],
			count: 120,
		});
		expect(long.cards).toHaveLength(120);
		const looped = new Set(long.loopedIds);
		// Every ready card comes back round, not just the communities.
		for (const l of POOL.listings) expect(looped.has(l.id)).toBe(true);
		for (const c of POOL.communities) expect(looped.has(c.id)).toBe(true);
		// And the tail still looks like the deck: the 5:2 table governs the
		// looped cards too, so it does not collapse to alternating kinds.
		const tail = long.cards.slice(12);
		const listings = tail.filter((c) => c.kind === "listing").length;
		expect(listings).toBeGreaterThan(tail.length / 2);
	});

	it("round-robins each kind in the loop — no community twice running", () => {
		// Owner 2026-09-08: with 5 filmed communities live, the deck showed the
		// same community twice in a row and Windward only ~37 cards deep. The
		// mix's community slots are 5 apart, so indexing the ranked list by the
		// SHARED rotate collapsed both slots of a cycle onto one row (their
		// rotates are congruent mod 5). The per-kind slot-ordinal cursor is what
		// this pins down: a strict lap first, and never an immediate repeat.
		const pool: FeedPool = {
			geoUnits: [],
			listings: Array.from({ length: 15 }, (_, i) => listing(`vl${i}`)),
			communities: ["cw1", "cw2", "cw3", "cw4", "cw5"].map((id) =>
				community(id),
			),
		};
		const everything = [
			...pool.listings.map((l) => l.id),
			...pool.communities.map((c) => c.id),
		];
		const all = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: everything,
			count: 60,
		});
		const seq = all.cards.filter((c) => c.kind === "community");
		expect(seq.length).toBeGreaterThanOrEqual(10);
		// Strict lap: the first five community cards are the five communities.
		expect(new Set(seq.slice(0, 5).map((c) => c.id)).size).toBe(5);
		// And never the same community twice running.
		for (let i = 1; i < seq.length; i++) {
			expect(seq[i]?.id).not.toBe(seq[i - 1]?.id);
		}

		// The fresh→loop seam too: the fresh phase enters each list at
		// `firstUnseen`'s rotation, so the loop's first pick could land on the
		// card just shown. A brand-new user must not see that either.
		const fresh = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 60,
		});
		const freshSeq = fresh.cards.filter((c) => c.kind === "community");
		for (let i = 1; i < freshSeq.length; i++) {
			expect(freshSeq[i]?.id).not.toBe(freshSeq[i - 1]?.id);
		}
	});

	it("emits no duplicates within a single page", () => {
		const ids = gen(4, { count: 12 }).cards.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("is deterministic — same input twice, same output", () => {
		const a = gen(4, { count: 12 });
		const b = gen(4, { count: 12 });
		expect(a.cards.map((c) => c.id)).toEqual(b.cards.map((c) => c.id));
	});

	it("loops with a looped-id list once everything has been seen", () => {
		const thin: FeedPool = {
			geoUnits: [CITIES[0] as GeoUnit],
			listings: [],
			communities: [community("c1")],
		};
		const all = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: thin,
			seenIds: [],
			count: 60,
		});
		expect(all.exhausted).toBe(true);
		expect(all.loopedIds.length).toBeGreaterThan(0);
	});

	it("returns an empty deck, not a crash, on a completely empty pool", () => {
		const res = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: { geoUnits: [], listings: [], communities: [] },
			seenIds: [],
			count: 10,
		});
		// Both surviving kinds come from the pool — with the static trade-off
		// table out of the mix there is nothing left to fall back on, so an
		// empty pool means an empty deck and the §1.9 terminal card.
		expect(res.cards).toEqual([]);
	});
});

// ─── Trade-off doors (2026-08-29 Two Doors face) ──────────────────────────────

describe("the v2 trade-off bank", () => {
	const LIVING = "https://img/living.jpg";

	/** Homes with the era axis populated on both sides of 2005/2000. */
	const ERA_POOL: FeedPool = {
		geoUnits: CITIES,
		/*
		 * Ids are chosen so the DEFAULT order (alphabetical, the engine's
		 * tie-break) is the opposite of what answering "Newer build" should
		 * produce. A fixture whose default order already matches the expected
		 * one cannot tell a working reorder from a no-op — the first version of
		 * this pool did exactly that and the rule-03 test passed vacuously.
		 */
		listings: [
			built("a-old-1998", 1998, 300_000),
			built("a-old-1995", 1995, 290_000),
			built("a-old-1985", 1985, 280_000),
			built("a-old-1978", 1978, 270_000),
			built("a-old-1972", 1972, 260_000),
			built("b-new-2012", 2012, 400_000),
			built("b-new-2008", 2008, 420_000),
			built("b-new-2006", 2006, 380_000),
		],
		communities: [community("c1")],
		dimPhotos: {},
	};

	const firstTradeoff = (
		pool: FeedPool,
		seenIds: string[] = [],
	): TradeoffCardV3 | undefined =>
		generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds,
			count: WINDOW,
		}).cards.find((c): c is TradeoffCardV3 => c.kind === "tradeoff");

	const allTradeoffs = (pool: FeedPool, count: number): TradeoffCardV3[] =>
		generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count,
		}).cards.filter((c): c is TradeoffCardV3 => c.kind === "tradeoff");

	const question = (id: string) =>
		TRADEOFFS.find((q) => q.id === id) as TradeoffCardV3;

	it("counts each side from the structured axis, not from prose", () => {
		// `to-era` splits on `yearBuilt`, which no dim and no agent adjective can
		// supply. The count is never drawn (the owner cut the market line on
		// 2026-09-12).
		const card = lightHouseQuestion(ERA_POOL, question("to-era"));
		expect(card.left.homes).toBe(3);
		expect(card.right.homes).toBe(5);
	});

	it("NEVER falls back to a listing hero", () => {
		// The regression the whole photo rewrite exists for (owner, 2026-08-29):
		// a front-elevation shot cannot depict "move-in ready".
		const heroes = ERA_POOL.listings.map((l) => l.heroUrl);
		for (const q of TRADEOFFS.filter((t) => !t.places)) {
			const card = lightHouseQuestion(ERA_POOL, q);
			for (const photo of [
				...(card.left.photos ?? []),
				...(card.right.photos ?? []),
			]) {
				expect(heroes).not.toContain(photo.url);
			}
		}
	});

	it("lights a door that has a dim with the server's room photos", () => {
		const lit: FeedPool = {
			...ERA_POOL,
			dimPhotos: {
				space: [
					{ url: LIVING, caption: "Living area with large patio doors" },
					{ url: `${LIVING}?2` },
				],
			},
		};
		// `to-spread-vs-upkeep`'s left side carries dim `space`.
		const card = lightHouseQuestion(lit, question("to-spread-vs-upkeep"));
		expect(card.left.photos?.map((p) => p.url)).toEqual([
			LIVING,
			`${LIVING}?2`,
		]);
		// Its right side has no dim and no room: nothing lights it…
		expect(card.right.photos).toBeUndefined();
		// …so it is not asked (owner, 2026-11-29: 「问题卡要确保两边都有图像」).
		expect(firstTradeoff(lit, EXCEPT_SPREAD)?.id).not.toBe(
			"to-spread-vs-upkeep",
		);
	});

	it("lights a PLACE dim with a community hero and no caption", () => {
		const places: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1")],
			communities: [
				community("c-quiet", ["quiet"]),
				community("c-walk", ["walkable"]),
			],
			dimPhotos: {},
		};
		const card = lightHouseQuestion(places, question("to-quiet-vs-walkable"));
		expect(card.left.photos?.map((p) => p.url)).toEqual([
			"https://img/c-quiet.jpg",
		]);
		// A tour poster carries no tagger sentence.
		expect(card.left.photos?.[0]?.caption).toBeUndefined();
	});

	it("never lets one photograph light both doors", () => {
		const shared: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1")],
			communities: [community("c-both", ["quiet", "walkable"])],
			dimPhotos: {},
		};
		const card = lightHouseQuestion(shared, question("to-quiet-vs-walkable"));
		expect(card.left.photos?.map((p) => p.url)).toEqual([
			"https://img/c-both.jpg",
		]);
		expect(card.right.photos).toBeUndefined();
	});

	it("shows the same number of plates on both doors", () => {
		// Owner on device: 1 plate against 3 read as a broken card, and made the
		// fuller side look like the recommended answer.
		const lopsided: FeedPool = {
			...ERA_POOL,
			communities: [community("c-quiet", ["quiet"])],
			dimPhotos: {
				walkable: [
					{ url: "https://img/w1.jpg" },
					{ url: "https://img/w2.jpg" },
					{ url: "https://img/w3.jpg" },
				],
			},
		};
		const card = lightHouseQuestion(lopsided, question("to-quiet-vs-walkable"));
		// `quiet` has one community poster; `walkable` has three room photos.
		expect(card.left.photos).toHaveLength(1);
		expect(card.right.photos).toHaveLength(1);
	});

	it("leaves an unlit door alone rather than blanking a good one", () => {
		// Levelling the plates to an unlit side would throw away the only
		// picture the card has — and an unlit side now keeps the card from
		// being asked at all, rather than showing it half-empty.
		const oneSided: FeedPool = {
			...ERA_POOL,
			communities: [community("c1")],
			dimPhotos: {
				space: [{ url: "https://img/s1.jpg" }, { url: "https://img/s2.jpg" }],
			},
		};
		const card = lightHouseQuestion(oneSided, question("to-spread-vs-upkeep"));
		expect(card.left.photos).toHaveLength(2);
		expect(card.right.photos).toBeUndefined();
	});

	it("gives a PLACE dim three posters from three different communities", () => {
		// Until 2026-09-12 a place door took exactly ONE poster while a room door
		// took three, so every place-against-room question levelled to 1 and 1.
		const many: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1")],
			communities: [
				community("c-q1", ["quiet"]),
				community("c-q2", ["quiet"]),
				community("c-q3", ["quiet"]),
				community("c-q4", ["quiet"]),
				community("c-w1", ["walkable"]),
				community("c-w2", ["walkable"]),
				community("c-w3", ["walkable"]),
			],
			dimPhotos: {},
		};
		const card = lightHouseQuestion(many, question("to-quiet-vs-walkable"));
		expect(card.left.photos?.map((p) => p.url)).toEqual([
			"https://img/c-q1.jpg",
			"https://img/c-q2.jpg",
			"https://img/c-q3.jpg",
		]);
		expect(card.right.photos).toHaveLength(3);
	});

	it("lights a door that names a ROOM but carries no dim", () => {
		// Owner, 2026-09-12: 「If no real rooms, can we show some pictures instead
		// the empty card?」 `to-office-vs-guest` has no dim on either side — it
		// names `office` and `bedroom`.
		const rooms: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1"), listing("l2")],
			communities: [community("c1")],
			dimPhotos: {},
			roomPhotos: {
				office: [{ url: "https://img/office.jpg", listingId: "l1" }],
				bedroom: [{ url: "https://img/bed.jpg", listingId: "l2" }],
			},
		};
		const card = firstTradeoff(rooms, except("to-office-vs-guest"));
		expect(card?.id).toBe("to-office-vs-guest");
		expect(card?.left.photos?.map((p) => p.url)).toEqual([
			"https://img/office.jpg",
		]);
		expect(card?.right.photos?.map((p) => p.url)).toEqual([
			"https://img/bed.jpg",
		]);
	});

	it("draws a room only from homes that satisfy the side's match", () => {
		// "Newer build" is `yearBuilt >= 2005`. A 1978 kitchen under that label is
		// a lie the buyer would act on.
		const mixed: FeedPool = {
			...ERA_POOL,
			roomPhotos: {
				kitchen: [
					{ url: "https://img/k-old.jpg", listingId: "a-old-1978" },
					{ url: "https://img/k-new.jpg", listingId: "b-new-2012" },
				],
				living: [{ url: "https://img/lv-old.jpg", listingId: "a-old-1995" }],
			},
		};
		const card = firstTradeoff(mixed, EXCEPT_ERA);
		expect(card?.id).toBe("to-era");
		// Left is "Newer build" — the 2012 kitchen only.
		expect(card?.left.photos?.map((p) => p.url)).toEqual([
			"https://img/k-new.jpg",
		]);
		// Right is "Older character" — its own rooms are living-first.
		for (const photo of card?.right.photos ?? []) {
			expect(photo.url).not.toBe("https://img/k-new.jpg");
		}
	});

	it("leaves the door unlit when the match rules every room photo out", () => {
		// No fallback to the unfiltered room: the unfiltered photo is the WRONG
		// photo.
		const allOld: FeedPool = {
			...ERA_POOL,
			roomPhotos: {
				kitchen: [{ url: "https://img/k-old.jpg", listingId: "a-old-1978" }],
			},
		};
		expect(
			lightHouseQuestion(allOld, question("to-era")).left.photos,
		).toBeUndefined();
	});

	it("never lights a side whose choice no photograph can depict", () => {
		// "No pool to look after" names no room on purpose — no frame depicts an
		// absence — so publishing every room in the pool must not light it, and
		// the question then is not asked.
		const pooled: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1"), listing("l2")],
			communities: [community("c1")],
			dimPhotos: {},
			roomPhotos: {
				pool: [{ url: "https://img/pool.jpg", listingId: "l1" }],
				backyard: [{ url: "https://img/yard.jpg", listingId: "l2" }],
				living: [{ url: "https://img/living.jpg", listingId: "l2" }],
			},
		};
		const card = lightHouseQuestion(pooled, question("to-pool"));
		expect(card.left.photos?.map((p) => p.url)).toEqual([
			"https://img/pool.jpg",
		]);
		expect(card.right.photos).toBeUndefined();
		expect(firstTradeoff(pooled, except("to-pool"))?.id).not.toBe("to-pool");
	});

	it("never draws two frames of the same home on one door", () => {
		const sameHome: FeedPool = {
			geoUnits: CITIES,
			listings: [listing("l1")],
			communities: [community("c1")],
			dimPhotos: {},
			roomPhotos: {
				// `to-topofbudget-vs-room` names kitchen AND living on one side.
				kitchen: [{ url: "https://img/k.jpg", listingId: "l1" }],
				living: [{ url: "https://img/lv.jpg", listingId: "l1" }],
			},
		};
		const card = lightHouseQuestion(
			sameHome,
			question("to-topofbudget-vs-room"),
		);
		const urls = [
			...(card.left.photos ?? []),
			...(card.right.photos ?? []),
		].map((p) => p.url);
		expect(new Set(urls).size).toBe(urls.length);
		expect(card.left.photos?.length ?? 0).toBeLessThanOrEqual(1);
	});

	it("asks at most one question per axis in a session", () => {
		const asked = allTradeoffs(ERA_POOL, 120);
		const axes = asked.map((c) => c.axis);
		expect(new Set(axes).size).toBe(axes.length);
	});

	it("never asks the same question twice", () => {
		const asked = allTradeoffs(ERA_POOL, 120);
		const ids = asked.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("never asks more than one in nine, and every question it asks is pictured on both doors", () => {
		// A trade-off fills its own slot and no other: it is not `findAlt`
		// filler and not loop material. Before that rule a 120-card session
		// came back with 32 of them.
		const pictured: FeedPool = {
			...ERA_POOL,
			communities: [
				community("c-q1", ["quiet"]),
				community("c-q2", ["quiet"]),
				community("c-q3", ["quiet"]),
				community("c-w1", ["walkable"]),
				community("c-w2", ["walkable"]),
				community("c-w3", ["walkable"]),
			],
		};
		const { cards } = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: pictured,
			seenIds: [],
			count: 120,
		});
		const asked = cards.filter(
			(c): c is TradeoffCardV3 => c.kind === "tradeoff",
		);
		expect(asked.length).toBeGreaterThanOrEqual(1);
		expect(asked.length).toBeLessThanOrEqual(15);
		for (const q of asked) {
			expect(q.left.photos?.length ?? 0, q.id).toBeGreaterThan(0);
			expect(q.right.photos?.length ?? 0, q.id).toBeGreaterThan(0);
		}
	});

	it("an answer actually reorders the feed — rule 03, enforced", () => {
		/*
		 * The bank's third rule is "it must move the feed": a question whose two
		 * answers rank the same homes is decoration. Now that answers score, the
		 * rule is a test rather than a judgement call.
		 */
		const before = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: ERA_POOL,
			seenIds: [],
			count: 20,
		}).cards.filter((c) => c.kind === "listing");

		const answered = applySwipe(
			EMPTY_SIGNALS,
			TRADEOFFS.find((q) => q.id === "to-era") as TradeoffCardV3,
			"left", // "Newer build"
		);
		const after = generateFeed({
			stage: 4,
			signals: answered,
			pool: ERA_POOL,
			seenIds: [],
			count: 20,
		}).cards.filter((c) => c.kind === "listing");

		const moved = before.filter((c, i) => after[i]?.id !== c.id).length;
		expect(moved).toBeGreaterThanOrEqual(2);

		/*
		 * And it moved the RIGHT way — measured as a DISTRIBUTION, not as a
		 * strict order.
		 *
		 * A `SideMatch` is a membership test rather than a gradient, so every
		 * home built after 2005 scores alike and keeps its order among the
		 * others — the assertion is about which SIDE leads, never which id.
		 *
		 * This is also the test that caught `firstUnseen`'s rotation defeating
		 * the ranking entirely: before `hasStatedPreference`, positions moved
		 * and the front of the deck did not.
		 */
		expect(after.slice(0, 3).every((c) => (c.yearBuilt ?? 0) >= 2005)).toBe(
			true,
		);
	});

	it("an answer never outranks a house the buyer liked", () => {
		// A stated preference reorders; a thumb decides. `o3` is the oldest home
		// in the pool and the answer is "newer", but it was liked.
		const answered = applySwipe(
			{ ...EMPTY_SIGNALS, likedListingIds: ["a-old-1972"] },
			TRADEOFFS.find((q) => q.id === "to-era") as TradeoffCardV3,
			"left",
		);
		const ranked = generateFeed({
			stage: 4,
			signals: answered,
			pool: ERA_POOL,
			seenIds: [],
			count: 20,
		}).cards.filter((c) => c.kind === "listing");
		// `-100` keeps a liked house OUT of the fresh deck's front, whatever the
		// answers say — it is demoted, not promoted, and stays demoted.
		expect(ranked.map((c) => c.id).indexOf("a-old-1972")).not.toBe(0);
	});

	it("records the answer as a fact, not a weight", () => {
		const card = TRADEOFFS.find((q) => q.id === "to-era") as TradeoffCardV3;
		const s = applySwipe(EMPTY_SIGNALS, card, "right");
		expect(s.answers).toEqual([
			{ axis: "year", cardId: "to-era", chose: "right" },
		]);
		// Neither side of `to-era` carries a dim — nothing to bump, and nothing
		// invented.
		expect(s.dims).toEqual({});
	});

	it("scores a home neutral when it has no data for the axis", () => {
		// A listing with no `yearBuilt` must not be buried for OUR missing data.
		const answered = applySwipe(
			EMPTY_SIGNALS,
			TRADEOFFS.find((q) => q.id === "to-era") as TradeoffCardV3,
			"left",
		);
		const pool = {
			geoUnits: CITIES,
			communities: [],
			listings: [
				{ ...listing("old"), yearBuilt: 1980 },
				{ ...listing("new"), yearBuilt: 2015 },
			],
		};
		const ctx = scoreContext(answered, pool);
		expect(scorePlace(homeFeatures(listing("blank")), ctx).parts.answers).toBe(
			0,
		);
		// "Newer build" was chosen: a 2015 home rises, a 1975 home steps back.
		expect(
			scorePlace(homeFeatures({ ...listing("n"), yearBuilt: 2015 }), ctx).parts
				.answers,
		).toBeGreaterThan(0);
		expect(
			scorePlace(homeFeatures({ ...listing("o"), yearBuilt: 1975 }), ctx).parts
				.answers,
		).toBeLessThan(0);
	});

	it("asks nothing at all when the pool is bare", () => {
		// No inventory is the §1.9 terminal card, never an interview.
		expect(
			firstTradeoff({ geoUnits: CITIES, listings: [], communities: [] }),
		).toBeUndefined();
	});

	it("every question in the bank passes the shape contract", () => {
		for (const q of TRADEOFFS) {
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(q.axis.length).toBeGreaterThan(0);
			// A list question (phase759) has rows, not doors.
			if (q.options !== undefined) {
				const labels = q.options.map((o) => o.label);
				expect(labels.every((l) => l.length > 0)).toBe(true);
				expect(new Set(q.options.map((o) => o.id)).size).toBe(labels.length);
				continue;
			}
			for (const side of [q.left, q.right]) {
				expect(side.label.length).toBeGreaterThan(0);
				// An unlit door has nothing but its support line — it must exist.
				expect(side.support.length).toBeGreaterThan(0);
			}
			// Rule 1: the two sides must not be the same claim.
			expect(q.left.label).not.toBe(q.right.label);
		}
	});

	it("no two questions share an id", () => {
		const ids = TRADEOFFS.map((q) => q.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

// ─── Swipe-history ranking ────────────────────────────────────────────────────

describe("swipe-history ranking", () => {
	/**
	 * A pool of two communities, four homes. The community CARD ids are uuids
	 * while the listings carry the community SLUG, exactly like the wire — a
	 * fixture where the two matched by accident would pass with the slug
	 * resolution broken.
	 */
	const brookA: CommunityCardV3 = {
		...community("uuid-brook"),
		slug: "brookhaven-manor",
		name: "Brookhaven Manor",
	};
	const vinB: CommunityCardV3 = {
		...community("uuid-vin"),
		slug: "vinings-walk",
		name: "Vinings Walk",
	};
	const SWIPE_POOL: FeedPool = {
		geoUnits: CITIES,
		listings: [
			listing("a1", "brookhaven-manor"),
			listing("a2", "brookhaven-manor"),
			listing("b1", "vinings-walk"),
			listing("b2", "vinings-walk"),
		],
		communities: [brookA, vinB],
	};

	const frontListings = (signals: SignalState, pool: FeedPool = SWIPE_POOL) =>
		generateFeed({ stage: 4, signals, pool, seenIds: [], count: 12 })
			.cards.filter((c) => c.kind === "listing")
			.map((c) => c.id);

	it("liking a community moves its homes to the front of the deck", () => {
		const signals = applyLike(EMPTY_SIGNALS, brookA);
		expect(frontListings(signals).slice(0, 2).sort()).toEqual(["a1", "a2"]);
	});

	it("a like lifts that city's other homes", () => {
		const decatur = {
			...listing("d1", "vinings-walk"),
			geoUnitId: "city:decatur-ga",
		};
		const pool: FeedPool = {
			...SWIPE_POOL,
			listings: [
				listing("a1", "brookhaven-manor"),
				decatur,
				{ ...listing("d2"), geoUnitId: "city:decatur-ga" },
				{ ...listing("m1"), geoUnitId: "city:marietta-ga" },
			],
		};
		// Liking d1 credits Decatur; d1 itself is then demoted as already liked.
		const signals = applyLike(EMPTY_SIGNALS, decatur);
		const ids = frontListings(signals, pool);
		expect(ids[0]).toBe("d2");
		expect(ids.indexOf("d1")).toBeGreaterThan(ids.indexOf("m1"));
	});

	/** One home's score for the buyer, as the deck ranks it. */
	const homeScore = (
		signals: SignalState,
		home: ListingCardV3,
		pool: FeedPool = SWIPE_POOL,
	) => {
		const c = pool.communities.find(
			(x) => x.slug === home.communityId || x.id === home.communityId,
		);
		return scorePlace(homeFeatures(home, c), scoreContext(signals, pool)).total;
	};

	it("a runaway city tally cannot outvote a liked community", () => {
		// Ten likes in Atlanta clamp; the one community the buyer actually
		// said yes to still leads.
		let signals = applyLike(EMPTY_SIGNALS, vinB);
		const atlanta = { ...listing("atl"), geoUnitId: "city:atlanta-ga" };
		for (let i = 0; i < 10; i++) {
			signals = applyLike(signals, { ...atlanta, id: `atl-${i}` });
		}
		expect(homeScore(signals, listing("x", "vinings-walk"))).toBeGreaterThan(
			homeScore(signals, atlanta),
		);
	});

	it("three liked homes form a taste that promotes similar ones", () => {
		const home = (id: string, price: number, sqft: number): ListingCardV3 => ({
			...listing(id),
			price,
			sqft,
			beds: 3,
		});
		const rows = [
			home("l1", 400_000, 2000),
			home("l2", 410_000, 1950),
			home("l3", 390_000, 2100),
		];
		const pool: FeedPool = { ...SWIPE_POOL, listings: rows };
		const signals: SignalState = {
			...EMPTY_SIGNALS,
			likedListingIds: ["l1", "l2", "l3"],
		};
		const far: ListingCardV3 = {
			...listing("far"),
			price: 900_000,
			sqft: 4500,
			beds: 5,
		};
		expect(
			homeScore(signals, home("near", 405_000, 2050), pool),
		).toBeGreaterThan(homeScore(signals, far, pool));
	});

	it("two likes are a price, not yet a shape — beds and size wait for three", () => {
		const two = scoreContext(
			{ ...EMPTY_SIGNALS, likedListingIds: ["l1", "l2"] },
			{
				...SWIPE_POOL,
				listings: [
					{ ...listing("l1"), price: 400_000, beds: 3, sqft: 2000 },
					{ ...listing("l2"), price: 410_000, beds: 3, sqft: 2000 },
				],
			},
		);
		expect(two.taste.home).toBeUndefined();
		expect(two.taste.price).toBeDefined();
	});

	it("missing data is neutral, never a demotion", () => {
		const signals: SignalState = {
			...EMPTY_SIGNALS,
			likedListingIds: ["l1", "l2", "l3"],
		};
		const pool: FeedPool = {
			...SWIPE_POOL,
			listings: [
				{ ...listing("l1"), price: 400_000 },
				{ ...listing("l2"), price: 410_000 },
				{ ...listing("l3"), price: 390_000 },
			],
		};
		// No price, no sqft, no beds, no community, no geo: exactly zero.
		expect(homeScore(signals, listing("blank"), pool)).toBe(0);
	});

	it("swipe signals alone switch the listing cursor to ranked order", () => {
		/*
		 * The rule-03 generalisation: before this, only an answered trade-off
		 * entered the ranked list at the top — a buyer who had swiped but never
		 * answered kept the rotation, and their ranking reordered a list nobody
		 * read from the front.
		 */
		const signals = applyLike(EMPTY_SIGNALS, brookA);
		const first = generateFeed({
			stage: 4,
			signals,
			pool: SWIPE_POOL,
			seenIds: [],
			count: 12,
			rotate: 7, // a mid-session rotation must not move the entry point
		}).cards.find((c) => c.kind === "listing");
		expect(["a1", "a2"]).toContain(first?.id);
	});
});

// ─── Per-swipe tail re-rank + scope scoring ───────────────────────────────────

describe("rerankTail and scope", () => {
	const brook: CommunityCardV3 = {
		...community("uuid-brook"),
		slug: "brookhaven-manor",
	};
	const vin: CommunityCardV3 = {
		...community("uuid-vin"),
		slug: "vinings-walk",
	};
	const TAIL_POOL: FeedPool = {
		geoUnits: CITIES,
		listings: [
			listing("a1", "brookhaven-manor"),
			listing("a2", "brookhaven-manor"),
			listing("b1", "vinings-walk"),
			listing("b2", "vinings-walk"),
			listing("b3", "vinings-walk"),
			listing("b4", "vinings-walk"),
		],
		communities: [brook, vin],
	};

	const freshDeck = () =>
		generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: TAIL_POOL,
			seenIds: [],
			count: 9,
		}).cards;

	it("reorders only the tail, and only within each kind's own slots", () => {
		const deck = freshDeck();
		const from = 3;
		const liked = applyLike(EMPTY_SIGNALS, vin);
		const next = rerankTail(deck, from, liked, TAIL_POOL);

		// The head — the mounted window — is untouched, position by position.
		for (let i = 0; i < from; i++) expect(next[i]).toBe(deck[i]);
		// The kind at every position is exactly what it was: the mix and the
		// rhythm run-limits survive any kind-preserving permutation.
		expect(next.map((c) => c.kind)).toEqual(deck.map((c) => c.kind));
		// And the multiset of cards is unchanged — a re-rank, not a re-compose.
		expect([...next.map((c) => c.id)].sort()).toEqual(
			[...deck.map((c) => c.id)].sort(),
		);

		// The first tail listing now comes from the community just liked.
		const firstTailListing = next.slice(from).find((c) => c.kind === "listing");
		expect(
			firstTailListing !== undefined &&
				"communityId" in firstTailListing &&
				firstTailListing.communityId,
		).toBe("vinings-walk");
	});

	it("returns the deck by identity when nothing needs to move", () => {
		const deck = freshDeck();
		expect(rerankTail(deck, deck.length, EMPTY_SIGNALS, TAIL_POOL)).toBe(deck);
	});

	it("leaves a looping deck alone — duplicates must not be reseated", () => {
		const deck = freshDeck();
		const looped = [...deck, deck[0] as FeedCardV3];
		const liked = applyLike(EMPTY_SIGNALS, vin);
		expect(rerankTail(looped, 2, liked, TAIL_POOL)).toBe(looped);
	});

	it("an explicit scope outranks every inferred signal", () => {
		// The buyer LIKED a Brookhaven community, then scoped to Decatur. The
		// scope is a statement; the like is an observation — Decatur leads.
		const dec1 = { ...listing("dec1"), geoUnitId: "city:decatur-ga" };
		const pool: FeedPool = {
			...TAIL_POOL,
			listings: [...TAIL_POOL.listings, dec1],
		};
		let signals = applyLike(EMPTY_SIGNALS, brook);
		signals = applyScope(signals, {
			unitId: "city:decatur-ga",
			name: "Decatur",
		});
		const first = generateFeed({
			stage: 4,
			signals,
			pool,
			seenIds: [],
			count: 9,
		}).cards.find((c) => c.kind === "listing");
		expect(first?.id).toBe("dec1");
	});

	it("equal scores keep the pool's own order — the server's, not uuid's", () => {
		// b1..b4 all score alike; the old `a.id < b.id` tie-break would have
		// reshuffled them. With a scope set the cursor reads ranked order from
		// the top, so the pool order is what must come back.
		const signals = applyScope(EMPTY_SIGNALS, {
			unitId: "city:nowhere-ga",
			name: "Nowhere",
		});
		const ids = generateFeed({
			stage: 4,
			signals,
			pool: TAIL_POOL,
			seenIds: [],
			count: 9,
		})
			.cards.filter((c) => c.kind === "listing")
			.map((c) => c.id);
		expect(ids).toEqual(["a1", "a2", "b1", "b2", "b3", "b4"]);
	});
});

// ─── Collaborative filtering (server co-likes) ────────────────────────────────

describe("cf scores", () => {
	const rows = [listing("x"), listing("y"), listing("z")];
	const order = (cfScores?: Readonly<Record<string, number>>) =>
		generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: {
				geoUnits: CITIES,
				communities: [],
				listings: rows,
				...(cfScores ? { cfScores } : {}),
			},
			seenIds: [],
			count: 9,
		})
			.cards.filter((c) => c.kind === "listing")
			.map((c) => c.id);

	it("a co-like lifts a home, as much as its strength", () => {
		expect(order({ z: 1, y: 0.25 }).slice(0, 3)).toEqual(["z", "y", "x"]);
	});

	it("no cf map means no term — the pool's own order", () => {
		expect(order().slice(0, 3)).toEqual(["x", "y", "z"]);
	});
});

// ─── metro areas (phase1461) ──────────────────────────────────────────────────

describe("metro areas — `pool.areas`", () => {
	const metro = (slug: string, name: string): GeoUnit => ({
		...unit(slug, "area", name),
		videoUrl: `https://videodelivery.net/${slug}/manifest/video.m3u8`,
		areaSlug: slug,
	});
	const ATLANTA: GeoUnit = {
		...metro("greater-atlanta-ga", "Greater Atlanta"),
		citySlugs: ["milton-ga", "suwanee-ga"],
	};
	const SEATTLE = metro("greater-seattle-wa", "Greater Seattle");
	const filmed = (slug: string, name: string): GeoUnit => ({
		...unit(slug, "city", name),
		videoUrl: `https://videodelivery.net/${slug}/manifest/video.m3u8`,
		citySlug: slug,
	});
	const cities = [
		filmed("suwanee-ga", "Suwanee"),
		filmed("milton-ga", "Milton"),
	];
	const pool: FeedPool = {
		...POOL,
		geoUnits: cities,
		areas: [ATLANTA, SEATTLE],
	};
	const films = (count: number, over = {}) =>
		gen(4, { listings: false, pool, count, seenIds: NO_QUESTIONS, ...over });
	const metroIds = (cards: readonly FeedCardV3[]) =>
		cards.flatMap((c) => (c.kind === "area" && c.unit.areaSlug ? [c.id] : []));
	/** Both areas chosen in Search: the one way another than Atlanta is dealt. */
	const both = {
		search: {
			filters: {
				...NO_FILTERS,
				where: [
					"Greater Atlanta|greater-atlanta-ga",
					"Greater Seattle|greater-seattle-wa",
				],
			},
			kind: "all" as const,
			queries: [],
		},
	};

	// Owner, 2026-12-31: 「西雅图 … 用户搜的话可以搜，但是没有必要觉得它已经是一个成熟的
	// 地方了。我们现在只 focus 在这个 Greater Atlanta」.
	it("deals no metro area but Greater Atlanta, and no city of another, unasked", () => {
		const bellevue = filmed("bellevue-wa", "Bellevue");
		const wide: FeedPool = {
			...pool,
			near: bellevue.centroid,
			geoUnits: [...cities, bellevue],
			areas: [ATLANTA, { ...SEATTLE, citySlugs: ["bellevue-wa"] }],
		};
		const ids = (over = {}) =>
			films(40, { pool: wide, ...over }).cards.map((c) => c.id);
		expect(ids()).toContain("area-area:greater-atlanta-ga");
		expect(ids()).not.toContain("area-area:greater-seattle-wa");
		expect(ids()).not.toContain("area-city:bellevue-wa");
		expect(ids(both)).toContain("area-area:greater-seattle-wa");
		expect(ids(both)).toContain("area-city:bellevue-wa");
	});

	it("deals an area before the first of its cities, one to a geo slot (phase1637)", () => {
		const { cards } = films(17, both);
		const geo = cards.filter((c) => c.kind === "area").map((c) => c.id);
		expect(geo.slice(0, 4)).toEqual([
			"area-area:greater-atlanta-ga",
			"area-city:milton-ga",
			"area-city:suwanee-ga",
			// None of its cities is here: after them all.
			"area-area:greater-seattle-wa",
		]);
		// The films deck's rhythm is kept: a geo card, then three communities.
		expect(cards.slice(4, 9).map((c) => c.kind)).toEqual([
			"area",
			"community",
			"community",
			"community",
			"area",
		]);
	});

	it("shows each area once while there is anything not yet shown", () => {
		const { cards, exhausted } = films(4 + POOL.communities.length, both);
		expect(exhausted).toBe(false);
		expect(metroIds(cards)).toHaveLength(2);
		expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
	});

	it("goes on to the cities once the areas have been seen", () => {
		const { cards } = films(1, {
			rotate: 4,
			seenIds: [
				...NO_QUESTIONS,
				"area-area:greater-atlanta-ga",
				"area-area:greater-seattle-wa",
			],
		});
		expect(cards[0]).toMatchObject({ kind: "area", unit: { level: "city" } });
	});

	it("deals an area where the pool has no filmed city at all", () => {
		// No geo slot in this deck: the area takes a community's, from the
		// fourth card, and never two running.
		const { cards } = films(8, {
			...both,
			pool: { ...pool, geoUnits: [] },
		});
		expect(cards.map((c) => c.kind)).toEqual([
			"community",
			"community",
			"community",
			"area",
			"community",
			"area",
			"community",
			"community",
		]);
		expect(metroIds(cards)).toHaveLength(2);
	});

	it("deals each area once in the deck with homes, which has no geo slot", () => {
		const { cards } = gen(4, { pool, count: 24, ...both });
		expect(metroIds(cards)).toEqual([
			"area-area:greater-atlanta-ga",
			"area-area:greater-seattle-wa",
		]);
		expect(cards.slice(0, 3).some((c) => c.kind === "area")).toBe(false);
		// No city: that deck never had one.
		expect(countKind(cards, "area")).toBe(2);
	});

	it("brings an area round again with the cities once every film was shown", () => {
		const count = 4 * (4 + POOL.communities.length);
		const { cards, exhausted } = films(count);
		expect(cards).toHaveLength(count);
		expect(exhausted).toBe(true);
		expect(metroIds(cards).length).toBeGreaterThan(2);
		// Never the same card twice running.
		expect(cards.some((c, i) => i > 0 && cards[i - 1]?.id === c.id)).toBe(
			false,
		);
	});

	it("is the deck it was without `areas`", () => {
		const without: FeedPool = { ...POOL, geoUnits: cities };
		const a = gen(4, { listings: false, pool: without, count: 20 });
		const b = gen(4, {
			listings: false,
			pool: { ...without, areas: [] },
			count: 20,
		});
		expect(b.cards.map((c) => c.id)).toEqual(a.cards.map((c) => c.id));
		expect(metroIds(a.cards)).toEqual([]);
	});

	it("rerankTail leaves an area in the slot it was dealt", () => {
		const { cards } = films(12);
		const liked = applyLike(EMPTY_SIGNALS, {
			id: "area-city:milton-ga",
			kind: "area",
			geoUnitId: "city:milton-ga",
		});
		const next = rerankTail(cards, 0, liked, pool);
		expect(next).toHaveLength(cards.length);
		expect(new Set(next.map((c) => c.id))).toEqual(
			new Set(cards.map((c) => c.id)),
		);
		for (const [i, card] of cards.entries()) {
			if (card.kind === "area" && card.unit.areaSlug) {
				expect(next[i]).toBe(card);
			}
		}
	});
});

// ─── homes for sale first (phase1639) ────────────────────────────────────────

describe("places with homes for sale come before those without", () => {
	const selling = POOL.communities.map((c, i) => ({
		...c,
		geoUnitId: i < 3 ? "city:milton-ga" : "city:suwanee-ga",
		...(i % 3 === 0 ? { homesForSale: 4 } : {}),
	}));
	const place = (slug: string): GeoUnit => ({
		...unit(slug, "city", slug),
		videoUrl: `https://videodelivery.net/${slug}/manifest/video.m3u8`,
		citySlug: slug,
	});
	const pool: FeedPool = {
		...POOL,
		communities: selling,
		// By id alone Buford is first, and nothing is for sale there.
		geoUnits: [place("buford-ga"), place("milton-ga"), place("suwanee-ga")],
	};
	const have = new Set(
		selling.filter((c) => c.homesForSale).map((c) => c.id as string),
	);
	const dealt = (over = {}) =>
		gen(4, {
			listings: false,
			pool,
			count: 3 + selling.length,
			seenIds: NO_QUESTIONS,
			...over,
		}).cards;
	const communities = (cards: readonly FeedCardV3[]) =>
		cards.flatMap((c) => (c.kind === "community" ? [c.id] : []));
	const first = [...have].length;

	it("for a buyer who has shown nothing, and for one who likes one without", () => {
		expect(new Set(communities(dealt()).slice(0, first))).toEqual(have);
		const without = selling.find((c) => !have.has(c.id));
		const liked = applyLike(EMPTY_SIGNALS, {
			id: without?.id ?? "",
			kind: "community",
			geoUnitId: without?.geoUnitId,
		});
		expect(
			new Set(communities(dealt({ signals: liked })).slice(0, first)),
		).toEqual(have);
	});

	it("the cities they are in before the others", () => {
		expect(dealt().flatMap((c) => (c.kind === "area" ? [c.id] : []))).toEqual([
			"area-city:milton-ga",
			"area-city:suwanee-ga",
			"area-city:buford-ga",
		]);
	});

	it("after what was asked for: a name typed in Search comes first", () => {
		const without = selling.find((c) => !have.has(c.id));
		const cards = dealt({
			search: {
				filters: NO_FILTERS,
				kind: "all",
				queries: [without?.name ?? ""],
			},
		});
		expect(communities(cards).slice(0, first + 1)).toContain(without?.id);
	});

	it("leaves none out", () => {
		expect(new Set(communities(dealt()))).toEqual(
			new Set(selling.map((c) => c.id)),
		);
	});
});

// ─── near, and much sold (phase1637) ─────────────────────────────────────────

describe("the order of the cities", () => {
	const at = {
		atlanta: { lat: 33.8, lng: -84.4 },
		bellevue: { lat: 47.6, lng: -122.2 },
	};
	const city = (
		slug: string,
		centroid: { lat: number; lng: number },
		heat: number,
	): GeoUnit => ({
		...unit(slug, "city", slug),
		centroid,
		heat,
		videoUrl: `https://videodelivery.net/${slug}/manifest/video.m3u8`,
		citySlug: slug,
	});
	const pool: FeedPool = {
		...POOL,
		geoUnits: [
			city("acworth-ga", { lat: 34.07, lng: -84.68 }, 0.37),
			city("lawrenceville-ga", { lat: 34.08, lng: -84.27 }, 0.41),
			city("atlanta-ga", at.atlanta, 0.99),
			city("bellevue-wa", at.bellevue, 0.4),
			city("macon-ga", { lat: 32.84, lng: -83.63 }, 0.12),
			city("seattle-wa", { lat: 47.61, lng: -122.33 }, 0.88),
		],
	};
	const order = (near: FeedPool["near"], signals = EMPTY_SIGNALS) =>
		gen(4, {
			listings: false,
			pool: { ...pool, near },
			signals,
			count: 24,
			seenIds: NO_QUESTIONS,
		})
			.cards.flatMap((c) => (c.kind === "area" ? [c.unit.name] : []))
			.slice(0, 6);

	it("is the cities near the phone first, the most sold before the rest", () => {
		expect(order(at.atlanta)).toEqual([
			"atlanta-ga",
			"lawrenceville-ga",
			"acworth-ga",
			"seattle-wa",
			"macon-ga",
			"bellevue-wa",
		]);
		expect(order(at.bellevue).slice(0, 3)).toEqual([
			"seattle-wa",
			"bellevue-wa",
			"atlanta-ga",
		]);
	});

	it("is the most sold first where the phone is near none, or nobody knows", () => {
		const bySales = [
			"atlanta-ga",
			"seattle-wa",
			"lawrenceville-ga",
			"bellevue-wa",
			"acworth-ga",
			"macon-ga",
		];
		expect(order(undefined)).toEqual(bySales);
		expect(order({ lat: 40.7, lng: -74 })).toEqual(bySales);
	});

	it("goes by where the hearts are, once there is one", () => {
		const liked = applyLike(EMPTY_SIGNALS, {
			id: "area-city:bellevue-wa",
			kind: "area",
			geoUnitId: "city:bellevue-wa",
		});
		expect(order(at.atlanta, liked).slice(0, 2)).toEqual([
			"bellevue-wa",
			"seattle-wa",
		]);
	});
});

/**
 * Owner, 2026-12-31, of the first community everyone new was shown: 「你不能完全
 * 就是 random 呀，你得根据销量或者是它的 popularity 去来做 … 跟 city 一样」.
 */
describe("the order of the communities (phase1641)", () => {
	const at = {
		atlanta: { lat: 33.76, lng: -84.42 },
		suwanee: { lat: 34.05, lng: -84.07 },
		seattle: { lat: 47.6, lng: -122.3 },
	};
	const place = (id: string, where: { lat: number; lng: number }, n: number) =>
		({
			...POOL.communities[0],
			id,
			slug: id,
			name: id,
			...where,
			homesForSale: 2,
			homeFacts: { sales: n, since: "2024-12", kinds: [], amenities: [] },
		}) as CommunityCardV3;
	const pool: FeedPool = {
		...POOL,
		geoUnits: [],
		areas: [
			{
				...unit("area:atlanta", "area", "Greater Atlanta"),
				areaSlug: "greater-atlanta-ga",
				centroid: at.atlanta,
			},
		],
		communities: [
			place("butner", at.atlanta, 38),
			place("kirkwood", at.atlanta, 234),
			place("suwanee-station", at.suwanee, 90),
			// The most sold of all, and far from everyone.
			place("big-canoe", { lat: 34.9, lng: -85.2 }, 295),
		],
	};
	const first = (near: FeedPool["near"], signals = EMPTY_SIGNALS) =>
		gen(4, {
			listings: false,
			pool: { ...pool, near },
			signals,
			count: 1,
			seenIds: NO_QUESTIONS,
		}).cards[0]?.id;

	it("opens on the most sold of those near the phone", () => {
		expect(first(at.atlanta)).toBe("kirkwood");
	});

	it("is measured from Atlanta for a phone elsewhere, or nobody knows where", () => {
		expect(first(at.seattle)).toBe("kirkwood");
		expect(first(undefined)).toBe("kirkwood");
	});

	it("deals the three dozen nearest and most sold before any other", () => {
		const many = Array.from({ length: 60 }, (_, i) =>
			place(`p${i}`, at.atlanta, 60 - i),
		);
		const ids = gen(4, {
			listings: false,
			pool: { ...pool, areas: [], communities: many, near: at.atlanta },
			count: 36,
			seenIds: NO_QUESTIONS,
		}).cards.map((c) => c.id);
		expect(new Set(ids)).toEqual(new Set(many.slice(0, 36).map((c) => c.id)));
	});
});

/** Owner, 2026-12-31: 「我们主要是在推亚特兰大北部 … 刚开始的时候，可以从这些北部的城市和 community 开始」. */
describe("the north of Atlanta first (phase1642)", () => {
	const at = { lat: 33.76, lng: -84.42 };
	const city = (slug: string, heat: number): GeoUnit => ({
		...unit(slug, "city", slug),
		centroid: at,
		heat,
		videoUrl: `https://videodelivery.net/${slug}/manifest/video.m3u8`,
		citySlug: slug,
	});
	const some = (id: string, slug: string, sales: number, n: number) =>
		Array.from(
			{ length: n },
			(_, i) =>
				({
					...POOL.communities[0],
					id: `${id}-${i}`,
					slug: `${id}-${i}`,
					name: `${id}-${i}`,
					geoUnitId: `city:${slug}`,
					...at,
					homesForSale: 2,
					homeFacts: { sales, since: "2024-12", kinds: [], amenities: [] },
				}) as CommunityCardV3,
		);
	const pool: FeedPool = {
		...POOL,
		near: at,
		geoUnits: [
			city("atlanta-ga", 0.99),
			city("decatur-ga", 0.45),
			city("alpharetta-ga", 0.41),
			city("cumming-ga", 0.49),
			city("milton-ga", 0.17),
			city("roswell-ga", 0.35),
		],
		communities: [
			...some("intown", "atlanta-ga", 290, 20),
			...some("north", "alpharetta-ga", 40, 20),
		],
	};
	const dealt = (over = {}) =>
		gen(4, {
			listings: false,
			pool,
			count: 30,
			seenIds: NO_QUESTIONS,
			...over,
		}).cards;
	const northern = (cards: readonly FeedCardV3[]) =>
		cards.flatMap((c) =>
			c.kind === "community" ? [c.id.startsWith("north")] : [],
		);
	const half = (flags: readonly boolean[]) => flags.filter(Boolean).length;

	it("is twelve communities, then half and half with the most sold", () => {
		const flags = northern(dealt());
		expect(flags.slice(0, 12)).toEqual(Array(12).fill(true));
		expect(half(flags.slice(12))).toBeGreaterThan(0);
		expect(half(flags.slice(12))).toBeLessThan(flags.length - 12);
	});

	it("does not start again with every page", () => {
		const first = dealt().map((c) => c.id);
		const flags = northern(
			dealt({ seenIds: [...NO_QUESTIONS, ...first.slice(0, 16)], count: 6 }),
		);
		expect(half(flags)).toBeLessThan(flags.length);
	});

	it("is three cities, then one of the rest and one of these", () => {
		// A home for sale in every one of them: without, a city comes after.
		const communities = pool.geoUnits.flatMap((u) =>
			some(u.name, u.citySlug ?? "", 50, 4),
		);
		expect(
			dealt({ pool: { ...pool, communities } }).flatMap((c) =>
				c.kind === "area" ? [c.unit.name] : [],
			),
		).toEqual([
			"cumming-ga",
			"alpharetta-ga",
			"roswell-ga",
			"atlanta-ga",
			"milton-ga",
			"decatur-ga",
		]);
	});

	it("is over at the first heart, and where a search says where", () => {
		const liked = applyLike(EMPTY_SIGNALS, {
			id: "intown-0",
			kind: "community",
			geoUnitId: "city:atlanta-ga",
		});
		expect(half(northern(dealt({ signals: liked })).slice(0, 4))).toBeLessThan(
			4,
		);
		const search = { filters: NO_FILTERS, kind: "all", queries: ["intown"] };
		expect(northern(dealt({ search }))[0]).toBe(false);
	});
});

// ─── the card the app was left on (phase1637) ────────────────────────────────

describe("openOn", () => {
	const filmed: GeoUnit = {
		...unit("suwanee-ga", "city", "Suwanee"),
		videoUrl: "https://videodelivery.net/suwanee/manifest/video.m3u8",
		citySlug: "suwanee-ga",
	};
	const pool: FeedPool = { ...POOL, geoUnits: [filmed] };
	const first = POOL.communities[0]?.id as string;
	const deal = (openOn: string | undefined, seenIds: readonly string[] = []) =>
		gen(4, {
			listings: false,
			pool,
			count: 8,
			seenIds: [...NO_QUESTIONS, ...seenIds],
			...(openOn ? { openOn } : {}),
		});

	it("is the deck's first card, and comes no second time", () => {
		for (const id of [first, "area-city:suwanee-ga"]) {
			const { cards, nextRotate } = deal(id);
			expect(cards[0]?.id).toBe(id);
			expect(cards).toHaveLength(8);
			expect(new Set(cards.map((c) => c.id)).size).toBe(8);
			// It takes a place of the deck: the next page goes on as ever.
			expect(nextRotate).toBe(8);
		}
	});

	it("opens on it though it was seen before, and on nothing else seen", () => {
		const second = POOL.communities[1]?.id as string;
		const ids = deal(first, [first, second]).cards.map((c) => c.id);
		expect(ids[0]).toBe(first);
		expect(ids).not.toContain(second);
	});

	it("is passed over when the pool no longer holds it", () => {
		const ids = (r: { cards: readonly FeedCardV3[] }) =>
			r.cards.map((c) => c.id);
		expect(ids(deal("gone"))).toEqual(ids(deal(undefined)));
	});
});
