import type { CommunityProfile } from "@percho/shared/community-profile";
import { txKnown } from "@percho/shared/lang-tx";
import { describe, expect, it } from "vitest";
import type { CommunityPhotoDTO } from "./detail-dto";
import {
	communitySection,
	convenienceSection,
	crimeSection,
	homesSection,
	priceSection,
	routeSection,
	schoolsSection,
	smoothPath,
	sparkPoints,
	trendSource,
} from "./sections";

const base: CommunityProfile = {
	asOf: "2026-12-30",
	verdict: { good: [], watch: [] },
	sources: [],
};

const photo = (name: string, distance: string): CommunityPhotoDTO => ({
	id: name,
	url: `https://x/${name}`,
	thumbUrl: `https://x/t/${name}`,
	name,
	distance,
});

/** Every line a section writes is one the app can say in each language. */
const read = (line: string) =>
	(["zh", "ko", "es", "vi"] as const).every((lang) => txKnown(line, lang));

// Windward, as its page data stood on 2026-12-30.
const windward: CommunityProfile = {
	...base,
	priceRange: {
		lo: 694_000,
		mid: 900_000,
		hi: 1_900_000,
		basis: "sold",
		count: 132,
	},
	estimate: {
		display: "$1M",
		label: "median asking price",
		basis: "",
	},
	homeValue: {
		area: "ZIP 30005",
		display: "$747K",
		change: "+60% since 2020",
		headline: "Up 60% since 2020.",
		baseline: "Metro Atlanta",
		series: [
			{ year: 2018, value: 420_000, baseline: 250_000 },
			{ year: 2020, value: 467_000, baseline: 280_000 },
			{ year: 2023, value: 700_000, baseline: 380_000 },
			{ year: 2026, value: 747_000, baseline: 400_400 },
		],
		holding: {
			display: "≈ $940",
			basis: "",
			rows: [{ label: "Property tax", usd: 640 }],
		},
	},
	homeFacts: {
		sales: 132,
		since: "2024-12",
		kinds: ["house"],
		built: { lo: 1986, mid: 1992, hi: 2000 },
		sqft: { lo: 2600, mid: 3440, hi: 5200 },
		lotAcres: { lo: 0.3, mid: 0.42, hi: 0.8 },
		beds: { lo: 4, mid: 5, hi: 6 },
		duesMonthly: 82,
		amenities: ["pool", "tennis", "lake"],
		features: ["basement", "mainBedroom"],
	},
	dues: {
		display: "$824",
		period: "a year",
		headline: "The lake is yours. The pool is a club.",
		tile: { included: "", separate: "" },
		included: [],
		separate: [],
	},
	ranks: {
		rows: [
			{
				group: "Schools",
				label: "Elementary",
				note: "two serve it",
				rank: "#3 · #6",
				of: "of 1,220 in GA",
				percentile: 99.6,
			},
			{
				group: "Schools",
				label: "Middle",
				note: "Webb Bridge",
				rank: "#7",
				of: "of 472 in GA",
				percentile: 98.7,
			},
			{
				group: "Schools",
				label: "High",
				note: "Alpharetta HS",
				rank: "#31",
				of: "of 443 in GA",
				percentile: 93.2,
			},
			{
				group: "Homes",
				label: "Home value",
				rank: "#7",
				of: "of 146",
				percentile: 95,
			},
		],
	},
	commute: {
		asOf: "2026-12-01",
		to: {
			downtown: { offPeak: 48, rush: 69 },
			buckhead: { offPeak: 35, rush: 55 },
			perimeter: { offPeak: 28, rush: 46 },
			airport: { offPeak: 53, rush: 74 },
		},
	},
	highway: { display: "3 min", label: "to GA-400", basis: "" },
	nearest: [
		{ kind: "groceries", name: "Trader Joe's", miles: 1.4 },
		{ kind: "park", name: "Union Hill Park", miles: 0.2 },
	],
	safety: {
		rows: [
			{ label: "Hospital", name: "Emory Johns Creek Hospital", note: "4.2 mi" },
			{ label: "Flood zone", name: "Minimal flood hazard", note: "Zone X" },
		],
	},
};

describe("priceSection", () => {
	const own = {
		name: "Windward",
		from: "2026-10",
		k: [890, 899],
		sold: [62, 60],
	};
	const area = { name: "ZIP 30005", from: "2026-10", k: [745, 747] };

	it("says what homes here sold for, how that moved, and what to work a month from", () => {
		const view = priceSection(windward, { own, area });
		expect(view).toMatchObject({
			amount: "$694K – $1.9M",
			line: "What homes here sold for · asking now about $1M",
			trend: { own, area },
			calc: { priceUsd: 900_000, hoaMonthlyUsd: 82 },
		});
		expect(view?.calc?.taxRate).toBeCloseTo(0.01028, 5);
	});

	it("names whose the lines are", () => {
		expect(trendSource({ own, area })).toBe("FMLS, Zillow");
		expect(trendSource({ area })).toBe("Zillow");
	});

	it("says one sale is one sale", () => {
		const one = {
			lo: 385_000,
			mid: 385_000,
			hi: 385_000,
			basis: "sold",
			count: 1,
		} as const;
		expect(priceSection({ ...base, priceRange: one })).toMatchObject({
			amount: "$385K",
			line: "1 home sold here in two years",
		});
		expect(
			priceSection({ ...base, priceRange: one, salesOf: "Windward" })?.line,
		).toBe("1 home sold across Windward in two years");
	});

	it("says asking prices are asking prices", () => {
		const view = priceSection({
			...base,
			priceRange: {
				lo: 500_000,
				mid: 610_000,
				hi: 720_000,
				basis: "asking",
				count: 6,
			},
		});
		expect(view?.line).toBe("What homes here are asking");
		expect(view?.trend).toBeUndefined();
	});

	it("names the larger place the sales are of, where they are not its own", () => {
		const view = priceSection({
			...base,
			salesOf: "Windward",
			priceRange: {
				lo: 500_000,
				mid: 610_000,
				hi: 720_000,
				basis: "sold",
				count: 6,
			},
		});
		expect(view?.line).toBe("What homes across Windward sold for");
	});

	it("falls back to its city's middle sale, then to an estimate, each named", () => {
		const city = priceSection({
			...base,
			cityPrice: { city: "Suwanee", mid: 640_000, sales: 900 },
		});
		expect(city).toMatchObject({
			amount: "$640K",
			line: "Suwanee's median price",
			calc: { priceUsd: 640_000 },
		});
		const estimate = priceSection({
			...base,
			estimate: { display: "$1.2M", label: "est. home value", basis: "" },
		});
		expect(estimate).toEqual({ amount: "$1.2M", line: "est. home value" });
		expect(priceSection(base)).toBeNull();
	});

	it("is read in every language", () => {
		const view = priceSection(windward);
		for (const line of [
			view?.line,
			"1 home sold here in two years",
			"1 home sold across Windward in two years",
			"30-year loan, tax, insurance, HOA. Rate: Freddie Mac. Trend: FMLS, Zillow.",
			"30-year loan, tax, insurance, HOA. Rate: Freddie Mac. Trend: Zillow.",
			"30-year loan, tax, insurance. Rate: Freddie Mac. Trend: Zillow.",
			"30-year loan, tax, insurance. Rate: Freddie Mac.",
			"What homes here are asking",
			"What homes across Windward sold for",
			"What homes across St. Ives are asking",
			"across Windward",
			"Sold for $350K to $513K across Windward",
			"Suwanee's median price",
			"typical home value",
		]) {
			expect(read(line ?? "")).toBe(true);
		}
	});
});

describe("the small line", () => {
	it("is one smooth stroke through every point, inside its box", () => {
		const points = sparkPoints([420, 467, 700, 747], 92, 30);
		expect(points).toHaveLength(4);
		expect(points[0]?.[0]).toBe(0);
		expect(points[3]?.[0]).toBe(92);
		for (const [, y] of points) {
			expect(y).toBeGreaterThanOrEqual(4);
			expect(y).toBeLessThanOrEqual(30);
		}
		// The newest value is the highest on the page: the smallest y.
		expect(points[3]?.[1]).toBeLessThan(points[0]?.[1] ?? 0);
		const path = smoothPath(points);
		expect(path.startsWith("M0.0,")).toBe(true);
		expect(path.match(/C/g)).toHaveLength(3);
	});

	it("draws a flat line for values that do not move", () => {
		const ys = sparkPoints([500, 500, 500], 92, 30).map((p) => p[1]);
		expect(new Set(ys).size).toBe(1);
		expect(Number.isFinite(ys[0])).toBe(true);
	});
});

describe("homesSection", () => {
	it("says the typical home in three figures, and what most of them have", () => {
		expect(homesSection(windward.homeFacts)).toEqual({
			stats: [
				{ icon: "area", figure: "3,400", unit: "sq ft", label: "typical home" },
				{ icon: "bed", figure: "4–6", label: "bedrooms" },
				{ icon: "lot", figure: "0.4", unit: "acre", label: "typical lot" },
			],
			chips: [
				"All houses",
				"Built 1986–2000",
				"Basement",
				"Main-level bedroom",
			],
		});
	});

	it("names each kind where there is more than one, and keeps a small lot's decimals", () => {
		const view = homesSection({
			sales: 20,
			since: "2024-12",
			kinds: ["townhome", "condo"],
			built: { lo: 2019, mid: 2019, hi: 2019 },
			lotAcres: { lo: 0.02, mid: 0.03, hi: 0.05 },
			beds: { lo: 3, mid: 3, hi: 3 },
			amenities: [],
		});
		expect(view?.chips).toEqual(["Townhomes", "Condos", "Built 2019"]);
		expect(view?.stats.map((s) => s.figure)).toEqual(["3", "0.03"]);
	});

	it("is nothing without the sales to say it", () => {
		expect(homesSection(undefined)).toBeNull();
		expect(
			homesSection({ sales: 0, since: "2024-12", kinds: [], amenities: [] }),
		).toBeNull();
	});

	it("is read in every language", () => {
		const view = homesSection(windward.homeFacts);
		for (const line of [
			...(view?.chips ?? []),
			...(view?.stats ?? []).flatMap((s) => [s.label, s.unit ?? "acre"]),
			"All townhomes",
			"All condos",
			"Three-car garage",
			"Built 2019",
		]) {
			expect(read(line)).toBe(true);
		}
	});
});

describe("communitySection", () => {
	const film = [
		photo("Windward Clubhouse", "0 mi"),
		photo("Windward Entrance", "0 mi"),
		photo("Windward Clubhouse", "0 mi"),
		photo("Windward Pool", "0 mi"),
		photo("Windward Golf Course", "0 mi"),
		photo("Windward Neighborhood", "0 mi"),
		photo("Halcyon", "1.3 mi"),
	];

	it("shows the community's own places once each, and what the dues are", () => {
		expect(communitySection(windward, film, "Windward")).toEqual({
			dues: "HOA $80 a month",
			photos: [
				{ url: "https://x/t/Windward Clubhouse", label: "Clubhouse" },
				{ url: "https://x/t/Windward Pool", label: "Pool" },
				{ url: "https://x/t/Windward Golf Course", label: "Golf" },
			],
			line: "The lake is yours. The pool is a club.",
			chips: [],
		});
	});

	it("names what the association shares where research has no line, and shows no lone photo", () => {
		const { dues: _dues, ...plain } = windward;
		const view = communitySection(
			plain,
			[photo("Windward Pool", "0 mi")],
			"Windward",
		);
		expect(view?.photos).toEqual([]);
		expect(view?.chips).toEqual(["Pool", "Tennis", "Lake"]);
		for (const chip of view?.chips ?? []) expect(read(chip)).toBe(true);
		expect(read(view?.dues ?? "")).toBe(true);
	});

	it("is nothing for a place with none of it", () => {
		expect(
			communitySection(base, [photo("Halcyon", "1.3 mi")], "X"),
		).toBeNull();
	});
});

describe("schoolsSection", () => {
	it("is a ring a school: its share, its name, its level, its rank", () => {
		expect(schoolsSection(windward.ranks)).toEqual({
			state: "Georgia",
			schools: [
				{
					fill: 99,
					share: "1%",
					name: "Two schools",
					level: "Elementary",
					rank: "#3 and #6 of 1,220",
				},
				{
					fill: 98,
					share: "2%",
					name: "Webb Bridge",
					level: "Middle",
					rank: "#7 of 472",
				},
				{
					fill: 93,
					share: "7%",
					name: "Alpharetta",
					level: "High",
					rank: "#31 of 443",
				},
			],
		});
		expect(schoolsSection({ rows: [] })).toBeNull();
		expect(schoolsSection(undefined)).toBeNull();
	});

	it("is read in every language", () => {
		const view = schoolsSection(windward.ranks);
		for (const s of view?.schools ?? []) {
			expect(read(s.rank)).toBe(true);
			expect(read(s.level)).toBe(true);
		}
		expect(read("Two schools")).toBe(true);
		expect(read(`among ${view?.state} public schools`)).toBe(true);
	});
});

describe("convenienceSection", () => {
	const film = [
		photo("Windward Pool", "0 mi"),
		photo("Avalon", "2.9 mi"),
		photo("Halcyon", "1.3 mi"),
		photo("Whole Foods Market at Avalon", "2.8 mi"),
		photo("Alpharetta High School", "1.9 mi"),
		photo("Halcyon", "1.3 mi"),
	];
	const segments = [
		{ name: "Avalon", bucket: "shopping", endFraction: 0 },
		{ name: "Halcyon", bucket: "dining", endFraction: 0 },
		{
			name: "Whole Foods Market at Avalon",
			bucket: "daily_errands",
			endFraction: 0,
		},
		{ name: "Alpharetta High School", bucket: "schools", endFraction: 0 },
	];

	it("shows the places around it nearest first, each once, without the schools", () => {
		const view = convenienceSection(windward, film, segments, "Windward");
		expect(view?.from).toBe("miles from Windward");
		expect(view?.places.map((p) => [p.name, p.kind, p.miles])).toEqual([
			["Halcyon", "Dining", 1.3],
			["Whole Foods Market", "Errands", 2.8],
			["Avalon", "Shops", 2.9],
		]);
		expect(view?.line).toBe(
			"Trader Joe's is 1.4 mi away, Emory Johns Creek Hospital 4.2 mi.",
		);
	});

	it("names the nearest of each everyday kind where there is no film", () => {
		const view = convenienceSection(
			{
				...windward,
				nearest: [
					{ kind: "groceries", name: "Publix", miles: 0.8 },
					{ kind: "library", name: "Alpharetta Library", miles: 3.1 },
					{ kind: "park", name: "Webb Bridge Park", miles: 2 },
				],
			},
			[],
			undefined,
			"Windward",
		);
		expect(view?.rows?.map((r) => [r.kind, r.names])).toEqual([
			["Groceries", "Publix, 0.8 mi"],
			["Park", "Webb Bridge Park, 2 mi"],
			["Library", "Alpharetta Library, 3.1 mi"],
			["Hospital", "Emory Johns Creek Hospital, 4.2 mi"],
		]);
		expect(view?.line).toBeUndefined();
	});

	it("says here for a long name, and one place where it has one", () => {
		const view = convenienceSection(
			{ ...base, nearest: [{ kind: "groceries", name: "Publix", miles: 0.8 }] },
			[],
			undefined,
			"The Manor Golf & Country Club",
		);
		expect(view).toEqual({
			from: "miles from here",
			places: [],
			line: "Publix is 0.8 mi away.",
		});
		expect(convenienceSection(base, [], undefined, "X")).toBeNull();
	});

	it("is read in every language", () => {
		const view = convenienceSection(windward, film, segments, "Windward");
		for (const line of [
			view?.from,
			view?.line,
			"miles from here",
			"Publix is 0.8 mi away.",
			...(view?.places ?? []).map((p) => p.kind),
			"Park",
			"For kids",
			"Fitness",
			"Night out",
			"Waterfront",
			"Dogs",
			"Hospital",
		]) {
			expect(read(line ?? "")).toBe(true);
		}
	});
});

describe("routeSection", () => {
	it("is the on-ramp, then each place of work, the nearest first", () => {
		expect(routeSection(windward)).toEqual({
			stops: [
				{ icon: "road", minutes: 3, name: "GA-400" },
				{ icon: "work", name: "Perimeter", minutes: 28 },
				{ icon: "shop", name: "Buckhead", minutes: 35 },
				{ icon: "city", name: "Downtown", minutes: 48 },
				{ icon: "plane", name: "Airport", minutes: 53 },
			],
		});
	});

	it("draws what a profile has and nothing for none", () => {
		expect(
			routeSection({
				...base,
				commute: { asOf: "", to: { airport: { offPeak: 20, rush: 31 } } },
			})?.stops.map((s) => s.name),
		).toEqual(["Airport"]);
		expect(routeSection(base)).toBeNull();
	});
});

describe("crimeSection", () => {
	const alpharetta = {
		rate: 220,
		stateRate: 305,
		usRate: 330,
		against: "Georgia",
		year: 2025,
		agency: "Alpharetta Police Department",
		source: {
			name: "FBI Crime Data Explorer",
			url: "https://cde.ucr.cjis.gov/",
		},
	};

	it("says a county force's figure as that force's, never as the address's city", () => {
		const view = crimeSection(
			{
				...alpharetta,
				rate: 90,
				agency: "Forsyth County Sheriff's Office",
				level: "county",
				place: "Forsyth County",
			},
			"Suwanee",
			"Bridle Ridge",
		);
		expect(view?.scope).toBe("2025");
		expect(view?.rows[0]?.who).toBe("Forsyth County");
		expect(view?.note).toBe(
			"The area the Forsyth County Sheriff's Office serves, not Bridle Ridge alone · source: FBI",
		);
		expect(JSON.stringify(view)).not.toMatch(/Suwanee/);
		expect(read(view?.note ?? "")).toBe(true);
	});

	it("puts the city's figure beside the state's and the country's, and says whose it is", () => {
		const view = crimeSection(alpharetta, "Alpharetta", "Windward");
		expect(view?.scope).toBe("all of Alpharetta, 2025");
		expect(view?.rows.map((r) => [r.who, r.rate, r.own])).toEqual([
			["Alpharetta", 220, true],
			["Georgia", 305, false],
			["U.S.", 330, false],
		]);
		// The longest bar is the largest figure; the others are its share.
		expect(view?.rows[2]?.share).toBe(1);
		expect(view?.rows[0]?.share).toBeCloseTo(220 / 330, 5);
		expect(view?.note).toBe("Whole city, not Windward alone · source: FBI");
		expect(read(view?.scope ?? "")).toBe(true);
		expect(read(view?.note ?? "")).toBe(true);
	});

	it("is not drawn for a community whose city has no figure", () => {
		expect(crimeSection(undefined, "Cumming", "Vickery")).toBeNull();
	});
});
