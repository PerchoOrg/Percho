import type { CommunityProfile } from "@percho/shared/community-profile";
import { describe, expect, it } from "vitest";
import {
	type CompareRow,
	type RowCommunity,
	budgetFit,
	communitySection,
	ends,
	factSource,
	factsOf,
	homesSection,
	monthOf,
	monthSection,
	tradeoffSections,
	workFor,
} from "./compare-rows";

/** A profile with only what the screen reads. */
function place(
	name: string,
	p: {
		mid: number;
		lo?: number;
		hi?: number;
		sqft: number;
		lot: number;
		built: number;
		dues: number;
		rush: number;
		groceries?: [string, number];
		hospital: number;
		shares: [number, number, number];
		district: string;
		amenities: CommunityProfile["homeFacts"] extends infer F
			? F extends { amenities: infer A }
				? A
				: never
			: never;
		kinds?: ("house" | "townhome" | "condo")[];
		features?: ("mainBedroom" | "basement" | "garage3")[];
		taxRate?: number;
	},
): RowCommunity {
	const span = (mid: number) => ({ lo: mid, mid, hi: mid });
	const profile = {
		asOf: "2026-12-23",
		verdict: { good: [], watch: [] },
		sources: [{ name: "x" }],
		priceRange: {
			lo: p.lo ?? p.mid,
			mid: p.mid,
			hi: p.hi ?? p.mid,
			basis: "sold",
			count: 20,
		},
		homeFacts: {
			sales: 20,
			since: "2024-12",
			kinds: p.kinds ?? ["house"],
			built: span(p.built),
			sqft: span(p.sqft),
			lotAcres: span(p.lot),
			beds: { lo: 3, mid: 4, hi: 5 },
			duesMonthly: p.dues,
			amenities: p.amenities,
			features: p.features ?? [],
		},
		commute: {
			asOf: "2026-12-21",
			to: {
				perimeter: { offPeak: p.rush - 15, rush: p.rush },
				downtown: { offPeak: 50, rush: 70 },
			},
		},
		...(p.groceries
			? {
					nearest: [
						{ kind: "groceries", name: p.groceries[0], miles: p.groceries[1] },
					],
				}
			: {}),
		safety: {
			rows: [
				{
					label: "Hospital",
					name: "Emory Johns Creek Hospital",
					note: `${p.hospital} mi`,
				},
				{ label: "Flood zone", name: "Minimal flood hazard", note: "Zone X" },
			],
		},
		ranks: {
			rows: (["Elementary", "Middle", "High"] as const).map((label, i) => ({
				group: "Schools",
				label,
				note: `${name} ${label}`,
				rank: `#${p.shares[i]}`,
				of: "of 100 in GA",
				percentile: 100 - (p.shares[i] ?? 0),
			})),
		},
		schoolDistrict: p.district,
		homeValue: {
			area: "x",
			display: "$1",
			change: "",
			headline: "",
			baseline: "",
			series: [],
			holding: {
				display: "≈ $1",
				basis: "",
				rows: [
					{
						label: "Property tax",
						usd: 1,
						note: `est. ${p.taxRate ?? 1.02}%`,
					},
					{ label: "Electricity", usd: 150 },
					{ label: "HOA dues", usd: 69 },
					{ label: "Water", usd: 54 },
					{ label: "Trash", usd: 30 },
				],
			},
		},
	} as unknown as CommunityProfile;
	return { name, profile };
}

const windward = place("Windward", {
	mid: 900_000,
	lo: 694_500,
	hi: 1_900_000,
	sqft: 3878,
	lot: 0.41,
	built: 1996,
	dues: 81,
	rush: 46,
	groceries: ["Trader Joe's", 1.4],
	hospital: 4.2,
	shares: [1, 2, 7],
	district: "Fulton County",
	amenities: ["pool", "tennis", "playground", "lake", "trails"],
	features: ["mainBedroom", "basement"],
});
const bridges = place("Three Bridges", {
	mid: 503_000,
	lo: 450_000,
	hi: 750_000,
	sqft: 2354,
	lot: 0.08,
	built: 2013,
	dues: 236,
	rush: 69,
	groceries: ["Kroger", 0.3],
	hospital: 5.8,
	shares: [1, 2, 7],
	district: "Gwinnett County",
	amenities: ["pool", "clubhouse", "tennis", "playground", "gated", "trails"],
	kinds: ["townhome", "house"],
	taxRate: 0.98,
});
const hillbrooke = place("Hillbrooke", {
	mid: 690_000,
	lo: 610_000,
	hi: 750_000,
	sqft: 2501,
	lot: 0.29,
	built: 1990,
	dues: 117,
	rush: 54,
	groceries: ["Publix Super Market at Abbotts Village at Ocee", 0.7],
	hospital: 1.4,
	shares: [5, 3, 4],
	district: "Fulton County",
	amenities: ["pool", "tennis", "playground"],
});
const three = [windward, bridges, hillbrooke];

const rowOf = (rows: readonly CompareRow[], label: string) =>
	rows.find((r) => r.label === label);
const bests = (row: CompareRow | undefined) =>
	row?.kind === "bars" ? row.cells.map((c) => c?.best ?? false) : [];
const values = (row: CompareRow | undefined) =>
	row?.kind === "bars" ? row.cells.map((c) => c?.value ?? null) : [];

describe("ends", () => {
	it("names an end only when it is clear of the next", () => {
		expect(ends([81, 236, 117], () => 50)).toEqual({ lo: null, hi: 1 });
		expect(ends([46, 69, 54], () => 8)).toEqual({ lo: 0, hi: 1 });
		expect(ends([5, undefined], () => 1)).toEqual({ lo: null, hi: null });
	});
});

describe("tradeoffSections", () => {
	const sections = tradeoffSections(three, "perimeter");
	const [homes, convenience, schools] = sections;

	it("is three parts, in order", () => {
		expect(sections.map((s) => s.title)).toEqual([
			"Homes",
			"Convenience",
			"Schools",
		]);
		expect(convenience?.work).toBe("perimeter");
	});

	it("prints a community's own median, and marks the lowest", () => {
		const price = rowOf(homes?.rows ?? [], "Price");
		expect(values(price)).toEqual(["$900K", "$503K", "$690K"]);
		expect(bests(price)).toEqual([false, true, false]);
	});

	it("marks the largest home and lot, the newest year, and no HOA fee 36 dollars apart", () => {
		expect(bests(rowOf(homes?.rows ?? [], "Home size"))).toEqual([
			true,
			false,
			false,
		]);
		expect(bests(rowOf(homes?.rows ?? [], "Lot"))).toEqual([
			true,
			false,
			false,
		]);
		expect(bests(rowOf(homes?.rows ?? [], "Built"))).toEqual([
			false,
			true,
			false,
		]);
		const dues = rowOf(homes?.rows ?? [], "HOA fee");
		expect(values(dues)).toEqual(["$80", "$235", "$115"]);
		expect(bests(dues)).toEqual([false, false, false]);
	});

	it("draws a bar as long as the figure is large", () => {
		const size = rowOf(homes?.rows ?? [], "Home size");
		expect(size?.kind === "bars" && size.cells[0]?.share).toBe(1);
		expect(
			size?.kind === "bars" && Math.round((size.cells[1]?.share ?? 0) * 100),
		).toBe(61);
	});

	it("names the drive's place of work in the row's unit", () => {
		const drive = rowOf(convenience?.rows ?? [], "Rush drive");
		expect(drive?.unit).toBe("min to Perimeter");
		expect(values(drive)).toEqual(["46", "69", "54"]);
		expect(bests(drive)).toEqual([true, false, false]);
		const yours = tradeoffSections(three, "perimeter", { work: "perimeter" });
		expect(yours[1]?.rows[0]?.label).toBe("Your drive");
	});

	it("names the nearest grocery by its short name, and the hospital when it is a mile nearer", () => {
		const groceries = rowOf(convenience?.rows ?? [], "Groceries");
		expect(
			groceries?.kind === "bars" && groceries.cells.map((c) => c?.note),
		).toEqual(["Trader Joe's", "Kroger", "Publix"]);
		// 0.3 against 0.7: under half a mile, so none is named.
		expect(bests(groceries)).toEqual([false, false, false]);
		expect(bests(rowOf(convenience?.rows ?? [], "Hospital"))).toEqual([
			false,
			false,
			true,
		]);
		// No place has a park on file: no row.
		expect(rowOf(convenience?.rows ?? [], "A park")).toBeUndefined();
	});

	it("prints schools as their standing and districts as words", () => {
		const elementary = rowOf(schools?.rows ?? [], "Elementary");
		expect(values(elementary)).toEqual(["Top 1%", "Top 1%", "Top 5%"]);
		expect(bests(elementary)).toEqual([false, false, false]);
		const district = rowOf(schools?.rows ?? [], "District");
		expect(district?.kind === "words" && district.cells).toEqual([
			"Fulton County",
			"Gwinnett County",
			"Fulton County",
		]);
	});

	it("says once what every place shares", () => {
		const two = tradeoffSections([windward, hillbrooke], "perimeter");
		expect(rowOf(two[2]?.rows ?? [], "District")).toEqual({
			kind: "same",
			label: "District",
			value: "Fulton County",
		});
	});

	it("says where the buyer's budget falls in what sold", () => {
		const [withBudget] = tradeoffSections(three, "perimeter", {
			budget: { min: 650_000, max: 850_000 },
		});
		const price = rowOf(withBudget?.rows ?? [], "Price");
		expect(price?.kind === "bars" && price.cells.map((c) => c?.you)).toEqual([
			"Yours: the lower end",
			"Yours: the upper end",
			"Yours: the typical home",
		]);
	});

	it("leaves out a part no place has a figure for", () => {
		expect(
			tradeoffSections([{ name: "A" }, { name: "B" }], "perimeter"),
		).toEqual([]);
	});
});

describe("budgetFit", () => {
	const range = {
		lo: 450_000,
		mid: 503_000,
		hi: 750_000,
		basis: "sold" as const,
		count: 27,
	};
	it("reads an open end as open", () => {
		expect(budgetFit(range, { min: null, max: 400_000 })).toBe(
			"below what sells",
		);
		expect(budgetFit(range, { min: 800_000, max: null })).toBe(
			"above what sells",
		);
		expect(budgetFit(range, { min: null, max: 900_000 })).toBe("any home");
		expect(budgetFit(range, { min: null, max: null })).toBeNull();
		expect(budgetFit(undefined, { min: 1, max: 2 })).toBeNull();
	});
});

describe("workFor", () => {
	it("is the buyer's place of work, else the one the places differ on most", () => {
		expect(workFor(three, { work: "airport" })).toBe("airport");
		expect(workFor(three)).toBe("perimeter");
	});
});

describe("communitySection", () => {
	it("says what all share once, then a row a thing some have", () => {
		const section = communitySection(three);
		expect(section?.shared).toEqual(["Pool", "Tennis", "Playground"]);
		expect(section?.rows).toEqual([
			{ kind: "words", label: "Clubhouse", cells: [false, true, false] },
			{ kind: "words", label: "Gate", cells: [false, true, false] },
			{ kind: "words", label: "Lake", cells: [true, false, false] },
			{ kind: "words", label: "Trails", cells: [true, true, false] },
		]);
		expect(communitySection([{ name: "A" }])).toBeNull();
	});
});

describe("homesSection", () => {
	it("holds what the first tab does not: type, bedrooms, what most homes have", () => {
		const rows = homesSection(three);
		expect(rows.map((r) => r.label)).toEqual([
			"Type",
			"Bedrooms",
			"Main-level bedroom",
			"Basement",
		]);
		expect(rowOf(rows, "Type")).toEqual({
			kind: "words",
			label: "Type",
			cells: ["Houses", "Townhomes, Houses", "Houses"],
		});
		expect(rowOf(rows, "Bedrooms")).toEqual({
			kind: "same",
			label: "Bedrooms",
			value: "3 – 5",
		});
		expect(rowOf(rows, "Basement")).toEqual({
			kind: "words",
			label: "Basement",
			unit: "most homes",
			cells: [true, false, false],
		});
	});
});

describe("monthOf", () => {
	it("works every place on one basis: its own median, its HOA fee, the county's utilities", () => {
		expect(monthOf(windward.profile)).toEqual({
			tax: 765,
			hoa: 81,
			utilities: 234,
			total: 1080,
		});
		expect(monthOf(bridges.profile)).toEqual({
			tax: 411,
			hoa: 236,
			utilities: 234,
			total: 881,
		});
		expect(monthOf(undefined)).toBeUndefined();
	});

	it("names the lowest month only when it is fifty dollars clear", () => {
		expect(monthSection(three)?.best).toBe(1);
		expect(monthSection([windward, windward])?.best).toBeNull();
		expect(monthSection([{ name: "A" }])).toBeNull();
	});
});

describe("facts", () => {
	it("is two empty lists where none are on file", () => {
		expect(factsOf(undefined)).toEqual({ good: [], watch: [] });
	});
	it("prints a page's host, and Percho's research for the rest", () => {
		expect(factSource("https://www.windwardhomesga.com/lake")).toBe(
			"windwardhomesga.com",
		);
		expect(factSource("material")).toBe("Percho research");
	});
});
