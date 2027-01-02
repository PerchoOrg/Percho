import { describe, expect, it } from "vitest";
import { noteSkim, takeSkim } from "./film-skim";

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
