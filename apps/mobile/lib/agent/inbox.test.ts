import type { Client, LastMessage } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import type { InboxRow } from "../messages/inbox";
import type { PickListItem } from "./api";
import { clientAt } from "./clients";
import { agentInbox, clientsWaiting, homesWaiting } from "./inbox";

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
	freshIds: [],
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

describe("a shortlist from a client with no account", () => {
	it("is marked read where it waits, on the server", () => {
		const grace = client({ key: "p1", threadId: null, pickIds: ["p1"] });
		const row = (unread: boolean) =>
			agentInbox([{ ...grace, unread }], [list()], [], {}, now)[0];
		expect(row(true)).toMatchObject({ unread: true, read: { client: "p1" } });
		expect(row(false)).toMatchObject({ unread: false, read: null });
	});
});

describe("clientsWaiting", () => {
	const marks = { archived: {}, unread: {}, deleted: {}, seenHomes: [] };
	const grace = client({ key: "p1", threadId: null, pickIds: ["p1", "p2"] });
	const lists = [
		list({ newHomes: 2, freshIds: ["h1", "h2"] }),
		list({ id: "p2", newHomes: 1, freshIds: ["h3"] }),
		list({ id: "p3", newHomes: 1, freshIds: ["h4"], closed: true }),
	];

	it("counts the new homes to send until the tab has been shown", () => {
		expect(clientsWaiting([grace], lists, marks)).toBe(3);
		const seenHomes = homesWaiting(lists);
		expect(seenHomes).toEqual(["h1", "h2", "h3"]);
		expect(clientsWaiting([grace], lists, { ...marks, seenHomes })).toBe(0);
		// One more lists after that.
		const later = [
			list({ newHomes: 3, freshIds: ["h1", "h2", "h9"] }),
			...lists.slice(1),
		];
		expect(clientsWaiting([grace], later, { ...marks, seenHomes })).toBe(1);
	});

	it("counts a message until it is read, whether or not the tab was shown", () => {
		const emily = client({ key: "t1", last: message(), unread: true });
		const daniel = client({ key: "t2", last: message({ mine: true }) });
		expect(clientsWaiting([emily, daniel], [], marks)).toBe(1);
		expect(
			clientsWaiting([emily, daniel], [], {
				...marks,
				unread: { "c:t2": true },
			}),
		).toBe(2);
	});

	it("counts nothing of a client archived or deleted, until they are back", () => {
		const both = { ...grace, last: message({ at: at(20) }), unread: true };
		expect(clientsWaiting([both], lists, marks)).toBe(4);
		for (const on of ["archived", "deleted"]) {
			expect(
				clientsWaiting([both], lists, { ...marks, [on]: { "c:p1": at(21) } }),
			).toBe(0);
			// They wrote after it.
			expect(
				clientsWaiting([both], lists, { ...marks, [on]: { "c:p1": at(19) } }),
			).toBe(4);
		}
	});
});
