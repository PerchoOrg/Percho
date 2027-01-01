import { describe, expect, it } from "vitest";
import {
	LINK,
	clientsToGoOnWith,
	listsToDrop,
	listsToLeave,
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
		expect(
			listsToDrop({ clients: ["Lily", "Mei"], lists, sent: [], unsure: [] }),
		).toEqual(["Daniel"]);
		expect(
			listsToDrop({ clients: ["Lily", "Daniel"], lists, sent: [], unsure: [] }),
		).toEqual([]);
	});

	it("are all of them when one became several, or several one", () => {
		expect(
			listsToDrop({ clients: ["Lily"], lists, sent: [], unsure: [] }),
		).toHaveLength(3);
		expect(
			listsToDrop({
				clients: ["Lily", "Mei"],
				lists: { Lily: "a" },
				sent: [],
				unsure: [],
			}),
		).toEqual(["Lily"]);
		expect(
			listsToDrop({
				clients: ["Lily", "Mei"],
				lists: {},
				sent: [],
				unsure: [],
			}),
		).toEqual([]);
	});

	it("are never one that was sent", () => {
		expect(
			listsToDrop({ clients: ["Lily"], lists, sent: ["Daniel"], unsure: [] }),
		).toEqual([]);
	});

	it("are never one whose link may be out", () => {
		expect(
			listsToDrop({
				clients: ["Lily", "Mei"],
				lists: { Lily: "a" },
				sent: [],
				unsure: ["Lily"],
			}),
		).toEqual([]);
		// The one link of several, with one of them taken out since.
		expect(
			listsToDrop({ clients: ["Lily"], lists, sent: [], unsure: [LINK] }),
		).toEqual(["Daniel"]);
	});

	it("leave the link when it is now for anyone", () => {
		expect(listsToDrop({ clients: [], lists, sent: [], unsure: [] })).toEqual([
			"Lily",
			"Daniel",
		]);
	});
});

describe("a list made for one, of a draft now for several", () => {
	const d = {
		clients: ["Lily", "Mei"],
		lists: { Lily: "a" } as Record<string, string>,
		sent: [],
		unsure: ["Lily"],
	};

	it("is left to its client, who gets another under the link", () => {
		expect(listsToLeave(d)).toEqual(["Lily"]);
	});

	it("is none where the link is made, or for one client alone", () => {
		expect(
			listsToLeave({ ...d, lists: { Lily: "a", Mei: "b", [LINK]: "c" } }),
		).toEqual([]);
		expect(listsToLeave({ ...d, clients: ["Lily"] })).toEqual([]);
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
