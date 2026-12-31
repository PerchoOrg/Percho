import { txKnown } from "@percho/shared/lang-tx";
import type { PriceTrend } from "@percho/shared/price-trend";
import { describe, expect, it } from "vitest";
import {
	EDGE,
	PLOT_H,
	cutTrend,
	linePath,
	mixShapes,
	monthAt,
	rangeFor,
	rangesOf,
	readTrend,
	trendShape,
	trendSources,
	xOf,
} from "./price-trend";

const run = (n: number, from: number, by: number) =>
	Array.from({ length: n }, (_, i) => from + i * by);

/** Through November 2026: its own sales from 2012-12, values from 2000-03. */
const windward: PriceTrend = {
	own: {
		name: "Windward",
		from: "2012-12",
		k: run(168, 365, 3),
		sold: run(168, 40, 0),
	},
	area: { name: "ZIP 30005", from: "2000-03", k: run(321, 240, 2) },
	base: { name: "Greater Atlanta", from: "2000-03", k: run(321, 150, 1) },
};
const cut = (
	source: "own" | "area",
	range: 1 | 5 | 10 | 0,
	trend: PriceTrend = windward,
) => {
	const c = cutTrend(trend, source, range);
	if (!c) throw new Error("no line");
	return c;
};
const read = (line: string | undefined) =>
	(["zh", "ko", "es", "vi"] as const).every((l) => txKnown(line ?? "", l));

describe("which lines and ranges there are", () => {
	it("puts the community's own first, and has one line for a place without", () => {
		expect(trendSources(windward).map((s) => s.label)).toEqual([
			"Sold here",
			"ZIP 30005",
		]);
		expect(trendSources({ area: windward.area })).toHaveLength(1);
	});
	it("offers a range the line is long enough for, and all of a short one", () => {
		const short = { name: "New", from: "2024-03", k: run(33, 400, 1) };
		expect(rangesOf(short)).toEqual([1, 0]);
		expect(rangeFor(short)).toBe(0);
		expect(rangesOf({ ...short, k: run(61, 400, 1) })).toEqual([1, 5, 0]);
		expect(rangeFor({ ...short, k: run(61, 400, 1) })).toBe(5);
	});
});

describe("cutTrend", () => {
	it("is the months asked for and the one they are counted from", () => {
		const c = cut("own", 5);
		expect(c.k).toHaveLength(61);
		expect(c.k[60]).toBe(365 + 167 * 3);
		expect(c.sold).toHaveLength(61);
	});
	it("puts the larger place's line over the same months, starting where the place's does", () => {
		const c = cut("own", 0);
		// December 2012 is the 154th month from March 2000.
		expect(c.base?.k[0]).toBe(150 + 153);
		expect(c.base?.k).toHaveLength(168);
		expect(c.base?.drawn[0]).toBe(c.k[0]);
	});
	it("has none where the larger place's does not go back as far", () => {
		const late: PriceTrend = {
			...windward,
			base: { name: "Greater Atlanta", from: "2015-01", k: run(143, 150, 1) },
		};
		expect(cutTrend(late, "own", 0)?.base).toBeNull();
		expect(cutTrend(late, "own", 5)?.base).not.toBeNull();
	});
	it("smooths a community's own line and leaves its ends and its figures", () => {
		const k = [500, 700, 500, 700, 500, 700, 500, 700];
		const c = cut("own", 0, { own: { name: "X", from: "2026-04", k } });
		expect(c.k).toEqual(k);
		expect(c.drawn[0]).toBe(500);
		expect(c.drawn[7]).toBe(700);
		expect(Math.abs((c.drawn[3] ?? 0) - 600)).toBeLessThan(30);
		expect(cut("area", 1).drawn).toEqual(cut("area", 1).k);
	});
	it("is nothing without the line", () => {
		expect(cutTrend({ area: windward.area }, "own", 5)).toBeNull();
	});
});

describe("readTrend", () => {
	it("says a community's own price, and only how far another's line has moved", () => {
		expect(readTrend(cut("own", 5), null)).toEqual({
			price: "$866K",
			month: "Nov 2026",
			change: "+26%",
			since: "in 5 years",
			sold: "Median of 40 homes sold",
			base: { name: "Greater Atlanta", change: "+15%" },
		});
		const values = readTrend(cut("area", 5), null);
		expect(values.price).toBeUndefined();
		expect(values.whose).toBe("ZIP 30005 home values");
		expect(values.sold).toBeUndefined();
	});
	it("says the month under the finger, its price, and the change to there", () => {
		const c = cut("area", 10);
		expect(readTrend(c, 0)).toMatchObject({
			price: "$640K",
			month: "Nov 2016",
			change: "+0%",
			since: "since 2016",
		});
		expect(readTrend(c, 1).month).toBe("Dec 2016");
		expect(readTrend(c, 2).month).toBe("Jan 2017");
	});
	it("names each stretch", () => {
		expect(readTrend(cut("area", 1), null).since).toBe("in a year");
		expect(readTrend(cut("area", 0), null).since).toBe("since 2000");
	});
	it("says a fall is one", () => {
		const down: PriceTrend = {
			area: { name: "U.S.", from: "2025-11", k: run(13, 400, -2) },
		};
		expect(readTrend(cut("area", 1, down), null).change).toBe("−6%");
	});
	it("is read in every language", () => {
		const own = readTrend(cut("own", 5), null);
		const area = readTrend(cut("area", 0), null);
		for (const line of [
			own.since,
			own.sold,
			own.month,
			area.whose,
			area.since,
			"in a year",
			"Sold here",
			"ZIP 30005",
			"Alpharetta home values",
			"U.S. home values",
			"U.S.",
			"1Y",
			"10Y",
			"All",
			"Price history",
			"Down · $180K",
			"Rate",
		]) {
			expect(read(line), line).toBe(true);
		}
	});
});

describe("the drawing", () => {
	it("stays in its box and stands each month's dot on its line", () => {
		const c = cut("own", 0);
		const s = trendShape(c);
		for (const y of [...s.own, ...(s.base ?? [])]) {
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThanOrEqual(PLOT_H);
		}
		expect(s.at[0]).toBeCloseTo(s.own[0] ?? 0, 5);
		expect(s.at[167]).toBeCloseTo(s.own[s.own.length - 1] ?? 0, 5);
		expect(linePath(s.own, 361).startsWith(`M${EDGE}.0,`)).toBe(true);
	});
	it("draws a line that does not move flat", () => {
		const flat = cut("area", 0, {
			area: { name: "X", from: "2025-01", k: run(23, 500, 0) },
		});
		expect(new Set(trendShape(flat).own).size).toBe(1);
	});
	it("turns one range into another from end to end", () => {
		const a = trendShape(cut("own", 1));
		const b = trendShape(cut("area", 10));
		expect(mixShapes(a, b, 0).own).toEqual(a.own);
		expect(mixShapes(a, b, 1).own[40]).toBeCloseTo(b.own[40] ?? 0, 6);
	});
	it("finds the month under a finger, and no further than the ends", () => {
		expect(monthAt(xOf(17, 61, 361), 61, 361)).toBe(17);
		expect(monthAt(-40, 61, 361)).toBe(0);
		expect(monthAt(900, 61, 361)).toBe(60);
	});
});
