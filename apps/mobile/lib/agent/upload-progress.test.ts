import { describe, expect, it } from "vitest";
import { overall, pool, rehome } from "./upload-progress";

describe("overall", () => {
	it("is the share of all bytes sent", () => {
		expect(overall([100, 300], [100, 100])).toBe(0.5);
	});
	it("never counts a file for more than its size", () => {
		expect(overall([100, 100], [250, 0])).toBe(0.5);
	});
	it("is 0 when nothing has a size", () => {
		expect(overall([], [])).toBe(0);
		expect(overall([0, 0], [5, 5])).toBe(0);
	});
});

describe("pool", () => {
	it("runs every index, never more than the limit at once", async () => {
		let running = 0;
		let most = 0;
		const seen: number[] = [];
		await pool(5, 2, async (i) => {
			running++;
			most = Math.max(most, running);
			await new Promise((r) => setTimeout(r, 5));
			seen.push(i);
			running--;
		});
		expect(most).toBe(2);
		expect(seen.sort()).toEqual([0, 1, 2, 3, 4]);
	});
	it("does nothing for an empty batch", async () => {
		let ran = false;
		await pool(0, 2, async () => {
			ran = true;
		});
		expect(ran).toBe(false);
	});
});

describe("rehome", () => {
	const now =
		"file:///var/mobile/Containers/Data/Application/NEW/Library/Caches/";
	it("moves a caches file under the present caches folder", () => {
		expect(
			rehome(
				"file:///var/mobile/Containers/Data/Application/OLD/Library/Caches/ImagePicker/a.jpg",
				now,
			),
		).toBe(`${now}ImagePicker/a.jpg`);
	});
	it("is null for a file outside the caches, or with no folder to move to", () => {
		expect(rehome("file:///private/var/tmp/a.mov", now)).toBeNull();
		expect(rehome("file:///x/Library/Caches/a.jpg", null)).toBeNull();
	});
});
