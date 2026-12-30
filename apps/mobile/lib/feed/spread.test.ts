/**
 * The hand dealt to someone who has shown nothing yet (`spread`): each item the
 * one furthest from those already dealt, without measuring all of them again
 * for every card. Measured again each time, a first feed over 836 communities
 * held the app for more than half a minute (phase1513).
 */
import { type Ranked, spread } from "@percho/shared/recommend";
import { describe, expect, it } from "vitest";

/** `n` places over 40 cities, one in seven with no price; `reads` counts the prices looked at. */
function places(n: number): { items: Ranked<number>[]; reads: () => number } {
	let reads = 0;
	let seed = 7;
	const next = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	const items = Array.from({ length: n }, (_, i) => {
		const unitId = `u${Math.floor(next() * 40)}`;
		const price = i % 7 === 0 ? undefined : 150_000 + next() * 1_850_000;
		const features = {
			unitId,
			get price() {
				reads++;
				return price;
			},
		} as unknown as Ranked<number>["features"];
		return { item: i, features, total: 0 };
	});
	return { items, reads: () => reads };
}

const gap = (a: Ranked<number>, b: Ranked<number>): number => {
	const [p, q] = [a.features.price, b.features.price];
	return (
		(a.features.unitId === b.features.unitId ? 0 : 1) +
		(p !== undefined && q !== undefined
			? Math.min(1, Math.abs(Math.log(p) - Math.log(q)))
			: 0.5)
	);
};

/** The rule as it is written: the first of those furthest from every one dealt. */
function byTheRule(items: readonly Ranked<number>[], limit: number): number[] {
	const left = [...items];
	const out: Ranked<number>[] = [];
	while (left.length > 0 && out.length < limit) {
		const far = left.map((a) => Math.min(...out.map((o) => gap(a, o))));
		out.push(...left.splice(far.indexOf(Math.max(...far)), 1));
	}
	return out.map((r) => r.item);
}

describe("spread", () => {
	it("deals the order the rule asks for, whole and in part", () => {
		const { items } = places(120);
		expect(spread(items)).toEqual(byTheRule(items, items.length));
		expect(spread(items, 9)).toEqual(byTheRule(items, 9));
	});

	it("measures each pair of a thousand places once", () => {
		const n = 1000;
		const { items, reads } = places(n);
		expect(spread(items)).toHaveLength(n);
		// Four reads at most for a pair.
		expect(reads()).toBeLessThanOrEqual(4 * ((n * (n - 1)) / 2));
	});
});
