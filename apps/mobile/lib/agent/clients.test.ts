import type { Client, LastMessage } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import type { PickListItem } from "./api";
import {
	clientAt,
	clientLine,
	homesToReview,
	homesToSend,
	inviteText,
	joinedLine,
	linkToShare,
	listsWithHomes,
	threadOf,
	threadOfRow,
} from "./clients";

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
	marks: [
		{ id: "m1", cover: "a.jpg", verdict: "like", answer: null, seen: true },
		{ id: "m2", cover: null, verdict: null, answer: "maybe", seen: true },
		{ id: "m3", cover: "c.jpg", verdict: null, answer: null, seen: false },
	],
	...patch,
});
const message = (patch: Partial<LastMessage> = {}): LastMessage => ({
	mine: false,
	body: "Can you show me\naround in person?",
	question: "visit",
	community: "Canterbury Reserve",
	at: at(21),
	...patch,
});
const client = (patch: Partial<Client> = {}): Client => ({
	key: "t1",
	name: "Grace Park",
	threadId: "t1",
	pickIds: ["p1"],
	last: null,
	unread: false,
	...patch,
});

describe("a client who came by the agent's own link (phase1636)", () => {
	it("has a row before anybody has written", () => {
		const joined = client({ pickIds: [], joinedAt: at(21, 10) });
		expect(clientAt(joined, [])).toBe(at(21, 10));
		expect(clientLine(joined, [], now)).toMatchObject({
			line: "Joined from your link",
			time: "10:41 AM",
		});
	});
});

describe("clientLine", () => {
	it("puts their message first, with the community it was sent from", () => {
		expect(
			clientLine(client({ last: message() }), [list({ newHomes: 3 })], now),
		).toEqual({
			time: "9:41 AM",
			line: "Can you show me around in person?",
			about: "Canterbury Reserve",
			marks: [],
			homes: false,
			closed: false,
		});
	});

	it("then the new homes of their open lists, on no day", () => {
		const row = clientLine(
			client({
				pickIds: ["p1", "p2", "p3"],
				last: message({ mine: true, body: "Yes, see you at 2." }),
			}),
			[
				list({ newHomes: 2 }),
				list({ id: "p2", newHomes: 1, createdAt: at(10), marks: [] }),
				list({ id: "p3", newHomes: 5, closed: true }),
				list({ id: "someone-else", newHomes: 9 }),
			],
			now,
		);
		expect(row).toMatchObject({
			time: "",
			line: "3 new homes to send",
			homes: true,
		});
		expect(row.marks).toEqual([
			{ id: "m1", cover: "a.jpg", answer: "like" },
			{ id: "m2", cover: null, answer: "maybe" },
			{ id: "m3", cover: "c.jpg", answer: null },
		]);
	});

	it("then the later of the agent's own message and the list", () => {
		const last = message({
			mine: true,
			body: "Yes, see you at 2.",
			at: at(20),
		});
		expect(clientLine(client({ last }), [list()], now)).toMatchObject({
			time: "Yesterday",
			line: "You: Yes, see you at 2.",
			marks: [],
		});
		expect(
			clientLine(
				client({ last }),
				[list({ openedAt: at(21, 8, 5), watched: 3, notes: 1 })],
				now,
			),
		).toMatchObject({ time: "8:05 AM", line: "Watched 3 of 4 · 1 note" });
	});

	it("says where a list stands when nothing was said", () => {
		const said = (...lists: PickListItem[]) =>
			clientLine(client({ pickIds: ["p1", "p2"] }), lists, now);
		expect(said(list())).toMatchObject({
			time: "Dec 18",
			line: "Sent, not opened yet",
		});
		expect(said(list({ openedAt: at(19) })).line).toBe("Opened");
		expect(
			said(
				list({
					openedAt: at(19),
					answeredAt: at(21, 8, 5),
					watched: 3,
					notes: 1,
				}),
			),
		).toMatchObject({ time: "8:05 AM", line: "Sent a shortlist · 1 note" });
		expect(said(list({ draft: true })).line).toBe("Draft, not sent yet");
		// A draft is not news beside a list that was sent.
		expect(said(list({ draft: true }), list({ id: "p2" })).line).toBe(
			"Sent, not opened yet",
		);
		expect(said(list({ closed: true }))).toMatchObject({
			line: "Closed",
			closed: true,
		});
		expect(said(list({ closed: true }), list({ id: "p2" })).closed).toBe(false);
	});

	it("says nothing of a client whose lists are not read yet", () => {
		expect(clientLine(client(), [], now)).toMatchObject({
			time: "",
			line: "",
			closed: false,
		});
	});
});

describe("homesToSend / listsWithHomes", () => {
	it("counts homes, and leaves closed lists out", () => {
		expect(homesToSend(1)).toBe("1 new home to send");
		expect(homesToSend(2)).toBe("2 new homes to send");
		expect(
			listsWithHomes([
				list(),
				list({ id: "p2", newHomes: 1 }),
				list({ id: "p3", newHomes: 1, closed: true }),
			]).map((p) => p.id),
		).toEqual(["p2"]);
	});
});

describe("homesToReview", () => {
	const two = [
		list({ newHomes: 1, freshIds: ["h1"] }),
		list({ id: "p2", newHomes: 1, freshIds: ["h1"] }),
	];
	it("offers a list at a time", () => {
		expect(homesToReview(two, new Set())).toEqual({ id: "p1", homes: ["h1"] });
		expect(homesToReview([list()], new Set())).toBeNull();
	});
	it("is done with a home looked at, in another list too", () => {
		expect(homesToReview(two, new Set(["h1"]))).toBeNull();
	});
	it("still offers what has come since", () => {
		const later = list({ id: "p2", newHomes: 2, freshIds: ["h1", "h2"] });
		expect(homesToReview([later], new Set(["h1"]))).toEqual({
			id: "p2",
			homes: ["h2"],
		});
	});
});

describe("linkToShare", () => {
	it("is the latest list still open, a draft too", () => {
		expect(
			linkToShare([
				list({ createdAt: at(10) }),
				list({ id: "p2", createdAt: at(19), draft: true }),
				list({ id: "p3", createdAt: at(20), closed: true }),
			])?.id,
		).toBe("p2");
		expect(linkToShare([list({ closed: true })])).toBeNull();
	});
});

describe("threadOf", () => {
	it("finds the one conversation of a name, and none when two share it", () => {
		const web = client({ key: "p9", threadId: null });
		expect(threadOf([web, client()], " grace park ")).toBe("t1");
		expect(threadOf([web], "Grace Park")).toBeNull();
		expect(
			threadOf([client(), client({ key: "t2", threadId: "t2" })], "Grace Park"),
		).toBeNull();
	});
});

describe("a name somebody gave themselves (phase1645)", () => {
	const stranger = client({ key: "t9", threadId: "t9", selfNamed: true });
	const ours = client({ key: "p9", threadId: null });

	it("is never who a typed name is sent to", () => {
		expect(threadOf([stranger], "Grace Park")).toBeNull();
		expect(threadOf([stranger, ours], "Grace Park")).toBeNull();
		expect(threadOf([stranger, client()], "Grace Park")).toBe("t1");
	});

	it("is who it is when their own row is tapped, and nobody else has the name", () => {
		expect(threadOfRow([stranger], "Grace Park")).toBe("t9");
		expect(threadOfRow([stranger, ours], "Grace Park")).toBeNull();
		expect(threadOfRow([stranger, client()], "Grace Park")).toBe("t1");
		expect(threadOfRow([ours], "Grace Park")).toBeNull();
	});
});

describe("inviteText", () => {
	it("is their list's link, whose page says where the app is", () => {
		expect(inviteText("Vivian", "https://www.percho.co/p/abc")).toBe(
			"Vivian, I sent you a message on Percho. Open your picks to get the app and read it: https://www.percho.co/p/abc",
		);
	});
	it("is the app itself for a client with no open list", () => {
		expect(inviteText("Vivian", null)).toBe(
			"Vivian, I sent you a message on Percho. Get the app to read it and reply: https://www.percho.co/app?s=invite",
		);
	});
});

describe("joinedLine", () => {
	const joined = { at: at(21), by: "picks" as const, doubt: false };
	it("says that they joined", () => {
		expect(joinedLine("Lily Chen", { ...joined, name: "lily chen " })).toBe(
			"Joined from your link",
		);
		expect(joinedLine("Lily Chen", { ...joined, name: null })).toBe(
			"Joined from your link",
		);
	});
	it("names the account where it goes by another name", () => {
		expect(joinedLine("Wang", { ...joined, name: "Tia" })).toBe(
			"Tia in the app · joined from your link",
		);
	});
	it("is nothing with no account", () => {
		expect(joinedLine("Lily Chen", null)).toBeNull();
	});
});
