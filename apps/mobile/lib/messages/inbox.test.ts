import type { BuyerThread, FoundAgent } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import type { BuyerPick } from "../you/agent-picks";
import { communitiesLine, findAgents, inboxRows, unreadRows } from "./inbox";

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
		expect(rows.map((r) => [r.key, r.mark, r.picks.length])).toEqual([
			["a1", "a:a1", 1],
			["name:Marcus Hill", "a:name:Marcus Hill", 1],
		]);
	});
});

const found = (id: string, name: string, places: [string, string][]) =>
	({
		id,
		name,
		brokerage: null,
		photoUrl: null,
		phone: null,
		email: `${id}@example.com`,
		communities: places.map(([cid, cname]) => ({
			id: cid,
			name: cname,
			place: "Grayson, GA",
		})),
	}) satisfies FoundAgent;

describe("findAgents", () => {
	const agents = [
		found("a1", "Vivian Xue", [
			["c1", "Canterbury Reserve"],
			["c2", "Dove Lake"],
		]),
		found("a2", "Rachel Kim", [["c3", "Edgewater"]]),
	];

	it("lists everyone with nothing typed, an agent of a liked community first", () => {
		expect(findAgents(agents, "", []).map((r) => r.agent.id)).toEqual([
			"a1",
			"a2",
		]);
		expect(findAgents(agents, " ", ["c3"]).map((r) => r.agent.id)).toEqual([
			"a2",
			"a1",
		]);
	});

	it("finds an agent by their name, or by a community's", () => {
		expect(findAgents(agents, "rach", [])).toEqual([
			{ agent: agents[1], about: null },
		]);
		const byPlace = findAgents(agents, "dove", []);
		expect(byPlace).toHaveLength(1);
		expect(byPlace[0]?.agent.id).toBe("a1");
		expect(byPlace[0]?.about?.name).toBe("Dove Lake");
		expect(findAgents(agents, "nobody", [])).toEqual([]);
	});
});

describe("communitiesLine", () => {
	const agent = found("a1", "Vivian Xue", [
		["c1", "Canterbury Reserve"],
		["c2", "Dove Lake"],
		["c3", "Adagio"],
	]);

	it("names the first community and counts the rest", () => {
		expect(communitiesLine({ agent, about: null })).toBe(
			"Canterbury Reserve · 2 more",
		);
	});

	it("names the community the search matched", () => {
		const about = agent.communities[1] ?? null;
		expect(communitiesLine({ agent, about })).toBe("Dove Lake · 2 more");
	});

	it("is the one name for an agent with one, and nothing with none", () => {
		expect(
			communitiesLine({
				agent: found("a2", "Rachel Kim", [["c3", "Edgewater"]]),
				about: null,
			}),
		).toBe("Edgewater");
		expect(
			communitiesLine({ agent: found("a3", "Sam", []), about: null }),
		).toBe("");
	});
});

describe("unreadRows", () => {
	const at = "2026-12-20T10:00:00Z";
	const rows = inboxRows(
		[
			{ ...thread("t1", "a1", "Vivian Xue", at), unread: true },
			thread("t2", "a2", "Marcus Hill", at),
		],
		[],
	);
	const none = { archived: {}, unread: {}, deleted: {} };

	it("counts the unread ones, by the server's word or by hand", () => {
		expect(unreadRows(rows, none)).toBe(1);
		expect(unreadRows(rows, { ...none, unread: { "a:a2": true } })).toBe(2);
	});

	it("does not count one archived or deleted since it last moved", () => {
		const after = { "a:a1": "2026-12-20T11:00:00Z" };
		const before = { "a:a1": "2026-12-20T09:00:00Z" };
		expect(unreadRows(rows, { ...none, archived: after })).toBe(0);
		expect(unreadRows(rows, { ...none, deleted: after })).toBe(0);
		expect(unreadRows(rows, { ...none, archived: before })).toBe(1);
	});
});
