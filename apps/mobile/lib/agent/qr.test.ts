import { describe, expect, it } from "vitest";
import { appPathForSharedPath } from "../share/share-link";
import { agentLink, qrRuns } from "./qr";

describe("an agent's own code", () => {
	it("is a square with a finder in three corners", () => {
		const { size, runs } = qrRuns(agentLink("grace-park"));
		const dark = (row: number, column: number) =>
			runs.some(
				(r) => r.row === row && column >= r.from && column < r.from + r.length,
			);
		// A finder's top edge is seven dark squares, then a light one.
		for (const [row, from] of [
			[0, 0],
			[0, size - 7],
			[size - 7, 0],
		] as const) {
			expect([...Array(7).keys()].every((i) => dark(row, from + i))).toBe(true);
			expect(dark(row + 1, from + 1)).toBe(false);
		}
		expect(dark(0, 7)).toBe(false);
	});

	it("opens in the app as the conversation with them", () => {
		expect(appPathForSharedPath(agentLink("grace-park"))).toBe(
			"/messages/with/grace-park",
		);
	});
});
