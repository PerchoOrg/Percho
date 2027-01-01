import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CommunityCardV3, FeedCardV3 } from "../feed/card-types";
import { placeList } from "../feed/place-deck";
import type { SharedRef } from "../share/share-link";

const push = vi.hoisted(() => vi.fn());
const ask = vi.hoisted(() =>
	vi.fn<(ref: SharedRef) => Promise<FeedCardV3 | null>>(),
);
const held = vi.hoisted(() => ({ communities: [] as CommunityCardV3[] }));
vi.mock("expo-router", () => ({ router: { push } }));
vi.mock("../../hooks/use-feed-pool", () => ({
	askPlaceCard: ask,
	wholePool: () => ({ ...held, listings: [], geoUnits: [] }),
}));
vi.mock("../../state/feed-session", () => ({
	useFeedSession: { getState: () => ({ seenIds: [] }) },
}));
import { openPlace } from "./open-card";

const community = (id: string): CommunityCardV3 => ({
	kind: "community",
	id,
	slug: id,
	name: id,
	city: "Suwanee",
	state: "GA",
	heroUrl: `hero-${id}`,
	videoUrl: `film-${id}`,
});
/** The deck last opened: its cards, and the one in front. */
const opened = () => {
	const to = push.mock.lastCall?.[0];
	const list = placeList(to.params.id);
	return {
		path: to.pathname,
		cards: list.cards.map((c) => c.id),
		start: list.start,
		tab: list.tab,
	};
};

beforeEach(() => {
	push.mockReset();
	ask.mockReset();
	held.communities = [community("a"), community("b")];
});

describe("openPlace", () => {
	it("opens a place's card in a deck of its list, without asking", async () => {
		await openPlace(["/community/a", "/community/b"], "/community/b", "saved");
		expect(ask).not.toHaveBeenCalled();
		expect(opened()).toEqual({
			path: "/place",
			cards: ["a", "b"],
			start: 1,
			tab: "saved",
		});
	});

	it("asks for a place put on show since the app opened, and opens its card", async () => {
		ask.mockResolvedValue(community("new"));
		await openPlace(
			["/community/new", "/community/a"],
			"/community/new",
			"search",
		);
		expect(ask).toHaveBeenCalledWith({ kind: "community", slug: "new" });
		expect(opened()).toMatchObject({ cards: ["new", "a"], start: 0 });
	});

	it("opens the page of a place with no card", async () => {
		ask.mockResolvedValue(null);
		await openPlace(["/community/x"], "/community/x", "saved");
		expect(push).toHaveBeenCalledWith("/community/x");
	});

	it("opens a home's page, and asks nothing", async () => {
		await openPlace([], "/listing/9", "you");
		expect(ask).not.toHaveBeenCalled();
		expect(push).toHaveBeenCalledWith("/listing/9");
	});

	it("goes where the last tap said, whichever answer lands first", async () => {
		let answer: (card: FeedCardV3) => void = () => {};
		ask.mockReturnValue(
			new Promise((r) => {
				answer = r;
			}),
		);
		const slow = openPlace([], "/community/new", "search");
		await openPlace([], "/community/a", "search");
		answer(community("new"));
		await slow;
		expect(push).toHaveBeenCalledTimes(1);
		expect(opened().cards).toEqual(["a"]);
	});
});
