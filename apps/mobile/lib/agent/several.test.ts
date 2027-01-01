import { describe, expect, it } from "vitest";
import {
	LINK,
	clientsToGoOnWith,
	listsToDrop,
	meantClients,
	peopleWords,
	typedClients,
} from "./several";

const known = ["Lily Chen", "Emma & Josh"];

describe("names typed with commas", () => {
	it("are clients as soon as the comma is there, and the rest stays in the box", () => {
		expect(typedClients("Daniel", [], known)).toEqual({
			clients: [],
			rest: "Daniel",
		});
		expect(typedClients("Daniel,", [], known)).toEqual({
			clients: ["Daniel"],
			rest: "",
		});
		expect(typedClients("Daniel, Me", ["Tom"], known)).toEqual({
			clients: ["Tom", "Daniel"],
			rest: "Me",
		});
	});

	it("may be pasted, in any script, and name a known client once", () => {
		expect(
			typedClients("lily chen，张岩、Emma & Josh\nTom;", ["张岩"], known),
		).toEqual({
			clients: ["张岩", "Lily Chen", "Emma & Josh", "Tom"],
			rest: "",
		});
	});

	it("say nothing when it is only a comma", () => {
		expect(typedClients(" , ", ["Tom"], known)).toEqual({
			clients: ["Tom"],
			rest: "",
		});
	});
});

describe("Continue with a name still in the box", () => {
	it("takes a new one, or a known one spelled out", () => {
		expect(clientsToGoOnWith("Daniel", ["Tom"], known)).toEqual([
			"Tom",
			"Daniel",
		]);
		expect(clientsToGoOnWith("lily chen", [], known)).toEqual(["Lily Chen"]);
		expect(clientsToGoOnWith("  ", ["Tom"], known)).toEqual(["Tom"]);
	});

	it("asks when it may be one of the known", () => {
		expect(clientsToGoOnWith("Lily", [], known)).toBeNull();
		// Chosen under that very name already: nothing to ask.
		expect(clientsToGoOnWith("Lily", ["Lily"], known)).toEqual(["Lily"]);
	});
});

describe("a first name typed for a known client", () => {
	it("is said where one alone may be meant", () => {
		expect(meantClients(["Lily", "Tom"], known)).toEqual([
			{ typed: "Lily", known: "Lily Chen" },
		]);
		expect(meantClients(["Lily"], [...known, "Lily Park"])).toEqual([]);
		expect(meantClients(["Lily", "Lily Chen"], known)).toEqual([]);
		expect(meantClients(["Lil"], known)).toEqual([]);
		expect(meantClients(["Lily"], ["Lily", "Lily Chen"])).toEqual([]);
	});
});

describe("lists a draft is no longer for", () => {
	const lists = { [LINK]: "l", Lily: "a", Daniel: "b" };
	it("are those of a client taken out", () => {
		expect(listsToDrop({ clients: ["Lily", "Mei"], lists, sent: [] })).toEqual([
			"Daniel",
		]);
		expect(
			listsToDrop({ clients: ["Lily", "Daniel"], lists, sent: [] }),
		).toEqual([]);
	});

	it("are all of them when one became several, or several one", () => {
		expect(listsToDrop({ clients: ["Lily"], lists, sent: [] })).toHaveLength(3);
		expect(
			listsToDrop({
				clients: ["Lily", "Mei"],
				lists: { Lily: "a" },
				sent: [],
			}),
		).toEqual(["Lily"]);
		expect(
			listsToDrop({ clients: ["Lily", "Mei"], lists: {}, sent: [] }),
		).toEqual([]);
	});

	it("are never one that was sent", () => {
		expect(listsToDrop({ clients: ["Lily"], lists, sent: ["Daniel"] })).toEqual(
			[],
		);
	});

	it("leave the link when it is now for anyone", () => {
		expect(listsToDrop({ clients: [], lists, sent: [] })).toEqual([
			"Lily",
			"Daniel",
		]);
	});
});

describe("several people in words", () => {
	it("names three, and counts from there", () => {
		expect(peopleWords(["Lily"])).toBe("Lily");
		expect(peopleWords(["Lily", "Daniel"])).toBe("Lily and Daniel");
		expect(peopleWords(["Lily", "Daniel", "Mei"])).toBe("Lily, Daniel and Mei");
		expect(peopleWords(["Lily", "Daniel", "Mei", "Tom", "Ana"])).toBe(
			"Lily, Daniel and 3 more",
		);
	});
});
