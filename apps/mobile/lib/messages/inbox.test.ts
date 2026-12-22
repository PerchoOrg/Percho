import type { BuyerThread } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "../feed/card-types";
import type { BuyerPick } from "../you/agent-picks";
import { inboxRows, likedAgents } from "./inbox";

const thread = (id: string, agentId: string, name: string, at: string) =>
	({
		id,
		agent: {
			id: agentId,
			name,
			brokerage: null,
			photoUrl: null,
			phone: null,
			email: `${agentId}@example.com`,
		},
		last: { mine: false, body: "Hi", question: null, community: null, at },
		unread: false,
	}) satisfies BuyerThread;

const pick = (
	code: string,
	agent: { id?: string; name: string },
	sentAt: string,
) =>
	({
		code,
		url: `https://www.percho.co/p/${code}`,
		title: `List ${code}`,
		agent: { ...agent, photoUrl: null, brokerage: null },
		communities: 3,
		liked: 0,
		covers: [],
		sentAt,
	}) satisfies BuyerPick;

describe("inboxRows", () => {
	it("puts an agent's lists on the row of the conversation with them", () => {
		const rows = inboxRows(
			[thread("t1", "a1", "Vivian Xue", "2026-12-20T10:00:00Z")],
			[
				pick("old", { id: "a1", name: "Vivian Xue" }, "2026-12-18T10:00:00Z"),
				pick("new", { id: "a1", name: "Vivian Xue" }, "2026-12-19T10:00:00Z"),
			],
		);
		expect(rows).toHaveLength(1);
		expect(rows[0]?.thread?.id).toBe("t1");
		expect(rows[0]?.picks.map((p) => p.code)).toEqual(["new", "old"]);
		expect(rows[0]?.at).toBe("2026-12-20T10:00:00Z");
	});

	it("gives an agent who only sent a list a row of their own", () => {
		const rows = inboxRows(
			[thread("t1", "a1", "Vivian Xue", "2026-12-20T10:00:00Z")],
			[pick("p", { id: "a2", name: "Marcus Hill" }, "2026-12-21T10:00:00Z")],
		);
		expect(rows.map((r) => r.name)).toEqual(["Marcus Hill", "Vivian Xue"]);
		expect(rows[0]?.thread).toBeNull();
		expect(rows[0]?.at).toBe("2026-12-21T10:00:00Z");
	});

	it("moves a row up when a list was sent after the last message", () => {
		const rows = inboxRows(
			[
				thread("t1", "a1", "Vivian Xue", "2026-12-18T10:00:00Z"),
				thread("t2", "a2", "Marcus Hill", "2026-12-19T10:00:00Z"),
			],
			[pick("p", { id: "a1", name: "Vivian Xue" }, "2026-12-20T10:00:00Z")],
		);
		expect(rows.map((r) => r.key)).toEqual(["a1", "a2"]);
	});

	it("joins a list without its agent's id by the name, else leaves it alone", () => {
		const rows = inboxRows(
			[thread("t1", "a1", "Vivian Xue", "2026-12-20T10:00:00Z")],
			[
				pick("mine", { name: "Vivian Xue" }, "2026-12-19T10:00:00Z"),
				pick("other", { name: "Marcus Hill" }, "2026-12-17T10:00:00Z"),
			],
		);
		expect(rows.map((r) => [r.key, r.picks.length])).toEqual([
			["a1", 1],
			["name:Marcus Hill", 1],
		]);
	});
});

const card = (id: string, name: string, agentId?: string) =>
	({
		id,
		name,
		city: "Grayson",
		state: "GA",
		heroUrl: `https://img/${id}.jpg`,
		...(agentId
			? {
					spotlightBy: {
						agentId,
						name: "Vivian Xue",
						brokerage: "Keller Williams",
						phone: null,
						email: "v@example.com",
						photoUrl: null,
					},
				}
			: {}),
	}) as CommunityCardV3;

describe("likedAgents", () => {
	const cards = [
		card("c1", "Canterbury Reserve", "a1"),
		card("c2", "Dove Lake", "a1"),
		card("c3", "Adagio"),
	];

	it("names each agent once, with the liked communities their film is of", () => {
		const out = likedAgents(cards, ["c2", "c3", "c1"]);
		expect(out).toHaveLength(1);
		expect(out[0]?.agent.agentId).toBe("a1");
		expect(out[0]?.places.map((p) => p.name)).toEqual([
			"Dove Lake",
			"Canterbury Reserve",
		]);
	});

	it("is empty without a like on an agent's film", () => {
		expect(likedAgents(cards, ["c3", "gone"])).toEqual([]);
		expect(likedAgents(cards, [])).toEqual([]);
	});
});
