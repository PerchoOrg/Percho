import { describe, expect, it } from "vitest";
import {
	type ShelfEntry,
	buildShelves,
	buildTiles,
	shelfCountLine,
	shelfListingIds,
} from "./shelves";

const home = (id: string, place?: string): ShelfEntry => ({
	id,
	kind: "listing",
	...(place ? { place } : {}),
	title: "$624,000 · 4 bd",
	sub: "312 Founders Way",
	href: `/listing/${id}`,
});
const hood = (id: string, place: string): ShelfEntry => ({
	id,
	kind: "community",
	place,
	title: "Ashley Crossing",
	sub: `${place}, GA · Forsyth County`,
	href: `/community/${id}`,
});
const area = (id: string, place: string, areaKey?: string): ShelfEntry => ({
	id,
	kind: "area",
	place,
	placeLine: "Woodstock, GA · Cherokee County",
	...(areaKey ? { areaKey } : {}),
});

describe("buildShelves", () => {
	it("groups by place, in order of each place's earliest save", () => {
		const { shelves } = buildShelves([
			home("h1", "Woodstock"),
			home("h2", "Marietta"),
			home("h3", "Woodstock"),
		]);
		expect(shelves.map((s) => s.place)).toEqual(["Woodstock", "Marietta"]);
		// h3 joins the shelf h1 opened rather than starting a third.
		expect(shelves[0]?.cards.map((c) => c.id)).toEqual(["h1", "h3"]);
	});

	it("turns a saved area into the shelf header rather than a card", () => {
		const { shelves } = buildShelves([
			area("area-woodstock", "Woodstock", "cherokee"),
			home("h1", "Woodstock"),
		]);
		expect(shelves).toHaveLength(1);
		expect(shelves[0]?.area).toEqual({
			id: "area-woodstock",
			areaKey: "cherokee",
		});
		// The area contributes NO card — it is the header.
		expect(shelves[0]?.cards.map((c) => c.id)).toEqual(["h1"]);
	});

	it("opens a shelf for a place saved only as an area", () => {
		const { shelves } = buildShelves([area("area-dallas", "Dallas")]);
		expect(shelves[0]?.place).toBe("Dallas");
		expect(shelves[0]?.cards).toEqual([]);
		// No lens figures outside the covered metro — no key, and that is fine.
		expect(shelves[0]?.area?.areaKey).toBeUndefined();
	});

	it("holds back a save whose place has not resolved yet", () => {
		const { shelves, unplaced } = buildShelves([
			home("h1", "Woodstock"),
			home("h2"),
		]);
		expect(shelves).toHaveLength(1);
		expect(unplaced.map((e) => e.id)).toEqual(["h2"]);
	});

	it("treats a placed entry with no card face as unplaced, not as a blank card", () => {
		// A 404'd listing: the store still holds the id, the row has no title.
		const { shelves, unplaced } = buildShelves([
			{ id: "gone", kind: "listing", place: "Woodstock" },
		]);
		expect(shelves[0]?.cards).toEqual([]);
		expect(unplaced.map((e) => e.id)).toEqual(["gone"]);
	});
});

describe("shelfCountLine", () => {
	it("pluralises each kind and omits the one that is absent", () => {
		const { shelves } = buildShelves([
			home("h1", "Woodstock"),
			home("h2", "Woodstock"),
			hood("c1", "Woodstock"),
		]);
		expect(shelfCountLine(shelves[0] as never)).toBe("2 homes · 1 community");
		const only = buildShelves([hood("c1", "Marietta")]).shelves[0];
		expect(shelfCountLine(only as never)).toBe("1 community");
	});

	it("is empty for a shelf that is only its header", () => {
		const { shelves } = buildShelves([area("area-dallas", "Dallas")]);
		expect(shelfCountLine(shelves[0] as never)).toBe("");
	});
});

describe("shelfListingIds", () => {
	it("returns the homes only, in shelf order", () => {
		const { shelves } = buildShelves([
			home("h1", "Woodstock"),
			hood("c1", "Woodstock"),
			home("h2", "Woodstock"),
		]);
		expect(shelfListingIds(shelves[0] as never)).toEqual(["h1", "h2"]);
	});
});

describe("buildTiles", () => {
	it("makes a tile of every resolved save, an area included, in saved order", () => {
		const tiles = buildTiles([
			{ ...hood("c1", "Cumming"), fact: "Schools Top 12%" },
			{
				...area("area-city:alpharetta", "Alpharetta", "fulton"),
				href: "/city/alpharetta",
			},
			home("h1", "Cumming"),
		]);
		expect(tiles.map((t) => [t.kind, t.title, t.sub])).toEqual([
			["community", "Ashley Crossing", "Cumming, GA · Forsyth County"],
			["area", "Alpharetta", "Woodstock, GA · Cherokee County"],
			["listing", "$624,000 · 4 bd", "Cumming"],
		]);
		expect(tiles[0]?.fact).toBe("Schools Top 12%");
		expect(tiles[1]?.href).toBe("/city/alpharetta");
	});

	it("gives the grid the finder's line: where, then the price", () => {
		const tiles = buildTiles([
			{ ...hood("c1", "Cumming"), fact: "$685K · A+ school grade" },
			{ ...area("area-city:alpharetta", "Alpharetta", "fulton"), fact: "A" },
			home("h1", "Cumming"),
		]);
		expect(tiles.map((t) => [t.where, t.price])).toEqual([
			["Cumming", "$685K"],
			["Cherokee County", undefined],
			["Cumming", undefined],
		]);
	});

	it("prints a community's price range over its card's figure", () => {
		const [tile] = buildTiles([
			{
				...hood("c1", "Cumming"),
				fact: "$685K · A+ school grade",
				priceRange: "$450K – $900K",
			},
		]);
		expect(tile?.price).toBe("$450K – $900K");
	});

	it("leaves out a save that has not resolved", () => {
		expect(buildTiles([home("h1"), { id: "c9", kind: "community" }])).toEqual(
			[],
		);
	});
});
