import type { MessagePlace, ThreadItem } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import {
	clock,
	day,
	firstName,
	lastLine,
	rowTime,
	shortlistLines,
	theyWrote,
	threadRows,
	waitingState,
} from "./thread";

const now = new Date(2026, 11, 21, 15, 0);
const at = (d: number, h: number, m = 0) =>
	new Date(2026, 11, d, h, m).toISOString();

const place = (id: string): MessagePlace => ({
	id,
	slug: id,
	name: id,
	place: "Suwanee, GA",
	cover: null,
});

const message = (
	id: string,
	when: string,
	community: MessagePlace | null = null,
	mine = true,
): Extract<ThreadItem, { kind: "message" }> => ({
	kind: "message",
	id,
	mine,
	body: id,
	question: null,
	community,
	at: when,
});

describe("times", () => {
	it("writes the clock by hand", () => {
		expect(clock(new Date(2026, 0, 1, 0, 5))).toBe("12:05 AM");
		expect(clock(new Date(2026, 0, 1, 9, 41))).toBe("9:41 AM");
		expect(clock(new Date(2026, 0, 1, 12, 0))).toBe("12:00 PM");
		expect(clock(new Date(2026, 0, 1, 23, 59))).toBe("11:59 PM");
	});

	it("names the day, with a year when it is another", () => {
		expect(day(new Date(2026, 11, 21, 0, 1), now)).toBe("Today");
		expect(day(new Date(2026, 11, 20, 23, 59), now)).toBe("Yesterday");
		expect(day(new Date(2026, 11, 4), now)).toBe("Dec 4");
		expect(day(new Date(2025, 11, 4), now)).toBe("Dec 4, 2025");
		// The server's clock a little ahead of the phone's.
		expect(day(new Date(2026, 11, 22, 0, 1), now)).toBe("Today");
	});

	it("gives a row the clock today and the day before that", () => {
		expect(rowTime(at(21, 9, 41), now)).toBe("9:41 AM");
		expect(rowTime(at(20, 9, 41), now)).toBe("Yesterday");
	});
});

describe("threadRows", () => {
	it("puts a time line over the first message and after a silence", () => {
		const rows = threadRows(
			[
				message("a", at(20, 9)),
				message("b", at(20, 9, 30)),
				message("c", at(21, 8)),
			],
			now,
		);
		expect(rows.map((r) => (r.kind === "time" ? r.line : r.key))).toEqual([
			"Yesterday · 9:00 AM",
			"message:a",
			"message:b",
			"Today · 8:00 AM",
			"message:c",
		]);
	});

	it("shows the community once, and again when it changes", () => {
		const rows = threadRows(
			[
				message("a", at(21, 9), place("x")),
				message("b", at(21, 9, 1), null, false),
				message("c", at(21, 9, 2), place("x")),
				message("d", at(21, 9, 3), place("y")),
			],
			now,
		);
		expect(
			rows.flatMap((r) => (r.kind === "about" ? [r.place.id] : [])),
		).toEqual(["x", "y"]);
	});

	it("draws a community sent with no words each time, and no empty bubble", () => {
		const card = (id: string) => ({
			...message(id, at(21, 9), place("x")),
			body: "",
		});
		const rows = threadRows([card("a"), card("b")], now);
		expect(rows.map((r) => r.kind)).toEqual(["time", "about", "about"]);
	});

	it("draws a home over the words sent with it", () => {
		const home = {
			id: "h",
			photo: null,
			price: 865000,
			beds: 4,
			baths: 3,
			sqft: 2940,
			address: "412 Meadow Park Ln",
			community: "Park Meadows",
			office: null,
			mls: null,
		};
		const rows = threadRows(
			[
				{ ...message("a", at(21, 9)), home },
				{ ...message("b", at(21, 9, 1)), body: " ", home },
			],
			now,
		);
		expect(rows.map((r) => r.key)).toEqual([
			"time:a",
			"home:a",
			"message:a",
			"home:b",
		]);
	});
});

describe("photos and videos", () => {
	const media = [
		{ kind: "photo" as const, url: "u", width: 1, height: 1, seconds: null },
	];
	it("are a row of their own, over the words sent with them", () => {
		const rows = threadRows([{ ...message("a", at(21, 9)), media }], now);
		expect(rows.map((r) => r.key)).toEqual(["time:a", "media:a", "message:a"]);
	});
	it("are a row alone when no words came", () => {
		const rows = threadRows(
			[{ ...message("a", at(21, 9)), body: "", media }],
			now,
		);
		expect(rows.map((r) => r.kind)).toEqual(["time", "media"]);
	});
	it("are counted on a row's line", () => {
		const last = {
			mine: true,
			body: "",
			question: null,
			community: null,
			at: at(21, 9),
		};
		const line = (photos: number, videos: number) =>
			lastLine({ ...last, media: { photos, videos } });
		expect(line(1, 0)).toBe("Sent a photo");
		expect(line(3, 0)).toBe("Sent 3 photos");
		expect(line(0, 1)).toBe("Sent a video");
		expect(line(0, 2)).toBe("Sent 2 videos");
		expect(line(3, 1)).toBe("Sent 4 photos and videos");
	});
});

describe("a client joining, and their shortlist (phase1636)", () => {
	it("stands where it happened among the messages", () => {
		const items = [message("a", at(21, 9)), message("b", at(21, 9, 30))];
		const kinds = (joinedAt: string | null) =>
			threadRows(items, now, joinedAt).map((r) =>
				r.kind === "item" ? r.item.id : r.kind,
			);
		expect(kinds(null)).toEqual(["time", "a", "b"]);
		expect(kinds(at(21, 9, 10))).toEqual(["time", "a", "joined", "b"]);
		expect(kinds(at(21, 10))).toEqual(["time", "a", "b", "joined"]);
		expect(threadRows([], now, at(21, 10))).toEqual([
			{ kind: "joined", key: "joined" },
		]);
	});

	const shortlist = {
		question: "shortlist",
		body: "My shortlist\n♥: Ashbury, Apalachee Farms\nNot for us: Art Foundry",
	};
	it("is a line an answer, the app's words apart from the places' names", () => {
		expect(shortlistLines(shortlist)).toEqual([
			{ words: "My shortlist", names: null },
			{ words: "♥", names: "Ashbury, Apalachee Farms" },
			{ words: "Not for us", names: "Art Foundry" },
		]);
		expect(shortlistLines({ question: null, body: "My shortlist" })).toBeNull();
	});

	it("is what they picked on the agent's row, and that it was sent on their own", () => {
		const last = { ...shortlist, community: null, at: at(21, 9) };
		expect(lastLine({ ...last, mine: false })).toBe(
			"My shortlist · ♥ Ashbury, Apalachee Farms · Not for us: Art Foundry",
		);
		expect(lastLine({ ...last, mine: true })).toBe("My shortlist");
	});
});

describe("waitingState", () => {
	it("is the agent's newest message's: passed on as a link, or waiting", () => {
		const said = message("a", at(21, 9));
		const linked = { ...message("b", at(21, 9, 1)), body: "", byLink: true };
		const theirs = message("c", at(21, 9, 2), null, false);
		expect(waitingState([said])).toBe("waiting");
		expect(waitingState([said, linked, theirs])).toBe("link");
		expect(waitingState([linked, said])).toBe("waiting");
		expect(waitingState([theirs])).toBeNull();
	});
});

describe("lastLine", () => {
	const last = { mine: true, question: null, community: null, at: at(21, 9) };
	it("is the words on one line", () => {
		expect(lastLine({ ...last, body: "See you\nat 2" })).toBe("See you at 2");
	});
	it("says what a message with no words sent", () => {
		expect(lastLine({ ...last, body: "", home: true })).toBe("Sent a home");
		expect(lastLine({ ...last, body: "", community: "Windward" })).toBe(
			"Sent a community",
		);
	});
});

describe("theyWrote", () => {
	const note = (mine: boolean): ThreadItem => ({
		kind: "note",
		id: "n",
		mine,
		body: "Too far from work",
		name: "Ashbury",
		at: at(21, 9),
	});
	it("is a message or a note of the other side's", () => {
		expect(theyWrote([])).toBe(false);
		expect(theyWrote([message("a", at(21, 9)), note(true)])).toBe(false);
		expect(
			theyWrote([
				message("a", at(21, 9)),
				message("b", at(21, 9), null, false),
			]),
		).toBe(true);
		expect(theyWrote([note(false)])).toBe(true);
	});
});

describe("firstName", () => {
	it("takes the first word", () => {
		expect(firstName("Vivian Xue")).toBe("Vivian");
		expect(firstName("  Emily ")).toBe("Emily");
	});
});
