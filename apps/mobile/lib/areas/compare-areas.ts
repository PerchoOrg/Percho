/**
 * Area compare — 2–3 candidate areas side by side, one row per dimension.
 * PURE: areas in, a row table out.
 *
 * ── Why this exists next to the lens map ───────────────────────────────────
 *
 * The map answers "where should I be looking?". This answers "which of my
 * three?", and the buyer study says that is where our users actually are:
 * asked what stage they were at, 5 of 10 were confirming specific homes and 4
 * were comparing two or three neighbourhoods. Almost nobody roams a metro.
 * A ranked list of 29 counties is the wrong shape for that question; three
 * columns is the right one.
 *
 * ── The one difference from `lib/listing/compare.ts` ───────────────────────
 *
 * That table deliberately marks no winner, because ranking whole HOMES on a
 * composite would be our opinion dressed as a fact. Here a row is a single
 * measured quantity with an agreed direction — a lower tax bill is lower for
 * everyone — so marking the best cell in a row states an arithmetic fact, not
 * a preference. What stays absent is the same thing: there is no total, no
 * score and no overall winner, because how much schools matter against cost
 * is exactly the judgement that belongs to the buyer.
 *
 * A cell with no data is `undefined` and renders as "—", never as a zero.
 *
 * The phone no longer draws this table: its screen (`/compare-areas`) and the
 * Saved tab's way into it went in phase1083 (owner, 2026-12-20: 「全部按照推荐
 * 的做」, on `/demos/app-subtraction-v1`) — saved cities are compared by
 * their own pages (`lib/city/compare-visuals.ts`). The table stays for
 * `scripts/admin/build-compare-demo.ts`, which builds its demo from it.
 */

import {
	type Area,
	LENSES,
	type Lens,
	type MetricKey,
	estimatedFromReads,
	insuranceMonthlyUsd,
	readingMetrics,
	taxMonthlyUsdFor,
} from "@percho/shared/lenses";
import {
	type PriorityKey,
	type PriorityWeights,
	orderByPriority,
} from "@percho/shared/priorities";

export interface AreaCompareCell {
	/** Formatted value, or undefined when we have no figure. */
	text?: string;
	/** True when this is the best cell in its row. Never true for a row where
	 *  fewer than two areas have a figure — "best of one" is not a comparison. */
	best: boolean;
	/** True when any input behind this figure is still an estimate. */
	estimated: boolean;
}

export interface AreaCompareRow {
	label: string;
	/** Reads under the label — what the number means, or what it assumes. */
	note?: string;
	cells: AreaCompareCell[];
	/** Which declared priority this row serves, for ordering. Undefined when
	 *  it serves none — such a row keeps its place rather than sinking. */
	priority?: PriorityKey;
}

export interface AreaCompareTable {
	headers: { key: string; name: string; state: string }[];
	rows: AreaCompareRow[];
}

/** Builds one row, marking the best cell by the row's own direction. */
function row(
	label: string,
	note: string | undefined,
	areas: readonly Area[],
	compute: (
		get: (metric: MetricKey) => number | undefined,
		area: Area,
	) => number | undefined,
	format: (v: number) => string,
	betterIsLow: boolean,
	priority: PriorityKey | undefined,
): AreaCompareRow {
	// A cell is an estimate when a metric the computation READ is one — not
	// when a declared input is. The tax row reads the state's own millage and
	// falls back to a seeded rate it never reaches; asking about declared
	// inputs put an "estimated" asterisk on sourced figures. Third occurrence
	// of that mistake, hence the shared helper.
	const computed = areas.map((a) =>
		readingMetrics(a, (get) => compute(get, a)),
	);
	const values = computed.map((c) => c.value);
	const present = values.filter((v): v is number => v !== undefined);
	const lo = Math.min(...present);
	const hi = Math.max(...present);
	// Nothing is "best" unless at least two areas have a figure AND they
	// differ. Fewer than two is not a comparison; an all-way tie (insurance,
	// which is the same assumption everywhere) would otherwise tick every cell
	// in the row, which reads as five winners rather than as "no difference".
	const best =
		present.length >= 2 && lo !== hi ? (betterIsLow ? lo : hi) : undefined;

	return {
		label,
		...(note ? { note } : {}),
		...(priority ? { priority } : {}),
		cells: areas.map((area, i) => {
			const v = values[i];
			const read = computed[i]?.read;
			return {
				...(v !== undefined ? { text: format(v) } : {}),
				best: v !== undefined && best !== undefined && v === best,
				estimated:
					v !== undefined &&
					read !== undefined &&
					estimatedFromReads(area, read),
			};
		}),
	};
}

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

/**
 * True monthly cost first, because the study named hidden carrying cost as the
 * #1 thing buyers discovered only after moving in; then schools, which is what
 * they look up first; then the lines that make the cost up, so a difference in
 * the headline can be traced rather than taken on faith.
 */
export function buildAreaCompareTable(
	areas: readonly Area[],
	/** The buyer's declared priorities. Reorders rows so the table opens on
	 *  what they said matters; it never adds, drops or reweights a figure. */
	weights?: PriorityWeights,
): AreaCompareTable {
	const trueCost = LENSES.find((l) => l.id === "true_cost") as Lens | undefined;

	const rows: AreaCompareRow[] = [
		row(
			"True cost / month",
			"tax + utilities + trash + insurance, same $500k home",
			areas,
			(get, a) => trueCost?.compute(get, a.key),
			usd,
			true,
			"cost",
		),
		row(
			"Schools",
			"district average, % proficient",
			areas,
			(get) => get("school_proficiency_pct"),
			(v) => `${Math.round(v)}%`,
			false,
			"schools",
		),
		row(
			"Property tax / year",
			"on a $500k home, homestead exemption applied",
			areas,
			// Same computation the lens uses, so the map and this table cannot
			// disagree about what a county's tax is.
			(get, a) => {
				const monthly = taxMonthlyUsdFor(a.key, get);
				return monthly === undefined ? undefined : monthly * 12;
			},
			usd,
			true,
			"cost",
		),
		row(
			"Utilities & trash / month",
			"electric · water · trash",
			areas,
			(get) => {
				const e = get("electric_monthly_usd");
				const w = get("water_monthly_usd");
				const t = get("trash_monthly_usd");
				if (e === undefined || w === undefined || t === undefined) {
					return undefined;
				}
				return e + w + t;
			},
			usd,
			true,
			"cost",
		),
		row(
			"Insurance / month",
			"same assumption everywhere — it does not vary by county",
			areas,
			() => insuranceMonthlyUsd,
			usd,
			// Identical in every column by construction, so nothing is best.
			true,
			"cost",
		),
	];

	return {
		headers: areas.map((a) => ({ key: a.key, name: a.name, state: a.state })),
		rows: weights ? orderByPriority(rows, weights, (r) => r.priority) : rows,
	};
}
