/**
 * The month of owning the typical home in each place, side by side
 * (phase1550). PURE. The sum is the calculator's of the place's own page
 * (`lib/community/payment.ts`) and what goes into it is that page's too, so
 * the lane and the page say one figure — the loan in it: the screen had "a
 * month to hold, before the mortgage", the figure the owner took off the page
 * on 2026-12-30 (「这个没道理啊 … 他最终要花多少钱 … mortgage 在内」).
 *
 * What is put down and the rate are the buyer's, one of each for every lane.
 */
import { type Payment, payment } from "../community/payment";
import { ends } from "./rows";

/** What a place's own page fills its calculator with. */
export interface PayPlace {
	priceUsd: number;
	taxRate: number;
	hoaMonthlyUsd: number;
}

export interface PayLane extends Payment {
	/** What is put down, in dollars. */
	downUsd: number;
}

/** Two months this near are one. */
const CLEAR_USD = 100;

export function payLanes(
	places: readonly (PayPlace | undefined)[],
	buyer: { downPct: number; ratePct: number },
): { lanes: (PayLane | null)[]; best: number | null } {
	const lanes = places.map((p): PayLane | null =>
		p
			? {
					...payment({ ...p, ...buyer }),
					downUsd: (p.priceUsd * buyer.downPct) / 100,
				}
			: null,
	);
	return {
		lanes,
		best: ends(
			lanes.map((l) => l?.totalUsd),
			() => CLEAR_USD,
		).lo,
	};
}
