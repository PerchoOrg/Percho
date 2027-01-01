import { describe, expect, it, vi } from "vitest";
import { EMPTY_POOL } from "./generate-feed";
import { WHOLE_FRESH_MS, askWhole } from "./whole-ask";

const answer = { pool: EMPTY_POOL, done: true };
const asking = () => vi.fn(async () => answer);

describe("askWhole", () => {
	it("is one request for all who ask before it has answered, and soon after", async () => {
		const [feed, page] = [asking(), asking()];
		const both = [askWhole("a", feed, 0), askWhole("a", page, 5)];
		expect(await Promise.all(both)).toEqual([answer, answer]);
		await askWhole("a", page, WHOLE_FRESH_MS - 1);
		expect(feed).toHaveBeenCalledTimes(1);
		expect(page).not.toHaveBeenCalled();
	});

	it("asks again once it is old, and for another address", async () => {
		const again = asking();
		await askWhole("b", asking(), 0);
		await askWhole("b", again, WHOLE_FRESH_MS);
		await askWhole("c", again, WHOLE_FRESH_MS);
		expect(again).toHaveBeenCalledTimes(2);
	});

	it("does not keep a failure: the next to ask asks the server", async () => {
		const down = vi.fn(async () => {
			throw new Error("HTTP 504");
		});
		await expect(askWhole("d", down, 0)).rejects.toThrow("504");
		const up = asking();
		expect(await askWhole("d", up, 1)).toBe(answer);
		expect(up).toHaveBeenCalledTimes(1);
	});
});
