import { beforeEach, describe, expect, it } from "vitest";
import { clearJsonCache, loadJson, peekJson } from "./json-cache";

const answer = (body: unknown, ok = true) =>
	Promise.resolve({
		ok,
		status: ok ? 200 : 500,
		json: () => Promise.resolve(body),
	} as Response);

describe("json cache", () => {
	beforeEach(() => clearJsonCache());

	it("reads once for callers inside the minute and gives the answer to a first draw", async () => {
		let reads = 0;
		const read = () => {
			reads += 1;
			return answer({ name: "Millcroft" });
		};
		const t = () => 1_000;
		const [a, b] = await Promise.all([
			loadJson("u", t, read),
			loadJson("u", t, read),
		]);
		expect(a).toEqual({ name: "Millcroft" });
		expect(b).toBe(a);
		expect(reads).toBe(1);
		expect(peekJson("u", t)).toEqual({ name: "Millcroft" });
	});

	it("reads again after a minute, and has nothing to draw from then", async () => {
		let reads = 0;
		const read = () => {
			reads += 1;
			return answer({ n: reads });
		};
		await loadJson("u", () => 0, read);
		expect(peekJson("u", () => 60_001)).toBeUndefined();
		expect(await loadJson("u", () => 60_001, read)).toEqual({ n: 2 });
	});

	it("forgets a failed read so the next one asks again", async () => {
		await expect(
			loadJson(
				"u",
				() => 0,
				() => answer({}, false),
			),
		).rejects.toThrow("HTTP 500");
		expect(peekJson("u", () => 0)).toBeUndefined();
		expect(
			await loadJson(
				"u",
				() => 0,
				() => answer({ ok: 1 }),
			),
		).toEqual({ ok: 1 });
	});
});
