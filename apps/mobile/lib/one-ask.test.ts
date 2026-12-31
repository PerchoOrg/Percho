import { describe, expect, it, vi } from "vitest";
import { oneAsk, readsAreOld } from "./one-ask";

describe("oneAsk", () => {
	it("asks once while the answer is on its way, and again after it", async () => {
		const ask = vi.fn(async () => true);
		const load = oneAsk(ask);
		await Promise.all([load("a"), load("a"), load("a")]);
		expect(ask).toHaveBeenCalledTimes(1);
		await load("a");
		expect(ask).toHaveBeenCalledTimes(2);
	});

	it("never gives one user another's read", async () => {
		const ask = vi.fn(async () => true);
		const load = oneAsk(ask, 30_000);
		await Promise.all([load("a"), load("b"), load("b")]);
		await load("a");
		expect(ask.mock.calls).toEqual([["a"], ["b"], ["a"]]);
	});

	it("asks again after a read that threw", async () => {
		const ask = vi.fn(async (): Promise<boolean> => {
			throw new Error("down");
		});
		const load = oneAsk(ask, 30_000);
		await expect(load("a")).rejects.toThrow("down");
		await expect(load("a")).rejects.toThrow("down");
		expect(ask).toHaveBeenCalledTimes(2);
	});

	describe("within its time", () => {
		const made = (answered = true) => {
			const clock = { at: 1_000 };
			const ask = vi.fn(async () => answered);
			return { clock, ask, load: oneAsk(ask, 30_000, () => clock.at) };
		};

		it("does not read again what was just read, and reads when the time is up", async () => {
			const { clock, ask, load } = made();
			await load("a");
			clock.at += 29_999;
			await load("a");
			expect(ask).toHaveBeenCalledTimes(1);
			clock.at += 1;
			await load("a");
			expect(ask).toHaveBeenCalledTimes(2);
		});

		it("reads again after a read the server did not answer", async () => {
			const { ask, load } = made(false);
			await load("a");
			await load("a");
			expect(ask).toHaveBeenCalledTimes(2);
		});

		it("reads at once after something changed", async () => {
			const { ask, load } = made();
			await load("a");
			readsAreOld();
			await load("a");
			expect(ask).toHaveBeenCalledTimes(2);
			await load("a");
			expect(ask).toHaveBeenCalledTimes(2);
		});

		it("does not wait for, nor trust, a read asked before the change", async () => {
			const clock = { at: 1_000 };
			const answers: ((ok: boolean) => void)[] = [];
			const ask = vi.fn(
				() => new Promise<boolean>((done) => answers.push(done)),
			);
			const load = oneAsk(ask, 30_000, () => clock.at);
			const before = load("a");
			readsAreOld();
			const after = load("a");
			expect(ask).toHaveBeenCalledTimes(2);
			for (const done of answers) done(true);
			await Promise.all([before, after]);
			// The later read stands; the earlier one's answer made nothing fresh
			// that a change had made old.
			await load("a");
			expect(ask).toHaveBeenCalledTimes(2);
		});

		it("does not take an answer from before the change for a fresh one", async () => {
			const answers: ((ok: boolean) => void)[] = [];
			const ask = vi.fn(
				() => new Promise<boolean>((done) => answers.push(done)),
			);
			const load = oneAsk(ask, 30_000, () => 1_000);
			const before = load("a");
			readsAreOld();
			answers[0]?.(true);
			await before;
			void load("a");
			expect(ask).toHaveBeenCalledTimes(2);
		});
	});
});
