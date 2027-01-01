/**
 * The agents' lists a phone keeps with no account, and the account that takes
 * them over (phase1643). The server and the saves are stand-ins.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
	claimPick: vi.fn(),
	getPickPage: vi.fn(),
	load: vi.fn(),
	takeAnswer: vi.fn(),
}));
vi.mock("../lib/you/agent-picks", () => ({
	claimPick: api.claimPick,
	getPickPage: api.getPickPage,
}));
vi.mock("../lib/push/device", () => ({ askForPush: vi.fn() }));
vi.mock("./buyer-picks", () => ({
	useBuyerPicksStore: { getState: () => ({ load: api.load }) },
}));
vi.mock("./messages", () => ({
	useMessagesStore: { getState: () => ({ reload: vi.fn() }) },
}));
vi.mock("./pick-verdict", () => ({ takeAnswer: api.takeAnswer }));
vi.mock("./saved", () => ({ savedSynced: () => Promise.resolve() }));
vi.mock("../lib/supabase", () => ({ supabase: vi.fn() }));

import type { Session } from "@supabase/supabase-js";
import { inboxRows } from "../lib/messages/inbox";
import type { BuyerPickPage } from "../lib/you/agent-picks";
import { useAuthStore } from "./auth";
import { asBuyerPick, joinPhonePicks, usePhonePicks } from "./phone-picks";

type Open = Extract<BuyerPickPage, { closed: false }>;

const place = (
	id: string,
	liked: boolean,
	kind: "community" | "city" = "community",
) => ({
	id,
	slug: id,
	kind,
	name: id,
	place: "Alpharetta, GA",
	cover: `https://photos/${id}.jpg`,
	reaction: { verdict: liked ? ("like" as const) : null, note: null },
});
const page = (over: Partial<Open> = {}): Open =>
	({
		closed: false,
		code: "abc234defg",
		title: "Lily, 2 communities",
		who: { is: "mine", name: "Lily", names: [] },
		agent: { id: "a1", name: "Grace Park", brokerage: null, photoUrl: null },
		places: [place("ashbury", true), place("foundry", false)],
		...over,
	}) as unknown as Open;
const store = () => usePhonePicks.getState();
const signIn = (id: string | null) =>
	useAuthStore.setState({
		session: id ? ({ user: { id } } as unknown as Session) : null,
	});

beforeEach(() => {
	vi.resetAllMocks();
	signIn(null);
	usePhonePicks.setState({ lists: [] });
	api.claimPick.mockResolvedValue({ status: 200, threadId: "t1" });
	api.getPickPage.mockResolvedValue({ ok: true, data: { page: page() } });
});

describe("a list opened with no account", () => {
	it("is its agent's row in Messages, hearts on what was liked", () => {
		store().keep(page(), "2026-12-31T20:00:00Z");
		const [row] = inboxRows([], store().lists.map(asBuyerPick));
		expect(row).toMatchObject({ name: "Grace Park", thread: null });
		expect(row?.picks[0]).toMatchObject({
			title: "Lily, 2 communities",
			liked: 1,
			covers: ["https://photos/ashbury.jpg", "https://photos/foundry.jpg"],
			likedCovers: ["https://photos/ashbury.jpg"],
		});
	});

	it("is kept once, as its last reader has it", () => {
		store().keep(page(), "2026-12-31T20:00:00Z");
		store().passBy("abc234defg");
		store().keep(
			page({
				who: { is: "mine", name: "Daniel", names: [] },
				places: [place("ashbury", false)] as unknown as Open["places"],
			}),
			"2026-12-31T21:00:00Z",
		);
		expect(store().lists).toHaveLength(1);
		expect(store().lists[0]).toMatchObject({ name: "Daniel", later: true });
		expect(store().lists[0]?.places.some((p) => p.liked)).toBe(false);
	});

	it("follows the answers given on it", () => {
		store().keep(page(), "2026-12-31T20:00:00Z");
		store().like("abc234defg", "foundry", true);
		store().like("abc234defg", "ashbury", false);
		expect(
			store()
				.lists[0]?.places.filter((p) => p.liked)
				.map((p) => p.id),
		).toEqual(["foundry"]);
	});
});

describe("the account that comes after", () => {
	it("has the list and its hearts, and the phone lets go of it", async () => {
		store().keep(page(), "2026-12-31T20:00:00Z");
		signIn("u1");
		await vi.waitFor(() => expect(store().lists).toEqual([]));
		expect(api.claimPick).toHaveBeenCalledWith("abc234defg");
		expect(api.takeAnswer).toHaveBeenCalledWith(
			"u1",
			"abc234defg",
			expect.objectContaining({ id: "ashbury" }),
			"like",
			true,
		);
		expect(api.load).toHaveBeenCalledWith("u1");
	});

	it("gets no hearts from a list that is another person's, or its own as the agent", async () => {
		signIn("u1");
		for (const data of [
			{ page: page({ who: { is: "ask", name: null, names: [] } }) },
			{ page: page(), mine: { id: "p1", draft: false } },
		]) {
			store().keep(page(), "2026-12-31T20:00:00Z");
			api.getPickPage.mockResolvedValue({ ok: true, data });
			await joinPhonePicks("u1");
			expect(store().lists).toEqual([]);
		}
		expect(api.takeAnswer).not.toHaveBeenCalled();
	});

	it("tries again when the server did not answer, and not for a closed list", async () => {
		signIn("u1");
		store().keep(page(), "2026-12-31T20:00:00Z");
		api.claimPick.mockResolvedValue({ status: 0, threadId: null });
		await joinPhonePicks("u1");
		expect(store().lists).toHaveLength(1);
		api.claimPick.mockResolvedValue({ status: 404, threadId: null });
		await joinPhonePicks("u1");
		expect(store().lists).toEqual([]);
		expect(api.takeAnswer).not.toHaveBeenCalled();
	});

	it("gets nothing once somebody else is signed in", async () => {
		store().keep(page(), "2026-12-31T20:00:00Z");
		await joinPhonePicks("u1");
		expect(api.claimPick).not.toHaveBeenCalled();
		expect(store().lists).toHaveLength(1);
	});
});
