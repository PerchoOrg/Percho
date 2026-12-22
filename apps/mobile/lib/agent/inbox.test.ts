import type { Client, LastMessage } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import type { InboxRow } from "../messages/inbox";
import type { PickListItem } from "./api";
import { clientAt } from "./clients";
import { agentInbox } from "./inbox";

const now = new Date(2026, 11, 21, 12, 0);
const at = (day: number, hour = 9, minute = 41) =>
	new Date(2026, 11, day, hour, minute).toISOString();

const list = (patch: Partial<PickListItem> = {}): PickListItem => ({
	id: "p1",
	code: "abc",
	url: "https://www.percho.co/p/abc",
	clientName: "Grace Park",
	title: "Suwanee under $750K",
	communities: 4,
	liked: 1,
	passed: 1,
	notes: 0,
	watched: 0,
	openedAt: null,
	newHomes: 0,
	closed: false,
	draft: false,
	createdAt: at(18),
	marks: [],
	...patch,
});
const message = (patch: Partial<LastMessage> = {}): LastMessage => ({
	mine: false,
	body: "Can you show me around in person?",
	question: "visit",
	community: "Canterbury Reserve",
	at: at(21),
	...patch,
});
const client = (patch: Partial<Client> = {}): Client => ({
	key: "t1",
	name: "Grace Park",
	threadId: "t1",
	pickIds: [],
	last: null,
	unread: false,
	...patch,
});
const theirs = (patch: Partial<InboxRow> = {}): InboxRow => ({
	key: "a9",
	mark: "a:a9",
	name: "Vivian Xue",
	photoUrl: null,
	thread: {
		id: "t9",
		agent: {
			id: "a9",
			name: "Vivian Xue",
			brokerage: null,
			photoUrl: null,
			phone: null,
			email: "v@example.com",
		},
		last: message({
			mine: true,
			body: "Which street would you pick?",
			at: at(20),
		}),
		unread: false,
	},
	picks: [],
	at: at(20),
	...patch,
});

describe("clientAt", () => {
	it("is the later of their last message and their lists", () => {
		const lists = [list({ createdAt: at(18), openedAt: at(20) })];
		expect(clientAt(client({ pickIds: ["p1"] }), lists)).toBe(at(20));
		expect(
			clientAt(
				client({ pickIds: ["p1"], last: message({ at: at(21) }) }),
				lists,
			),
		).toBe(at(21));
		expect(clientAt(client(), lists)).toBeNull();
	});
});

describe("agentInbox", () => {
	it("puts who waits first: unread, not answered, homes to send, the rest by time", () => {
		const rows = agentInbox(
			[
				client({
					key: "quiet",
					name: "Daniel",
					last: message({ mine: true, at: at(21) }),
				}),
				client({ key: "p1", name: "Sarah", threadId: null, pickIds: ["p1"] }),
				client({ key: "asked", name: "Emily", last: message({ at: at(19) }) }),
				client({
					key: "new",
					name: "Henry",
					last: message({ at: at(17) }),
					unread: true,
				}),
			],
			[list({ newHomes: 3 })],
			[],
			{},
			now,
		);
		expect(rows.map((r) => r.name)).toEqual([
			"Henry",
			"Emily",
			"Sarah",
			"Daniel",
		]);
		expect(rows.find((r) => r.name === "Sarah")?.homes).toBe(true);
		expect(rows[0]?.open).toEqual({ to: "client", key: "new" });
	});

	it("takes the agent's own agent into the same list, told apart", () => {
		const rows = agentInbox(
			[client({ last: message({ mine: true, at: at(19) }) })],
			[],
			[theirs()],
			{},
			now,
		);
		expect(rows.map((r) => [r.name, r.theirs])).toEqual([
			["Vivian Xue", true],
			["Grace Park", false],
		]);
		expect(rows[0]?.line).toBe("You: Which street would you pick?");
		expect(rows[0]?.open).toEqual({ to: "thread", id: "t9" });
		expect(rows[0]?.read).toEqual({ thread: "t9" });
	});

	it("opens a list an agent sent them when there is no conversation", () => {
		const pick = {
			code: "zzz",
			url: "https://www.percho.co/p/zzz",
			title: "Three near Lambert High",
			agent: { id: "a9", name: "Vivian Xue", photoUrl: null, brokerage: null },
			communities: 3,
			liked: 0,
			covers: [],
			sentAt: at(20),
		};
		const [row] = agentInbox(
			[],
			[],
			[theirs({ thread: null, picks: [pick] })],
			{},
			now,
		);
		expect(row?.line).toBe("Three near Lambert High");
		expect(row?.open).toEqual({ to: "picks", code: "zzz" });
		expect(row?.read).toBeNull();
	});

	it("counts a row marked unread by hand as waiting", () => {
		const rows = agentInbox(
			[
				client({ key: "a", name: "Emily", last: message({ at: at(21) }) }),
				client({
					key: "b",
					name: "Daniel",
					last: message({ mine: true, at: at(15) }),
				}),
			],
			[],
			[],
			{ "c:b": true },
			now,
		);
		expect(rows.map((r) => [r.name, r.unread])).toEqual([
			["Daniel", true],
			["Emily", false],
		]);
	});
});
