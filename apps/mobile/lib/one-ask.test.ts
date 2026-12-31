import { describe, expect, it, vi } from "vitest";
import { oneAsk } from "./one-ask";

describe("oneAsk", () => {
	it("asks once while the answer is on its way, and again after it", async () => {
		const ask = vi.fn(async () => {});
		const load = oneAsk(ask);
		await Promise.all([load("a"), load("a"), load("a")]);
		expect(ask).toHaveBeenCalledTimes(1);
		await load("a");
		expect(ask).toHaveBeenCalledTimes(2);
	});

	it("never gives one user another's read", async () => {
		const ask = vi.fn(async () => {});
		const load = oneAsk(ask);
		await Promise.all([load("a"), load("b"), load("b")]);
		expect(ask.mock.calls).toEqual([["a"], ["b"]]);
	});

	it("asks again after a read that threw", async () => {
		const ask = vi.fn(async () => {
			throw new Error("down");
		});
		const load = oneAsk(ask);
		await expect(load("a")).rejects.toThrow("down");
		await expect(load("a")).rejects.toThrow("down");
		expect(ask).toHaveBeenCalledTimes(2);
	});
});
