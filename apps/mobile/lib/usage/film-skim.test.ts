import { describe, expect, it } from "vitest";
import { noteReached, noteSkim, takeReached, takeSkim } from "./film-skim";

describe("film skim counts", () => {
	it("counts each thing by the film, and leaves out what did not happen", () => {
		noteSkim("a", "turns");
		noteSkim("a", "turns");
		noteSkim("a", "drags");
		noteSkim("b", "holds");
		expect(takeSkim("a")).toEqual({ turns: 2, drags: 1 });
		expect(takeSkim("b")).toEqual({ holds: 1 });
	});

	it("forgets a film's counts once taken", () => {
		noteSkim("a", "backs");
		expect(takeSkim("a")).toEqual({ backs: 1 });
		expect(takeSkim("a")).toEqual({});
	});

	it("has nothing for a film nothing was done to", () => {
		expect(takeSkim("never")).toEqual({});
	});
});

describe("the furthest place a turn took a film", () => {
	it("is the furthest of them, and is forgotten once taken", () => {
		noteReached("a", 0.4);
		noteReached("a", 0.7);
		noteReached("a", 0.2);
		expect(takeReached("a")).toBe(0.7);
		expect(takeReached("a")).toBe(0);
	});
});
