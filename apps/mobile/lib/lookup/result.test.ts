import { describe, expect, it } from "vitest";
import type { PickTile } from "../agent/api";
import type { LookupResult } from "./api";
import {
	isInWords,
	lookupImage,
	lookupRowLines,
	lookupView,
	sendMessage,
	tileLines,
} from "./result";

const tile = (
	id: string,
	name: string,
	kind: "community" | "city" = "community",
): PickTile => ({
	kind,
	id,
	slug: id,
	name,
	place: "Johns Creek, GA",
	cover: "",
	price: "$667K",
	facts: ["A+ schools", "10 min to GA-400"],
	homes: 0,
	homesAll: 0,
});

const base: LookupResult = {
	q: "850 lake medlock",
	fromLink: false,
	address: {
		line: "850 Lake Medlock Dr",
		place: "Alpharetta, GA 30022",
		lat: 34,
		lng: -84,
	},
	community: null,
	card: null,
	home: null,
	homesHere: 0,
	nearby: [
		{ ...tile("hillbrooke", "Hillbrooke"), miles: 1.2 },
		{ ...tile("bellmoore", "Bellmoore Park"), miles: 2.7 },
		{ ...tile("windward", "Windward"), miles: 3 },
	],
	city: tile("city:alpharetta-ga", "Alpharetta", "city"),
};

describe("lookupView", () => {
	it("says nothing was found when there is no house", () => {
		expect(lookupView({ ...base, address: null })).toEqual({ kind: "missing" });
	});

	it("shows a filmed community's own card", () => {
		const card = tile("medlock-bridge", "Medlock Bridge");
		const r = {
			...base,
			community: {
				id: "medlock-bridge",
				slug: "medlock-bridge",
				name: "Medlock Bridge",
				city: "Johns Creek",
				state: "GA",
				filmed: true,
			},
			card,
		};
		expect(lookupView(r)).toEqual({ kind: "filmed", card });
	});

	it("stands the nearest filmed communities in for one without a film", () => {
		const r = {
			...base,
			community: {
				id: "seven-oaks",
				slug: "seven-oaks",
				name: "Seven Oaks",
				city: "Alpharetta",
				state: "GA",
				filmed: false,
			},
		};
		const v = lookupView(r);
		expect(v.kind).toBe("standIn");
		if (v.kind !== "standIn") return;
		expect(v.name).toBe("Seven Oaks");
		expect(v.lead?.name).toBe("Hillbrooke");
		expect(v.rest.map((t) => t.name)).toEqual(["Bellmoore Park", "Windward"]);
	});

	it("leads with the city's film for a home in no community", () => {
		const v = lookupView(base);
		if (v.kind !== "standIn") throw new Error(v.kind);
		expect(v.name).toBeNull();
		expect(v.lead?.name).toBe("Alpharetta");
		expect(v.rest.map((t) => t.name)).toEqual(["Hillbrooke", "Bellmoore Park"]);
	});
});

describe("words", () => {
	it("says where the home is", () => {
		expect(isInWords(base)).toBe("isn’t in a community we know");
		expect(
			isInWords({
				...base,
				community: {
					id: "s",
					slug: "s",
					name: "Seven Oaks",
					city: "Alpharetta",
					state: "GA",
					filmed: false,
				},
			}),
		).toBe("is in Seven Oaks");
	});

	it("says it of the house when the house is shown above", () => {
		const forSale = {
			key: "k",
			mls: "7860747",
			status: "Active",
			address: "850 Lake Medlock Drive",
			place: "Alpharetta, GA 30022",
			price: 750000,
			beds: 5,
			baths: 4,
			sqft: 4426,
			office: "Keller Williams",
			photos: [],
		};
		expect(isInWords({ ...base, forSale })).toBe(
			"It isn’t in a community we know",
		);
		expect(
			isInWords({
				...base,
				forSale,
				community: {
					id: "m",
					slug: "m",
					name: "Medlock Bridge",
					city: "Johns Creek",
					state: "GA",
					filmed: true,
				},
			}),
		).toBe("It’s in Medlock Bridge");
	});

	it("writes a stand-in's distance before its place", () => {
		expect(tileLines({ ...tile("h", "Hillbrooke"), miles: 1.2 })).toEqual({
			name: "Hillbrooke",
			where: "1.2 mi away · Johns Creek, GA",
			price: "$667K",
			figures: ["A+ schools", "10 min to GA-400"],
		});
		expect(tileLines(tile("c", "Alpharetta", "city")).where).toBe(
			"City · Johns Creek, GA",
		);
	});

	it("drafts the message by what is sent", () => {
		const mb = tile("medlock-bridge", "Medlock Bridge");
		const inIt = {
			...base,
			community: {
				id: "medlock-bridge",
				slug: "medlock-bridge",
				name: "Medlock Bridge",
				city: "Johns Creek",
				state: "GA",
				filmed: true,
			},
		};
		expect(sendMessage(inIt, mb)).toBe(
			"That one is in Medlock Bridge. Here’s the neighborhood, and what else is for sale there.",
		);
		const so = {
			...base,
			community: {
				...inIt.community,
				id: "so",
				name: "Seven Oaks",
				filmed: false,
			},
		};
		expect(sendMessage(so, tile("h", "Hillbrooke"))).toBe(
			"That one is in Seven Oaks. Here’s Hillbrooke nearby, which has a tour.",
		);
		expect(sendMessage(base, tile("c", "Milton", "city"))).toBe(
			"That one is in Milton. Here’s a look at the city.",
		);
	});
});

describe("the Search row", () => {
	const home = {
		key: "k",
		mls: "7860747",
		status: "Active",
		address: "850 Lake Medlock Drive",
		place: "Alpharetta, GA 30022",
		price: 750000,
		beds: 5,
		baths: 4,
		sqft: 4426,
		office: "Keller Williams",
		photos: ["https://cdn/a.jpg"],
	};
	const inMb = {
		...base,
		community: {
			id: "m",
			slug: "m",
			name: "Medlock Bridge",
			city: "Johns Creek",
			state: "GA",
			filmed: true,
		},
	};

	it("shows the house for sale with its community", () => {
		const lines = lookupRowLines({ ...inMb, forSale: home });
		expect(lines.name).toBe("850 Lake Medlock Drive");
		expect(lines.where).toBe("In Medlock Bridge · Alpharetta, GA 30022");
		expect(lines.price).toBe("$750,000");
		expect(lines.figures.length).toBe(3);
		expect(lookupImage({ ...inMb, forSale: home })).toBe("https://cdn/a.jpg");
	});

	it("shows the address when the house is not for sale", () => {
		expect(lookupRowLines(inMb)).toEqual({
			name: "850 Lake Medlock Dr",
			where: "In Medlock Bridge · Alpharetta, GA 30022",
			figures: [],
		});
		expect(lookupImage(base)).toBeUndefined();
	});
});
