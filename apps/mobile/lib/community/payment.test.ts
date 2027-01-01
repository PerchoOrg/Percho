import { describe, expect, it } from "vitest";
import { DEFAULT_TAX_RATE } from "../listing/cost";
import { payment, putDown, taxRateOf, typed } from "./payment";

describe("payment", () => {
	const windward = {
		priceUsd: 900_000,
		downPct: 20,
		ratePct: 7.21,
		taxRate: 0.0102,
		hoaMonthlyUsd: 80,
	};

	it("is the loan, tax and insurance, and the dues — and no upkeep", () => {
		// Owner, 2026-12-30, asked whether upkeep counts: 「不算」.
		expect(payment(windward)).toEqual({
			mortgageUsd: 4892,
			taxInsuranceUsd: 1177,
			hoaUsd: 80,
			totalUsd: 6149,
		});
	});

	it("follows what the buyer changes", () => {
		const more = payment({ ...windward, downPct: 50 });
		expect(more.mortgageUsd).toBeLessThan(payment(windward).mortgageUsd);
		expect(more.taxInsuranceUsd).toBe(1177);
		expect(payment({ ...windward, ratePct: 6 }).totalUsd).toBeLessThan(6149);
		expect(payment({ ...windward, priceUsd: 1_800_000 }).taxInsuranceUsd).toBe(
			2355,
		);
	});

	it("is a number at the ends a buyer can type", () => {
		expect(payment({ ...windward, downPct: 100 }).mortgageUsd).toBe(0);
		// No interest: the price over the months.
		expect(
			payment({ ...windward, downPct: 0, ratePct: 0, taxRate: 0 }).mortgageUsd,
		).toBe(2500);
		expect(payment({ ...windward, priceUsd: 0 }).totalUsd).toBe(80);
	});
});

describe("taxRateOf", () => {
	const homeValue = {
		area: "ZIP 30005",
		display: "$747K",
		change: "+60% since 2020",
		headline: "",
		baseline: "Metro Atlanta",
		series: [
			{ year: 2020, value: 467_000, baseline: 280_000 },
			{ year: 2026, value: 747_000, baseline: 400_000 },
		],
	};

	it("is the researched month of tax over the area's newest value", () => {
		const rate = taxRateOf({
			...homeValue,
			holding: {
				display: "≈ $940",
				basis: "",
				rows: [
					{ label: "Property tax", usd: 640 },
					{ label: "Water", usd: 60 },
				],
			},
		});
		expect(rate).toBeCloseTo(0.01028, 5);
	});

	it("is the listing page's flat rate where the page has neither", () => {
		expect(taxRateOf(undefined)).toBe(DEFAULT_TAX_RATE);
		expect(taxRateOf(homeValue)).toBe(DEFAULT_TAX_RATE);
	});
});

describe("typed", () => {
	it("reads a figure as it is typed", () => {
		expect(typed("900,000")).toBe(900_000);
		expect(typed("$1,250,000")).toBe(1_250_000);
		expect(typed("7.21")).toBe(7.21);
		expect(typed("")).toBe(0);
		expect(typed("7.2.1")).toBe(0);
	});
});

describe("putDown", () => {
	it("is a percent up to 100, and dollars past it", () => {
		expect(putDown(20, 900_000)).toBe(20);
		expect(putDown(180_000, 900_000)).toBe(20);
		expect(putDown(2_000_000, 900_000)).toBe(100);
		expect(putDown(180_000, 0)).toBe(0);
	});
});
