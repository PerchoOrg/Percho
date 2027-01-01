import { describe, expect, it } from "vitest";
import { fold, matchPlaces } from "./typed";

const PLACES = [
	{ name: "Riverbend", city: "Suwanee" },
	{ name: "Suwanee Green", city: "Suwanee" },
	{ name: "St. Ives Country Club", city: "Johns Creek" },
	{ name: "Laurel Springs", city: "Suwanee" },
	{ name: "Windward", city: "Alpharetta" },
];
const names = (q: string) =>
	matchPlaces(PLACES, q, (p) => p.name).map((p) => p.name);

describe("matchPlaces", () => {
	it("finds a community by its name however it is typed", () => {
		expect(names("suwanee Green")).toEqual(["Suwanee Green"]);
		expect(names("st ives")).toEqual(["St. Ives Country Club"]);
		expect(names("WIND")).toEqual(["Windward"]);
	});

	it("puts a name that starts with the words before the places of a city that holds them", () => {
		expect(names("suwanee")).toEqual([
			"Suwanee Green",
			"Riverbend",
			"Laurel Springs",
		]);
	});

	it("finds nothing for a letter, or for words no place has", () => {
		expect(names("s")).toEqual([]);
		expect(names("lake lanier")).toEqual([]);
	});

	it("folds case, apostrophes and punctuation", () => {
		expect(fold("Ward’s Crossing")).toBe("wards crossing");
		expect(fold("  St. Ives  ")).toBe("st ives");
	});

	it("puts a city's places before a name with the letters inside a word", () => {
		const places = [
			{ name: "Hamilton Mill", city: "Mulberry" },
			{ name: "Avensong", city: "Milton" },
			{ name: "The Milton Club", city: "Alpharetta" },
		];
		expect(
			matchPlaces(places, "milton", (p) => p.name).map((p) => p.name),
		).toEqual(["The Milton Club", "Avensong", "Hamilton Mill"]);
	});
});
