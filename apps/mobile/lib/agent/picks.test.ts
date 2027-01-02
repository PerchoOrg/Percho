import { describe, expect, it } from "vitest";
import type { PickListItem } from "./api";
import {
	ago,
	answeredLine,
	communityText,
	emailUrl,
	figureParts,
	figuresLine,
	homeSpecs,
	homesButtonLabel,
	initials,
	leftOutLine,
	newHomesMessage,
	newHomesTitle,
	pickLine,
	pickName,
	pickStatus,
	pickSummary,
	pickTags,
	pickWhen,
	picksIn,
	picksInOrder,
	sendText,
} from "./picks";

const now = Date.parse("2026-12-10T22:00:00Z");
const item: PickListItem = {
	id: "p",
	code: "abc",
	url: "https://www.percho.co/p/abc",
	clientName: "Lily & Tom Chen",
	title: "Suwanee under $750K",
	communities: 5,
	liked: 2,
	passed: 1,
	notes: 1,
	watched: 3,
	openedAt: "2026-12-10T20:00:00Z",
	newHomes: 0,
	freshIds: [],
	closed: false,
	createdAt: "2026-12-09T22:00:00Z",
};

describe("ago", () => {
	it("reads minutes, hours and days", () => {
		expect(ago("2026-12-10T21:59:30Z", now)).toBe("just now");
		expect(ago("2026-12-10T21:48:00Z", now)).toBe("12 min ago");
		expect(ago("2026-12-10T20:00:00Z", now)).toBe("2 h ago");
		expect(ago("2026-12-09T22:00:00Z", now)).toBe("yesterday");
		expect(ago("2026-12-06T22:00:00Z", now)).toBe("4 days ago");
	});
});

describe("pickLine / answeredLine", () => {
	it("says how many communities and when it was opened", () => {
		expect(pickLine(item, now)).toBe("5 communities · opened 2 h ago");
		expect(pickLine({ ...item, openedAt: null, communities: 1 }, now)).toBe(
			"1 community · not opened yet",
		);
		expect(pickLine({ ...item, closed: true }, now)).toBe(
			"5 communities · closed",
		);
	});
	it("counts cities as places (phase916)", () => {
		expect(pickLine({ ...item, communities: 0, cities: 2 }, now)).toBe(
			"2 cities · opened 2 h ago",
		);
		expect(pickLine({ ...item, communities: 3, cities: 1 }, now)).toBe(
			"4 places · opened 2 h ago",
		);
	});
	it("says what the client answered, or nothing", () => {
		expect(answeredLine(item)).toBe("♥ 2 · 1 note");
		expect(answeredLine({ liked: 0, notes: 0 })).toBe("");
	});
});

describe("homeSpecs / sendText / initials", () => {
	it("writes rooms and size", () => {
		expect(homeSpecs({ beds: 4, baths: 4, sqft: 2235 })).toBe(
			"4 bd · 4 ba · 2,235 sq ft",
		);
		expect(homeSpecs({ beds: null, baths: null, sqft: null })).toBe("");
		expect(homeSpecs({ beds: 4, baths: 4, sqft: 2805 }, 2019)).toBe(
			"4 bd · 4 ba · 2,805 sq ft · built 2019",
		);
	});
	it("puts the link under the message", () => {
		expect(sendText(" Two new ones ", "u")).toBe("Two new ones\n\nu");
		expect(sendText("", "u")).toBe("u");
	});
	it("names the one community over its link", () => {
		expect(communityText("Lily", "Hillbrooke", "u")).toBe(
			"Lily, a community I’d like you to see: Hillbrooke\nu",
		);
	});
	it("takes two initials from words that start with a letter", () => {
		expect(initials("Lily & Tom Chen")).toBe("LT");
		expect(initials("marcus")).toBe("M");
	});
});

describe("picksInOrder", () => {
	it("puts new homes first, then the latest, closed lists last", () => {
		const at = (
			id: string,
			createdAt: string,
			more: Partial<PickListItem> = {},
		) => ({
			...item,
			id,
			createdAt,
			...more,
		});
		const order = picksInOrder([
			at("old", "2026-12-01T00:00:00Z"),
			at("closed", "2026-12-10T00:00:00Z", { closed: true, newHomes: 3 }),
			at("new", "2026-12-02T00:00:00Z", { newHomes: 1 }),
			at("latest", "2026-12-09T00:00:00Z"),
			at("draft", "2026-12-10T00:00:00Z", { draft: true }),
		]).map((p) => p.id);
		expect(order).toEqual(["new", "latest", "old", "draft", "closed"]);
	});
	it("keeps one client's open lists together, where the first stands (phase1124)", () => {
		const at = (
			id: string,
			clientName: string,
			day: number,
			more: Partial<PickListItem> = {},
		) => ({
			...item,
			id,
			clientName,
			createdAt: `2026-12-0${day}T00:00:00Z`,
			...more,
		});
		const order = picksInOrder([
			at("emily-1", "Emily", 1, { newHomes: 1 }),
			at("emily-2", "emily ", 2),
			at("emily-closed", "Emily", 9, { closed: true }),
			at("sarah-draft", "Sarah", 8, { draft: true }),
			at("sarah", "Sarah", 6),
			at("daniel", "Daniel", 5),
			at("kim-draft", "Kim", 7, { draft: true }),
		]).map((p) => p.id);
		expect(order).toEqual([
			"emily-1",
			"emily-2",
			"sarah",
			"sarah-draft",
			"daniel",
			"kim-draft",
			"emily-closed",
		]);
	});
});

describe("pickStatus / pickWhen", () => {
	it("is the agent's own three states: Active, Draft, Closed (phase921)", () => {
		expect(pickStatus(item)).toEqual({ label: "Active", tone: "active" });
		expect(pickStatus({ ...item, openedAt: null, newHomes: 2 })).toEqual({
			label: "Active",
			tone: "active",
		});
		expect(pickStatus({ ...item, draft: true })).toEqual({
			label: "Draft",
			tone: "draft",
		});
		expect(pickStatus({ ...item, closed: true, newHomes: 3 }).label).toBe(
			"Closed",
		);
	});
	it("says when it was opened or sent, and the notes", () => {
		expect(pickWhen(item, now)).toBe("Opened 2 h ago · 1 note");
		expect(pickWhen({ ...item, openedAt: null, notes: 0 }, now)).toBe(
			"Sent yesterday",
		);
		expect(pickWhen({ ...item, draft: true, notes: 0 }, now)).toBe(
			"Made yesterday · not sent yet",
		);
	});
});

describe("pickSummary / pickName", () => {
	it("says what the client did, in figures", () => {
		expect(pickSummary(item, now)).toBe("♥ 2 · ✕ 1 · 1 note · watched 3 of 5");
		expect(pickSummary({ ...item, maybe: 2 }, now)).toBe(
			"♥ 2 · 2 maybe · ✕ 1 · 1 note · watched 3 of 5",
		);
		expect(
			pickSummary({ ...item, liked: 0, passed: 0, notes: 0, watched: 0 }, now),
		).toBe("Opened 2 h ago · watched 0 of 5");
		expect(pickSummary({ ...item, openedAt: null }, now)).toBe(
			"Sent yesterday · not opened yet",
		);
		expect(pickSummary({ ...item, newHomes: 2 }, now)).toBe(
			"2 new homes · ♥ 2 · ✕ 1 · 1 note · watched 3 of 5",
		);
		expect(pickSummary({ ...item, draft: true }, now)).toBe(
			"Made yesterday · not sent yet",
		);
		expect(pickSummary({ ...item, closed: true }, now)).toBe(
			"Closed · sent yesterday",
		);
	});
	it("names the picks, else the title", () => {
		expect(pickName({ ...item, savedName: "Suwanee families" })).toBe(
			"Suwanee families",
		);
		expect(pickName(item)).toBe("Suwanee under $750K");
	});
	it("calls a list of one place by that place (phase1124)", () => {
		const mark = { cover: null, verdict: null, seen: false };
		const one = {
			...item,
			savedName: "Suwanee families",
			marks: [{ id: "c", name: "Old Town Suwanee", ...mark }],
		};
		expect(pickName(one)).toBe("Old Town Suwanee");
		expect(
			pickName({
				...one,
				marks: [...one.marks, { id: "d", name: "Harvest Park", ...mark }],
			}),
		).toBe("Suwanee families");
		// An older server sends no name.
		expect(pickName({ ...one, marks: [{ id: "c", ...mark }] })).toBe(
			"Suwanee families",
		);
	});
});

describe("figuresLine / picksIn", () => {
	it("puts the three figures on one line", () => {
		expect(figuresLine("$523K–$810K", ["A+ schools", "6 min to I-85"])).toBe(
			"$523K–$810K · A+ schools · 6 min to I-85",
		);
		expect(figuresLine(null, ["A+ schools"])).toBe("A+ schools");
		expect(figuresLine("$563K", ["1996 year built", "$40/mo HOA fee"])).toBe(
			"$563K · Built 1996 · $40/mo HOA",
		);
	});
	it("tags a community with every figure, the price first (phase1121)", () => {
		expect(
			pickTags({
				price: "$563K",
				facts: ["1996 year built", "$40/mo HOA fee", "Top-rated schools"],
			}),
		).toEqual([
			"$563K median price",
			"Top-rated schools",
			"Built 1996",
			"$40/mo HOA",
		]);
		expect(pickTags({ price: null, facts: [] })).toEqual([]);
	});
	it("keeps the lists in a state", () => {
		const lists = [
			item,
			{ ...item, id: "c", closed: true },
			{ ...item, id: "n", newHomes: 2 },
		];
		expect(picksIn(lists, "all")).toHaveLength(3);
		expect(picksIn(lists, "closed").map((p) => p.id)).toEqual(["c"]);
		expect(picksIn(lists, "active").map((p) => p.id)).toEqual(["p", "n"]);
		expect(
			picksIn([...lists, { ...item, id: "d", draft: true }], "draft").map(
				(p) => p.id,
			),
		).toEqual(["d"]);
	});
});

describe("emailUrl", () => {
	it("puts the title in the subject and the note above the link", () => {
		expect(
			emailUrl(
				"Lily & Tom, 4 communities",
				"Hi!",
				"https://www.percho.co/p/abc",
			),
		).toBe(
			"mailto:?subject=Lily%20%26%20Tom%2C%204%20communities&body=Hi!%0A%0Ahttps%3A%2F%2Fwww.percho.co%2Fp%2Fabc",
		);
		expect(emailUrl("T", "  ", "u")).toBe("mailto:?subject=T&body=u");
	});
});

describe("newHomesMessage", () => {
	const home = (price: number | null, beds = 4, baths = 3) => ({
		price,
		beds,
		baths,
	});
	it("in the app says where they are and asks: the cards say the rest", () => {
		expect(
			newHomesMessage("Marcus Reed", [home(523990)], ["Reunion"], false),
		).toBe("Hi Marcus, here's a new one in Reunion. Want to go see it?");
		expect(
			newHomesMessage(
				"Lily & Tom Chen",
				[home(612000), home(489000), home(null)],
				["Hillbrooke", "Windward"],
				false,
			),
		).toBe(
			"Hi Lily & Tom, here are 3 new ones in Hillbrooke and Windward. Which ones would you like to see?",
		);
	});
	it("with a link says what the one home is, and where to look", () => {
		expect(
			newHomesMessage("Marcus Reed", [home(523990)], ["Reunion"], true),
		).toBe(
			"Hi Marcus, there's a new home in Reunion: 4 bd, 3 ba, $523,990.\nIt's marked NEW on your list below. Want to go see it?",
		);
	});
	it("with a link gives several homes as a price range, named where they are", () => {
		expect(
			newHomesMessage(
				"Lily & Tom Chen",
				[home(612000), home(489000), home(null)],
				["Hillbrooke", "Windward"],
				true,
			),
		).toBe(
			"Hi Lily & Tom, there are 3 new homes in Hillbrooke and Windward, $489K to $612K.\nThey're marked NEW on your list below. Which ones would you like to see?",
		);
		expect(
			newHomesMessage("Ann", [home(5e5), home(5e5)], ["A", "B", "C"], true),
		).toBe(
			"Hi Ann, there are 2 new homes in 3 communities, $500K.\nThey're marked NEW on your list below. Which ones would you like to see?",
		);
	});
	it("leaves out what it does not know", () => {
		expect(newHomesMessage("Ann", [home(null, 0, 0)], [], true)).toBe(
			"Hi Ann, there's a new home in your communities.\nIt's marked NEW on your list below. Want to go see it?",
		);
		expect(newHomesMessage("Ann", [home(null, 0, 0)], [""], false)).toBe(
			"Hi Ann, here's a new one in your communities. Want to go see it?",
		);
	});
	it("says nothing of no homes", () => {
		expect(newHomesMessage("Ann", [], [], false)).toBe("");
	});
});

describe("newHomesTitle / leftOutLine", () => {
	it("counts the homes", () => {
		expect(newHomesTitle("Tia", 1)).toBe("New home for Tia");
		expect(newHomesTitle("Tia", 3)).toBe("3 new homes for Tia");
		expect(newHomesTitle("Tia", 0)).toBe("New homes for Tia");
	});
	it("says what comes of those not ticked", () => {
		expect(leftOutLine(1)).toBe(
			"The one you leave out won’t come up here again.",
		);
		expect(leftOutLine(3)).toBe(
			"The 3 you leave out won’t come up here again.",
		);
	});
});

describe("figureParts", () => {
	it("splits a figure from what it is", () => {
		expect(figureParts("A+ schools")).toEqual({
			value: "A+",
			label: "schools",
		});
		expect(figureParts("6 min to I-85")).toEqual({
			value: "6 min",
			label: "to I-85",
		});
		expect(figureParts("Lake")).toEqual({ value: "Lake", label: "" });
	});
});

describe("homesButtonLabel", () => {
	it("says how many are for sale, and how many of them are new", () => {
		expect(homesButtonLabel(3, 0)).toBe("3 homes for sale in your budget");
		expect(homesButtonLabel(1, 0)).toBe("1 home for sale in your budget");
		expect(homesButtonLabel(3, 2)).toBe("3 for sale in your budget · 2 new");
	});
	it("speaks of no budget where the agent named none", () => {
		expect(homesButtonLabel(1, 0, "any")).toBe("1 home for sale");
		expect(homesButtonLabel(3, 0, "any")).toBe("3 homes for sale");
		expect(homesButtonLabel(3, 2, "any")).toBe("3 for sale · 2 new");
	});
	it("says they fit on a buyer's own page", () => {
		expect(homesButtonLabel(1, 0, "fit")).toBe("1 home for sale that fits");
		expect(homesButtonLabel(5, 0, "fit")).toBe("5 homes for sale that fit");
		expect(homesButtonLabel(5, 2, "fit")).toBe("5 for sale that fit · 2 new");
	});
});
