/**
 * Feed session store tests. The funnel *logic* is already pinned by
 * `signals.test.ts`; what needs proving here is the store's own contract —
 * seen-id dedupe across pages, the hydration gate, and the fact that a scope
 * reset clears evidence.
 *
 * 2026-08-15: ask ids and insight-unsure are gone with the cards that produced
 * them; `resetStageCounter` is gone with the stage machine.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { ListingCardV3 } from "../lib/feed/card-types";
import { EMPTY_SIGNALS } from "../lib/feed/signals";
import { useFeedSession } from "./feed-session";

const s = () => useFeedSession.getState();

const listing = (id: string): ListingCardV3 => ({
	kind: "listing",
	id,
	slug: id,
	address: `${id} Main St`,
	priceLabel: "$450,000",
	bedBathSqft: "3 bd · 2 ba",
	heroUrl: "https://example.com/a.jpg",
	geoUnitId: "city:marietta-ga",
});

beforeEach(() => {
	useFeedSession.setState({
		signals: EMPTY_SIGNALS,
		seenIds: [],
		recent: [],
		swipedThisRun: [],
		hiddenIds: [],
		sessionN: 0,
		lastSwipeAt: undefined,
		hydrated: false,
	});
});

describe("recordSwipe", () => {
	it("returns the new signals", () => {
		const next = s().recordSwipe(listing("l1"), "right", 1_000);
		expect(next).toBe(s().signals);
		expect(next.likedListingIds).toContain("l1");
	});

	it("marks the card seen and records the swipe time", () => {
		s().recordSwipe(listing("l1"), "left", 1_234);
		expect(s().seenIds).toEqual(["l1"]);
		expect(s().lastSwipeAt).toBe(1_234);
	});

	// §1.7 pagination dedupes on seenIds; a duplicate entry would make the
	// looped-card `seen` badge and the exhausted check disagree.
	it("does not duplicate a seen id if the same card is swiped twice", () => {
		s().recordSwipe(listing("l1"), "right", 1);
		s().recordSwipe(listing("l1"), "left", 2);
		expect(s().seenIds).toEqual(["l1"]);
	});
});

describe("seenIds order — oldest shown first", () => {
	// The deck that has run out of new films starts again from the one shown
	// longest ago; a card shown again must stop being the oldest.
	it("moves a card shown again to the end", () => {
		s().recordView(listing("l1"));
		s().recordView(listing("l2"));
		s().recordView(listing("l1"));
		expect(s().seenIds).toEqual(["l2", "l1"]);
		s().recordSwipe(listing("l2"), "right", 1);
		expect(s().seenIds).toEqual(["l1", "l2"]);
	});
});

describe("markSeen", () => {
	it("merges a page of ids without duplicating", () => {
		s().markSeen(["a", "b"]);
		s().markSeen(["b", "c"]);
		expect([...s().seenIds].sort()).toEqual(["a", "b", "c"]);
	});

	// Identity stability matters: the deck is memoized on seenIds, so a new
	// array for a no-op merge would rebuild the deck mid-swipe.
	it("returns the identical array when nothing is new", () => {
		s().markSeen(["a"]);
		const before = s().seenIds;
		s().markSeen(["a"]);
		expect(s().seenIds).toBe(before);
	});
});

describe("beginSession", () => {
	it("increments sessionN and clears the previous swipe timestamp", () => {
		s().recordSwipe(listing("l1"), "right", 9_999);
		s().beginSession();
		expect(s().sessionN).toBe(1);
		// Otherwise the first swipe of session N reports hours of hesitation.
		expect(s().lastSwipeAt).toBeUndefined();
	});
});

describe("clearSignals — You-tab scope reset", () => {
	it("wipes evidence and seen ids", () => {
		s().recordSwipe(listing("l1"), "right", 1);
		s().clearSignals();
		expect(s().signals).toEqual(EMPTY_SIGNALS);
		expect(s().seenIds).toEqual([]);
	});

	it("keeps sessionN — it counts app opens, not scope", () => {
		s().beginSession();
		s().beginSession();
		s().clearSignals();
		expect(s().sessionN).toBe(2);
	});
});

describe("hydration gate", () => {
	it("starts false so the feed cannot compose a deck before rehydration", () => {
		expect(s().hydrated).toBe(false);
	});
});

describe("skipLayer", () => {
	it("delegates to the pure reducer and is idempotent", () => {
		s().skipLayer("city");
		s().skipLayer("city");
		expect(s().signals.skippedLayers).toEqual(["city"]);
	});
});

/**
 * phase140 — the scope pick and the You tab's RECENT / "Bring back", which
 * together replace the §1.8 Undo toast the owner rejected.
 */
describe("setScope", () => {
	it("records the pick and clears it again", () => {
		s().setScope({ unitId: "city:duluth-ga", name: "Duluth" });
		expect(s().signals.scope).toEqual({
			unitId: "city:duluth-ga",
			name: "Duluth",
		});
		s().setScope(null);
		expect(s().signals.scope).toBeUndefined();
	});
});

describe("recent + bringBack", () => {
	it("records a swipe on inventory, newest first", () => {
		s().recordSwipe(listing("l1"), "left", 1_000);
		s().recordSwipe(listing("l2"), "right", 2_000);
		expect(s().recent.map((e) => e.id)).toEqual(["l2", "l1"]);
		expect(s().recent[0]?.verdict).toBe("right");
	});

	it("undoes the verdict and lets the card be composed again", () => {
		s().recordSwipe(listing("l1"), "right", 1_000);
		expect(s().seenIds).toContain("l1");
		expect(s().signals.likedListingIds).toContain("l1");

		s().bringBack("l1");
		expect(s().seenIds).not.toContain("l1");
		expect(s().signals.likedListingIds).not.toContain("l1");
		// Still a place the buyer saw (phase822): the row stays, unlit.
		expect(s().recent).toHaveLength(1);
		expect(s().recent[0]).toMatchObject({ id: "l1", at: 1_000 });
		expect(s().recent[0]?.verdict).toBeUndefined();
		expect(s().recent[0]?.weight).toBeUndefined();
	});

	it("does nothing to the signals for a row that was only shown", () => {
		s().recordShown(listing("l1"), 1_000);
		s().bringBack("l1");
		expect(s().signals).toBe(EMPTY_SIGNALS);
		expect(s().recent).toHaveLength(1);
	});

	it("keeps seenListingIds — the buyer did see the home", () => {
		s().recordSwipe(listing("l1"), "left", 1_000);
		s().bringBack("l1");
		expect(s().seenListingIds).toContain("l1");
	});

	it("is a no-op for an id the list no longer holds", () => {
		s().recordSwipe(listing("l1"), "left", 1_000);
		const before = s().recent;
		s().bringBack("nope");
		expect(s().recent).toBe(before);
	});

	it("is cleared by the You-tab reset", () => {
		s().recordSwipe(listing("l1"), "left", 1_000);
		s().clearSignals();
		expect(s().recent).toEqual([]);
	});
});

describe("recordShown — a card came to the front (phase822)", () => {
	it("puts the place in RECENT with no verdict, and nothing else", () => {
		s().recordShown(listing("l1"), 1_000);
		expect(s().recent).toHaveLength(1);
		expect(s().recent[0]).toMatchObject({ id: "l1", at: 1_000 });
		expect(s().recent[0]?.verdict).toBeUndefined();
		expect(s().signals).toBe(EMPTY_SIGNALS);
		expect(s().seenIds).toEqual([]);
	});

	it("moves a place shown again to the front, keeping its verdict", () => {
		s().recordSwipe(listing("l1"), "right", 1_000);
		s().recordShown(listing("l2"), 2_000);
		s().recordShown(listing("l1"), 3_000);
		expect(s().recent.map((e) => e.id)).toEqual(["l1", "l2"]);
		expect(s().recent[0]).toMatchObject({ verdict: "right", at: 3_000 });
	});

	it("a verdict given after is written onto the same row", () => {
		s().recordShown(listing("l1"), 1_000);
		s().recordSwipe(listing("l1"), "right", 2_000);
		expect(s().recent).toHaveLength(1);
		expect(s().recent[0]?.verdict).toBe("right");
	});
});

describe("recordView — the page turned past a card (phase414)", () => {
	it("marks the card seen and says nothing about it", () => {
		s().recordView(listing("l1"));
		expect(s().seenIds).toEqual(["l1"]);
		expect(s().seenListingIds).toEqual(["l1"]);
		expect(s().swipedThisRun).toEqual(["l1"]);
		expect(s().signals).toBe(EMPTY_SIGNALS);
		expect(s().recent).toEqual([]);
	});

	it("does not duplicate a card paged past twice", () => {
		s().recordView(listing("l1"));
		s().recordView(listing("l1"));
		expect(s().seenIds).toEqual(["l1"]);
	});
});

describe("hide — the card's cross (phase414)", () => {
	it("records a left verdict and hides the card", () => {
		s().hide(listing("l1"), 1_000);
		expect(s().hiddenIds).toEqual(["l1"]);
		expect(s().recent[0]).toMatchObject({ id: "l1", verdict: "left" });
		expect(s().signals.geo[0]).toMatchObject({
			unitId: "city:marietta-ga",
			left: 1,
		});
	});

	it("is undone whole by bringBack", () => {
		s().hide(listing("l1"), 1_000);
		s().bringBack("l1");
		expect(s().hiddenIds).toEqual([]);
		expect(s().signals.geo).toEqual([]);
		expect(s().recent[0]?.verdict).toBeUndefined();
	});

	it("un-hides a card whose verdict has fallen off the recent list", () => {
		s().hide(listing("l1"), 1_000);
		useFeedSession.setState({ recent: [] });
		s().bringBack("l1");
		expect(s().hiddenIds).toEqual([]);
	});

	it("is cleared by the You-tab reset", () => {
		s().hide(listing("l1"), 1_000);
		s().clearSignals();
		expect(s().hiddenIds).toEqual([]);
	});
});

describe("recordInterest", () => {
	it("credits the card's city without a verdict", () => {
		s().recordInterest(listing("l1"));
		expect(s().signals.geo[0]).toMatchObject({
			unitId: "city:marietta-ga",
			right: 0.5,
		});
		expect(s().signals.likedListingIds).toEqual([]);
		expect(s().recent).toEqual([]);
	});
});

describe("setVerdict — a verdict given away from the deck (phase416)", () => {
	const place = {
		id: "c1",
		kind: "community" as const,
		title: "Bellmoore Park",
		subtitle: "Johns Creek, GA",
		geoUnitId: "city:johns-creek-ga",
	};

	it("records a like with its row in RECENT", () => {
		s().setVerdict(place, "right", 5);
		expect(s().signals.likedCommunityIds).toEqual(["c1"]);
		expect(s().recent[0]).toMatchObject({ id: "c1", verdict: "right", at: 5 });
		expect(s().hiddenIds).toEqual([]);
		expect(s().seenIds).toEqual(["c1"]);
	});

	it("a thumbs-down hides the place", () => {
		s().setVerdict(place, "left", 5);
		expect(s().hiddenIds).toEqual(["c1"]);
		expect(s().signals.passedCommunityIds).toEqual(["c1"]);
	});

	it("replaces the verdict the place had — never both", () => {
		s().setVerdict(place, "right", 5);
		s().setVerdict(place, "left", 6);
		expect(s().signals.likedCommunityIds).toEqual([]);
		expect(s().signals.passedCommunityIds).toEqual(["c1"]);
		// The like's credit to the city is taken back before the hide's is added.
		expect(s().signals.geo).toEqual([
			{ unitId: "city:johns-creek-ga", level: "city", right: 0, left: 1 },
		]);
		expect(s().recent).toHaveLength(1);
		expect(s().recent[0]?.verdict).toBe("left");

		s().setVerdict(place, "right", 7);
		expect(s().hiddenIds).toEqual([]);
		expect(s().signals.passedCommunityIds).toEqual([]);
		expect(s().signals.likedCommunityIds).toEqual(["c1"]);
	});

	it("is undone whole by bringBack", () => {
		s().setVerdict(place, "left", 5);
		s().bringBack("c1");
		expect(s().hiddenIds).toEqual([]);
		expect(s().signals.geo).toEqual([]);
		expect(s().recent[0]?.verdict).toBeUndefined();
	});

	it("on a place only shown, takes back nothing first", () => {
		useFeedSession.setState({
			recent: [{ ...place, at: 1 }],
		});
		s().setVerdict(place, "right", 5);
		expect(s().signals.likedCommunityIds).toEqual(["c1"]);
		expect(s().signals.geo).toEqual([
			{ unitId: "city:johns-creek-ga", level: "city", right: 1, left: 0 },
		]);
	});
});
