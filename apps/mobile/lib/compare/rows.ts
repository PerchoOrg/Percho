/**
 * What a side-by-side is made of, whatever stands side by side — communities,
 * cities, metro areas (phase1553). PURE: `lib/community/compare-rows.ts`,
 * `lib/city/compare-rows.ts` and `lib/area/compare-rows.ts` fill these rows
 * and `components/compare/CompareTabs.tsx` draws them.
 *
 * The three are one screen (owner, 2026-12-30: 「类似community层面的compare 现在
 * 设计一下area和city的compare」, and of the drawing, `/demos/compare-v9`:
 * 「按照你建议的」). A place is a lane, named once in a row that stays pinned. A
 * measure is a row: each lane's figure and a bar as long as the figure is
 * large. The one worth having is marked when it is clear of the next — and
 * only where one end IS worth having: people, days of heat and reported crime
 * are figures, and no lane of theirs is marked.
 */

/** One lane of a measure. */
export interface BarCell {
	/** As printed: "$900K", "3,900", "Top 1%". */
	value: string;
	/** How much of the lane the bar fills, 0–1. */
	share: number;
	/** The one worth having, when it is clear of the next. */
	best: boolean;
	/** Under the bar, a line each: the school, and its rank. */
	notes?: string[];
	/** Where the buyer's budget falls in what sold here. */
	you?: string;
}

/** A photograph in a lane, or that the thing is there with no photograph of it. */
export interface PhotoCell {
	url?: string;
	/** What it is called there: "Big Creek Greenway". */
	name?: string;
	/** It is a club's: paid for apart from the association's fee. */
	extra?: true;
}

/** A word cell: a word, yes or no, nothing known, or "there, at a fee". */
export type WordCell =
	| string
	| boolean
	| null
	| { extra: true }
	| { name: string; sub: string };

export type CompareRow =
	| {
			kind: "bars";
			label: string;
			/** What the figures count, said once under the label: "sq ft". */
			unit?: string;
			cells: (BarCell | null)[];
	  }
	/** Every place has the same: said once. */
	| { kind: "same"; label: string; unit?: string; value: string }
	/** Words, or yes and no. */
	| { kind: "words"; label: string; unit?: string; cells: WordCell[] }
	/** One kind of place, a photograph a lane; null: it has none. */
	| { kind: "photos"; label: string; cells: (PhotoCell | null)[] };

export interface CompareSection<W extends string = string> {
	title: string;
	/** Beside the title: "in Georgia". */
	aside?: string;
	rows: CompareRow[];
	/** Where the section's first row is a drive to, and what else it could be to. */
	drive?: { to: W; places: readonly { key: W; label: string }[] };
}

/**
 * The lowest and the highest of a row, each only when clear of the next by
 * `gap(next)`. Two places with a figure at least: one figure leads nothing.
 */
export function ends(
	values: readonly (number | undefined)[],
	gap: (next: number) => number,
): { lo: number | null; hi: number | null } {
	const known = values
		.map((v, i) => ({ v, i }))
		.filter((x): x is { v: number; i: number } => x.v !== undefined)
		.sort((a, b) => a.v - b.v);
	const [first, second] = known;
	const last = known[known.length - 1];
	const before = known[known.length - 2];
	if (!first || !second || !last || !before) return { lo: null, hi: null };
	return {
		lo: second.v - first.v >= gap(second.v) ? first.i : null,
		hi: last.v - before.v >= gap(last.v) ? last.i : null,
	};
}

export interface BarsInput {
	label: string;
	unit?: string;
	values: readonly (number | undefined)[];
	show: (v: number) => string;
	/** The end worth having, and how clear of the next it must be. Absent: neither is. */
	best?: { end: "lo" | "hi"; gap: (next: number) => number };
	/** The bar, 0–1, where a figure is not a length of its own: a year, a rank. */
	share?: (v: number) => number;
	notes?: (i: number) => string[] | undefined;
	you?: (i: number) => string | undefined;
	/** Fewest lanes that must have the figure for the row to be drawn. */
	need?: number;
}

/** A row of figures with their bars; null where too few places have one. */
export function bars(input: BarsInput): CompareRow | null {
	const { label, unit, values, show, best, need = 1 } = input;
	const known = values.filter((v): v is number => v !== undefined);
	if (known.length < need) return null;
	const top = Math.max(0, ...known);
	const stands = best ? ends(values, best.gap)[best.end] : null;
	const cells = values.map((v, i): BarCell | null => {
		if (v === undefined) return null;
		const notes = input.notes?.(i);
		const you = input.you?.(i);
		return {
			value: show(v),
			share: input.share ? input.share(v) : top > 0 ? Math.max(0, v) / top : 0,
			best: stands === i,
			...(notes && notes.length > 0 ? { notes } : {}),
			...(you ? { you } : {}),
		};
	});
	return collapse({ kind: "bars", label, ...(unit ? { unit } : {}), cells });
}

/** A row every place answers the same is said once. */
export function collapse(row: CompareRow): CompareRow {
	const same = (value: string): CompareRow => ({
		kind: "same",
		label: row.label,
		...("unit" in row && row.unit ? { unit: row.unit } : {}),
		value,
	});
	if (row.kind === "bars" && row.cells.length > 1) {
		const [first] = row.cells;
		return first &&
			row.cells.every(
				(c) => c !== null && c.value === first.value && !c.notes && !c.you,
			)
			? same(first.value)
			: row;
	}
	if (row.kind === "words" && row.cells.length > 1) {
		const [first] = row.cells;
		return typeof first === "string" && row.cells.every((c) => c === first)
			? same(first)
			: row;
	}
	return row;
}

export const kept = (rows: readonly (CompareRow | null)[]): CompareRow[] =>
	rows.filter((r): r is CompareRow => r !== null);

export const whole = (n: number): string =>
	Math.round(n).toLocaleString("en-US");

/** "+14%", "−3%": how much more or fewer. */
export const change = (n: number): string =>
	`${n < 0 ? "−" : "+"}${Math.abs(n)}%`;
