import { describe, expect, it } from "vitest";
import { changesLine, inProgress, stageLine } from "./film-recut";

describe("changesLine", () => {
	it("says what a re-cut would do", () => {
		expect(changesLine({ deleted: 2, reframed: 3 })).toBe(
			"2 to remove, 3 to re-frame",
		);
		expect(changesLine({ deleted: 1, reframed: 0 })).toBe("1 to remove");
		expect(changesLine({ deleted: 0, reframed: 4 })).toBe("4 to re-frame");
	});

	it("adds how many proposals he has not ruled on", () => {
		expect(changesLine({ deleted: 0, reframed: 2, proposals: 12 })).toBe(
			"2 to re-frame · 12 not reviewed",
		);
	});

	it("says where the review stands when no change is waiting", () => {
		expect(changesLine({ deleted: 0, reframed: 0, proposals: 5 })).toBe(
			"5 photos to review",
		);
		expect(changesLine({ deleted: 0, reframed: 0, proposals: 1 })).toBe(
			"1 photo to review",
		);
		expect(changesLine({ deleted: 0, reframed: 0 })).toBe(
			"All photos reviewed",
		);
	});
});

describe("stageLine", () => {
	it("names each stage of a re-cut", () => {
		expect(stageLine("rendering")).toBe("1 of 3 · Rendering shots");
		expect(stageLine("queued")).toBe("2 of 3 · Waiting to assemble");
		expect(stageLine("assembling")).toBe("3 of 3 · Assembling video");
		expect(stageLine("failed")).toBe("Re-cut failed.");
		expect(stageLine("done")).toMatch(/^Done\./);
	});
	it("says nothing when no re-cut was asked for", () => {
		expect(stageLine("idle")).toBeNull();
	});
	it("counts only the three working stages as in progress", () => {
		expect(
			["rendering", "queued", "assembling"].every((s) =>
				inProgress(s as "queued"),
			),
		).toBe(true);
		expect(
			inProgress("done") || inProgress("failed") || inProgress("idle"),
		).toBe(false);
	});
});
