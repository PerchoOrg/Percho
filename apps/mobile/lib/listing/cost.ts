/**
 * CostBlock breakdown (phase119, spec §3.7) — "What you'd actually pay".
 *
 * The big number is the MONTHLY all-in cost, not the list price, split into
 * the bars the reference shows: principal & interest / property tax /
 * insurance / HOA. Upkeep is not counted (owner, 2026-12-31: 「去掉维护费保持
 * 一致」, phase1598): a place's own month never did (`lib/community/payment.ts`).
 * P&I reuses `monthly.ts`'s amortisation — one formula, one more caller — and
 * HOA reuses `parseHoaMonthlyUsd` upstream.
 *
 * Tax and insurance are ESTIMATES from stated flat rates, which
 * is a deliberate departure from the old explore page's "we don't have them"
 * line: the spec asks for the full monthly picture under a disclosed
 * assumptions line ending "Not a lending offer." The rates are the
 * assumption label's to disclose — `assumptionLine` below is the only place
 * they are turned into copy, so the label can never disagree with the math.
 */
import { formatAsOf, formatRate, isRateStale } from "./assumptions";
import { computeMonthly } from "./monthly";

/** Effective property tax, fraction of price per year (metro-Atlanta typical). */
export const DEFAULT_TAX_RATE = 0.0085;
/** Homeowner's insurance, fraction of price per year. 0.35% until phase1599:
 * Georgia's published averages are $2,000–2,300 a year (owner: 「0.55」). */
export const DEFAULT_INSURANCE_RATE = 0.0055;

export interface CostInput {
	priceUsd: number;
	annualRate: number;
	downFraction: number;
	hoaMonthlyUsd?: number;
	/** The home's own tax bill for a year, when the listing gives it. */
	annualTaxUsd?: number;
}

export interface CostBreakdown {
	totalUsd: number;
	principalInterestUsd: number;
	taxUsd: number;
	insuranceUsd: number;
	/** Absent when the listing has no parseable HOA. */
	hoaUsd?: number;
}

export function buildCost(input: CostInput): CostBreakdown {
	const { priceUsd, annualRate, downFraction, hoaMonthlyUsd, annualTaxUsd } =
		input;
	const monthly = computeMonthly({
		priceUsd,
		annualRate,
		downFraction,
		annualTaxUsd: annualTaxUsd ?? priceUsd * DEFAULT_TAX_RATE,
		...(hoaMonthlyUsd !== undefined ? { hoaMonthlyUsd } : {}),
	});
	const insuranceUsd = Math.round((priceUsd * DEFAULT_INSURANCE_RATE) / 12);
	return {
		principalInterestUsd: monthly.principalAndInterestUsd,
		taxUsd: monthly.taxMonthlyUsd ?? 0,
		insuranceUsd,
		...(monthly.hoaMonthlyUsd !== undefined
			? { hoaUsd: monthly.hoaMonthlyUsd }
			: {}),
		totalUsd: monthly.totalUsd + insuranceUsd,
	};
}

/** The disclosure line. MUST name every assumption the bars were computed at. */
export function assumptionLine(input: {
	downFraction: number;
	annualRate: number;
	/** Survey week of the rate; adds a dated caveat once it is stale. */
	rateAsOf?: string;
	now?: Date;
	/** The tax bar is the home's own bill, not the default rate. */
	ownTax?: boolean;
}): string {
	const down = Math.round(input.downFraction * 100);
	const pct = (r: number) => (r * 100).toFixed(2).replace(/0$/, "");
	const rate =
		input.rateAsOf !== undefined
			? `${formatRate(input.annualRate)} 30-yr fixed (Freddie Mac, ${formatAsOf(input.rateAsOf)}${isRateStale(input.rateAsOf, input.now) ? " — may be out of date" : ""})`
			: `${formatRate(input.annualRate)} 30-yr fixed`;
	const tax = input.ownTax ? "" : ` ${pct(DEFAULT_TAX_RATE)}% property tax,`;
	return `Assumes ${down}% down, ${rate},${tax} ${pct(DEFAULT_INSURANCE_RATE)}% insurance. Not a lending offer.`;
}
