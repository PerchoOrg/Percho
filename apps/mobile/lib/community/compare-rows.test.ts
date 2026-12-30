import type { CommunityProfile } from "@percho/shared/community-profile";
import { describe, expect, it } from "vitest";
import type { CompareRow } from "../compare/rows";
import {
	type RowCommunity,
	budgetFit,
	communitySection,
	costsExtra,
	factSource,
	factsOf,
	homesSection,
	numberSections,
	payPlaces,
	workFor,
} from "./compare-rows";
import type { CommunityPhotoDTO } from "./detail-dto";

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
		/** What research found is paid for apart: "Windward Racket Social Club". */
		separate?: string;
		/** What the community's own photographs show. */
		shows?: string[];
		crime?: number;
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
		...(p.separate
			? { dues: { included: [], separate: [{ title: p.separate, note: "" }] } }
			: {}),
	} as unknown as CommunityProfile;
	return {
		name,
		city: p.district.replace(" County", ""),
		profile,
		photos: (p.shows ?? []).map(
			(kind): CommunityPhotoDTO => ({
				id: `${name}-${kind}`,
				url: `${name}/${kind}/full`,
				thumbUrl: `${name}/${kind}`,
				name: `${name} ${kind}`,
				distance: "0 mi",
				shows: [kind],
			}),
		),
		...(p.crime
			? {
					cityCrime: {
						rate: p.crime,
						stateRate: 339,
						usRate: 371,
						against: "Georgia",
						year: 2024,
						agency: "Police",
						source: { name: "FBI" },
					},
				}
			: {}),
	};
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
	separate: "The Racket Social Club: tennis, pickleball and a pool",
	shows: ["pool", "tennis", "lake"],
	crime: 57,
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
	shows: ["pool"],
	crime: 104,
	kinds: ["townhome", "house"],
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
const notes = (row: CompareRow | undefined) =>
	row?.kind === "bars" ? row.cells.map((c) => c?.notes) : [];
const values = (row: CompareRow | undefined) =>
	row?.kind === "bars" ? row.cells.map((c) => c?.value ?? null) : [];

describe("numberSections", () => {
	const sections = numberSections(three, "perimeter");
	const part = (title: string) =>
		sections.find((s) => s.title === title)?.rows ?? [];

	it("is five parts, in order", () => {
		expect(sections.map((s) => s.title)).toEqual([
			"Homes",
			"Getting around",
			"Convenience",
			"Schools",
			"Crime",
		]);
		expect(sections[1]?.drive?.to).toBe("perimeter");
	});

	it("prints a community's own median over what sold, and marks the lowest", () => {
		const price = rowOf(part("Homes"), "Price");
		expect(values(price)).toEqual(["$900K", "$503K", "$690K"]);
		expect(bests(price)).toEqual([false, true, false]);
		expect(notes(price)[1]).toEqual(["$450K–$750K"]);
	});

	it("says whose median it is where too few of its own homes sold", () => {
		const few = {
			name: "Few",
			profile: {
				...windward.profile,
				priceRange: undefined,
				cityPrice: { city: "Milton", mid: 800_000 },
			} as unknown as CommunityProfile,
		};
		const [homes] = numberSections([few, bridges], "perimeter");
		expect(notes(rowOf(homes?.rows ?? [], "Price"))[0]).toEqual([
			"all of Milton",
		]);
	});

	it("rounds a size and a lot as the community's page does", () => {
		expect(values(rowOf(part("Homes"), "Home size"))).toEqual([
			"3,900",
			"2,400",
			"2,500",
		]);
		expect(values(rowOf(part("Homes"), "Lot"))).toEqual(["0.4", "0.08", "0.3"]);
	});

	it("marks the largest home and lot, the newest year, and no HOA fee 36 dollars apart", () => {
		expect(bests(rowOf(part("Homes"), "Home size"))).toEqual([
			true,
			false,
			false,
		]);
		expect(bests(rowOf(part("Homes"), "Lot"))).toEqual([true, false, false]);
		expect(bests(rowOf(part("Homes"), "Built"))).toEqual([false, true, false]);
		const dues = rowOf(part("Homes"), "HOA fee");
		expect(values(dues)).toEqual(["$80", "$235", "$115"]);
		expect(bests(dues)).toEqual([false, false, false]);
	});

	it("names the drive's place of work in the row's unit, and the quiet hours under it", () => {
		const drive = rowOf(part("Getting around"), "Rush drive");
		expect(drive?.kind === "bars" && drive.unit).toBe("min to Perimeter");
		expect(values(drive)).toEqual(["46", "69", "54"]);
		expect(bests(drive)).toEqual([true, false, false]);
		expect(notes(drive)[0]).toEqual(["31 off-peak"]);
		const yours = numberSections(three, "perimeter", { work: "perimeter" });
		expect(yours[1]?.rows[0]?.label).toBe("Your drive");
	});

	it("names the nearest grocery by its short name, and the hospital when it is a mile nearer", () => {
		const groceries = rowOf(part("Convenience"), "Groceries");
		expect(notes(groceries)).toEqual([
			["Trader Joe's"],
			["Kroger"],
			["Publix"],
		]);
		// 0.3 against 0.7: under half a mile, so none is named.
		expect(bests(groceries)).toEqual([false, false, false]);
		expect(bests(rowOf(part("Convenience"), "Hospital"))).toEqual([
			false,
			false,
			true,
		]);
		// No place has a park on file: no row.
		expect(rowOf(part("Convenience"), "A park")).toBeUndefined();
	});

	it("prints schools as their standing, each with its name and rank", () => {
		const elementary = rowOf(part("Schools"), "Elementary");
		expect(values(elementary)).toEqual(["Top 1%", "Top 1%", "Top 5%"]);
		expect(bests(elementary)).toEqual([false, false, false]);
		expect(notes(elementary)[2]).toEqual(["Hillbrooke Elementary", "#5"]);
		expect(sections.find((s) => s.title === "Schools")?.aside).toBe(
			"in Georgia",
		);
		const district = rowOf(part("Schools"), "District");
		expect(district?.kind === "words" && district.cells).toEqual([
			"Fulton County",
			"Gwinnett County",
			"Fulton County",
		]);
	});

	it("states the city's crime beside the state's and the country's, and marks no lane", () => {
		const crime = sections.find((s) => s.title === "Crime");
		expect(crime?.aside).toBe("Georgia 339 · U.S. 371");
		const row = rowOf(crime?.rows ?? [], "Violent crime");
		expect(values(row)).toEqual(["57", "104", null]);
		expect(bests(row)).toEqual([false, false, false]);
		expect(notes(row)[0]).toEqual(["all of Fulton"]);
	});

	it("says once what every place shares", () => {
		const two = numberSections([windward, hillbrooke], "perimeter");
		expect(
			rowOf(two.find((s) => s.title === "Schools")?.rows ?? [], "District"),
		).toEqual({ kind: "same", label: "District", value: "Fulton County" });
	});

	it("says where the buyer's budget falls in what sold", () => {
		const [withBudget] = numberSections(three, "perimeter", {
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
		expect(numberSections([{ name: "A" }, { name: "B" }], "perimeter")).toEqual(
			[],
		);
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
	it("sets photographs of one kind side by side, then says what all share once", () => {
		const section = communitySection(three);
		// Two places have a pool photographed; Hillbrooke's is there without one,
		// and Windward's is a club's.
		expect(section?.rows[0]).toEqual({
			kind: "photos",
			label: "Pool",
			cells: [
				{ url: "Windward/pool", extra: true },
				{ url: "Three Bridges/pool" },
				{},
			],
		});
		expect(section?.shared).toEqual(["Playground"]);
		expect(rowOf(section?.rows ?? [], "Tennis")).toEqual({
			kind: "words",
			label: "Tennis",
			cells: [{ extra: true }, true, true],
		});
		expect(rowOf(section?.rows ?? [], "Gate")).toEqual({
			kind: "words",
			label: "Gate",
			cells: [false, true, false],
		});
		expect(communitySection([{ name: "A" }])).toBeNull();
	});

	it("does not call a thing extra that the fee covers too", () => {
		const dues = (included: string) =>
			({
				dues: {
					included: [{ title: included }],
					separate: [{ title: "Pool parties" }],
				},
			}) as unknown as CommunityProfile;
		expect(costsExtra(dues("Playgrounds"), "pool")).toBe(true);
		expect(costsExtra(dues("Two pools"), "pool")).toBe(false);
		expect(costsExtra(undefined, "pool")).toBe(false);
	});
});

describe("homesSection", () => {
	it("holds what the second tab does not: type, bedrooms, what most homes have", () => {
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

describe("payPlaces", () => {
	it("is what each place's own page fills its calculator with", () => {
		expect(payPlaces([bridges, { name: "A" }])).toEqual([
			expect.objectContaining({ priceUsd: 503_000, hoaMonthlyUsd: 236 }),
			undefined,
		]);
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
