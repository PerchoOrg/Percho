import { type FinderPlace, NO_FILTERS } from "@percho/shared/finder";
import { describe, expect, it } from "vitest";
import { foundAmong, parseFinderAnswer } from "./finder-answer";

const place = (id: string, city: string): FinderPlace => ({
	id,
	city,
	features: { id, kind: "community", tags: [] },
});
const PLACES = [
	place("a", "Suwanee"),
	place("b", "Cumming"),
	place("c", "Suwanee"),
];
const suwanee = { ...NO_FILTERS, where: ["Suwanee"] };

describe("the server's answer", () => {
	it("reads the ids and nothing else", () => {
		expect(parseFinderAnswer({ found: ["a", 3, "c"] })).toEqual(
			new Set(["a", "c"]),
		);
		expect(parseFinderAnswer({ found: [] })).toEqual(new Set());
		expect(parseFinderAnswer({ error: "catalogue_unavailable" })).toBeNull();
		expect(parseFinderAnswer(null)).toBeNull();
	});

	it("draws the server's places in the phone's order, and only those it holds", () => {
		const answered = new Set(["c", "zzz", "a"]);
		expect(
			foundAmong(PLACES, suwanee, "all", answered).map((p) => p.id),
		).toEqual(["a", "c"]);
		// The server found nothing: nothing, not the phone's own answer.
		expect(foundAmong(PLACES, suwanee, "all", new Set())).toEqual([]);
	});

	it("falls back on the phone's own reading when there is no answer", () => {
		expect(foundAmong(PLACES, suwanee, "all", null).map((p) => p.id)).toEqual([
			"a",
			"c",
		]);
	});
});
