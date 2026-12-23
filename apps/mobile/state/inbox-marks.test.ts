import { beforeEach, describe, expect, it } from "vitest";
import { useInboxMarks } from "./inbox-marks";

const marks = () => useInboxMarks.getState();

beforeEach(() =>
	useInboxMarks.setState({
		userId: null,
		archived: {},
		unread: {},
		deleted: {},
		seenHomes: [],
	}),
);

describe("setSeenHomes", () => {
	it("keeps the homes there are now and leaves the other marks alone", () => {
		marks().setArchived("u1", "c:1", true);
		marks().setUnread("u1", "c:2", true);
		marks().setSeenHomes("u1", ["h1", "h2"]);
		// h1 was sent; h3 listed.
		marks().setSeenHomes("u1", ["h2", "h3"]);
		expect(marks().seenHomes).toEqual(["h2", "h3"]);
		expect(Object.keys(marks().archived)).toEqual(["c:1"]);
		expect(marks().unread).toEqual({ "c:2": true });
	});

	it("is kept by the other marks, and changes nothing when nothing changed", () => {
		marks().setSeenHomes("u1", ["h1"]);
		const before = marks().seenHomes;
		marks().setSeenHomes("u1", ["h1"]);
		marks().setArchived("u1", "c:1", true);
		marks().setUnread("u1", "c:2", true);
		marks().setDeleted("u1", "c:3");
		expect(marks().seenHomes).toBe(before);
	});

	it("is never another account's", () => {
		marks().setSeenHomes("u1", ["h1"]);
		marks().setUnread("u2", "c:2", true);
		expect(marks().seenHomes).toEqual([]);
	});
});
