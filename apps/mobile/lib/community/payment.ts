/**
 * The month of owning a home in a community, as its page's calculator prints
 * it (phase1540): the loan, tax and insurance, the association's dues.
 *
 * Owner, 2026-12-30, of a "monthly cost" that stopped before the mortgage:
 * 「这个没道理啊 … 他们最想看到的 … 是他最终要花多少钱 … mortgage 在内」, then
 * 「类似 Redfin、Zillow 给一个计算器的形式 … 其他部分都提供好」. So the buyer
 * sets the price, what is put down and the rate; tax, insurance and dues are
 * the community's own. Upkeep is not counted (his 「不算」): the listing
 * page's `buildCost` counts it, this does not.
 *
 * Pure. The loan is `monthly.ts`'s, the one formula the app has.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import { DEFAULT_INSURANCE_RATE, DEFAULT_TAX_RATE } from "../listing/cost";
import { computeMonthly } from "../listing/monthly";

export interface Payment {
	mortgageUsd: number;
	/** Property tax and insurance together: both follow the price. */
	taxInsuranceUsd: number;
	hoaUsd: number;
	totalUsd: number;
}

export function payment(input: {
	priceUsd: number;
	/** 0–100. */
	downPct: number;
	/** A year's rate in percent: 7.21. */
	ratePct: number;
	/** Property tax, the share of the price a year. */
	taxRate: number;
	hoaMonthlyUsd: number;
}): Payment {
	const { priceUsd, downPct, ratePct, taxRate, hoaMonthlyUsd } = input;
	const loan = computeMonthly({
		priceUsd,
		downFraction: downPct / 100,
		annualRate: ratePct / 100,
	});
	const mortgageUsd = loan.principalAndInterestUsd;
	const taxInsuranceUsd = Math.round(
		(priceUsd * (taxRate + DEFAULT_INSURANCE_RATE)) / 12,
	);
	const hoaUsd = Math.round(hoaMonthlyUsd);
	return {
		mortgageUsd,
		taxInsuranceUsd,
		hoaUsd,
		totalUsd: mortgageUsd + taxInsuranceUsd + hoaUsd,
	};
}

/**
 * The share of a home's value its county asks for a year, from the page's own
 * figures: the researched month of property tax over the newest value of the
 * same area. Without them, the listing page's flat rate.
 */
export function taxRateOf(homeValue: CommunityProfile["homeValue"]): number {
	const month = homeValue?.holding?.rows.find(
		(r) => r.label === "Property tax",
	)?.usd;
	const value = homeValue?.series[homeValue.series.length - 1]?.value;
	if (!month || !value || !(value > 0)) return DEFAULT_TAX_RATE;
	return (month * 12) / value;
}

/**
 * What is put down, as a share of the price: the box holds a percent, and a
 * figure no percent can be is the dollars themselves.
 */
export const putDown = (n: number, priceUsd: number): number =>
	n <= 100 ? n : priceUsd > 0 ? clamp((n / priceUsd) * 100, 0, 100) : 0;

/** A figure as it is typed: digits and one point. NaN-free: nothing is 0. */
export function typed(text: string): number {
	const n = Number(text.replace(/[^0-9.]/g, ""));
	return Number.isFinite(n) ? n : 0;
}

export const clamp = (n: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, n));
