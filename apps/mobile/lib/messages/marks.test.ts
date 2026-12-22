import { describe, expect, it } from "vitest";
import { byArchive, isArchived } from "./marks";

describe("isArchived", () => {
	it("holds until the row moves again", () => {
		const at = "2026-12-22T10:00:00Z";
		expect(isArchived(undefined, at)).toBe(false);
		expect(isArchived("2026-12-22T11:00:00Z", at)).toBe(true);
		expect(isArchived("2026-12-22T10:00:00Z", at)).toBe(true);
		// A message came after it was archived.
		expect(isArchived("2026-12-22T09:00:00Z", at)).toBe(false);
	});
});

describe("byArchive", () => {
	const rows = [
		{ mark: "c:1", at: "2026-12-22T10:00:00Z" },
		{ mark: "c:2", at: "2026-12-21T10:00:00Z" },
		{ mark: "a:9", at: "2026-12-20T10:00:00Z" },
	];

	it("keeps the order on both sides", () => {
		const out = byArchive(rows, {
			"c:1": "2026-12-22T12:00:00Z",
			"a:9": "2026-12-22T12:00:00Z",
		});
		expect(out.shown.map((r) => r.mark)).toEqual(["c:2"]);
		expect(out.archived.map((r) => r.mark)).toEqual(["c:1", "a:9"]);
	});

	it("brings a row back that moved after its mark", () => {
		const out = byArchive(rows, { "c:1": "2026-12-22T09:00:00Z" });
		expect(out.shown).toHaveLength(3);
		expect(out.archived).toEqual([]);
	});
});
