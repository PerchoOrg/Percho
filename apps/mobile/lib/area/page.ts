/**
 * A metro area's page, shaped for drawing (phase1461). PURE.
 *
 * The page is a city's page (owner 2026-12-29: 「explore页面需要整体和city
 * community保持一致」): one block of Facts, then tiles of one figure and one
 * line, each opening a sheet. `areaTiles` says which tiles an area has and
 * what each sheet holds; the body only draws them.
 *
 * Four tiles since phase1470, and no fact in any sheet. Schools and Life were
 * tiles that counted facts ("4 facts") for want of a figure, and every sheet
 * ended in its topic's facts — all of them already behind the Facts block's
 * "All" (owner 2026-12-29: 「注意不要为了加方块而加」, 「已经有facts all 不要
 * 重复信息」). A sheet now opens what the Facts do not hold: the figure one
 * step finer (`AreaDetailDTO.detail`).
 */
import type { AreaDetailDTO, AreaFact, AreaPart } from "@percho/shared/area";
import { usdShort } from "@percho/shared/money";

type Figure = AreaDetailDTO["figures"][number];
type Area = Pick<AreaDetailDTO, "figures" | "parts" | "detail">;

/** Facts as the Facts block and its sheet take them (`PlaceFacts`). */
export interface AreaFacts {
	good: AreaFact[];
	watch: AreaFact[];
}

export const AREA_TILE_KEYS = ["where", "cost", "commute", "weather"] as const;
export type AreaTileKey = (typeof AREA_TILE_KEYS)[number];

/** A figure by county: a caption, the rows as they are printed, who says them. */
export interface AreaRows {
	caption: string;
	rows: { name: string; value: string }[];
	source: string;
}

/** The twelve months as a table's rows, as they are printed. */
export interface AreaMonths {
	rows: { month: string; high: string; low: string; wetDays: string }[];
	source: string;
}

export interface AreaTile {
	key: AreaTileKey;
	label: string;
	figure: string;
	line?: string;
	/**
	 * What the tile's sheet holds, in the order it is drawn: the parts, the
	 * tile's figures, then the figure one step finer — by county, or by month.
	 */
	sheet: {
		parts: AreaPart[];
		figures: Figure[];
		rows?: AreaRows;
		months?: AreaMonths;
	};
}

/** Who says the figures, each named once, in the figures' order. */
export function figureSources(figures: readonly Figure[]): string[] {
	const out: string[] = [];
	for (const f of figures) {
		const source = f.source.trim();
		if (source && !out.includes(source)) out.push(source);
	}
	return out;
}

/** Every fact of the area, for the one Facts block at the head of the page. */
export function allFacts(groups: AreaDetailDTO["facts"]): AreaFacts {
	return {
		good: groups.flatMap((g) => g.good),
		watch: groups.flatMap((g) => g.watch),
	};
}

/** The months' short names, January first — the dictionary's own (`lang-words/dates.ts`). */
const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** "1 county" / "8 counties": the face of a tile whose figure did not come. */
const counties = (n: number) => (n === 1 ? "1 county" : `${n} counties`);

/**
 * The page's tiles, in order: where to live, cost, commute, weather. Each is
 * ONE figure and one line, as a city's (`cityTiles`).
 *
 * The four figures are told apart by their label, as the server writes them
 * (`apps/web/lib/cities/area-figures.ts`): the DTO gives them no key. A tile
 * is there when its figure is; its sheet holds the figure with its source,
 * and the detail behind it when that came. A tile whose figure did not come
 * but whose detail did still opens it, and says on its face how much there
 * is. A tile with neither is not in the list — and none counts facts.
 */
export function areaTiles(d: Area): AreaTile[] {
	const figures = d.figures ?? [];
	const parts = d.parts ?? [];
	const cell = (label: string) => figures.find((f) => f.label === label);
	const price = cell("median price");
	const commute = cell("avg commute");
	const hot = cell("days at 90°F");
	const wet = cell("wet days a year");

	const byPrice = d.detail?.priceByCounty;
	const priceRows: AreaRows | undefined =
		byPrice && byPrice.rows.length > 0
			? {
					caption: "By county",
					rows: byPrice.rows.map((r) => ({
						name: r.name,
						value: usdShort(r.value),
					})),
					source: byPrice.source,
				}
			: undefined;
	const byCommute = d.detail?.commuteByCounty;
	const commuteRows: AreaRows | undefined =
		byCommute && byCommute.rows.length > 0
			? {
					caption: "By county",
					rows: byCommute.rows.map((r) => ({
						name: r.name,
						value: `${Math.round(r.minutes)} min`,
					})),
					source: byCommute.source,
				}
			: undefined;
	const byMonth = d.detail?.months;
	const months: AreaMonths | undefined =
		byMonth && byMonth.rows.length > 0
			? {
					rows: byMonth.rows.flatMap((r) => {
						const month = MONTHS[r.month - 1];
						return month
							? [
									{
										month,
										high: `${Math.round(r.high)}°`,
										low: `${Math.round(r.low)}°`,
										wetDays: String(Math.round(r.wetDays)),
									},
								]
							: [];
					}),
					source: byMonth.source,
				}
			: undefined;

	type Face = { figure: string; line?: string };
	const all: [AreaTileKey, string, Face | null, AreaTile["sheet"]][] = [
		[
			"where",
			"Where to live",
			parts.length > 0
				? {
						figure: parts.length === 1 ? "1 part" : `${parts.length} parts`,
						line: parts
							.slice(0, 2)
							.map((p) => p.name)
							.join(" · "),
					}
				: null,
			{ parts, figures: [] },
		],
		[
			"cost",
			"Cost",
			price
				? { figure: price.value, line: price.label }
				: priceRows
					? { figure: counties(priceRows.rows.length), line: "median price" }
					: null,
			{
				parts: [],
				figures: price ? [price] : [],
				...(priceRows ? { rows: priceRows } : {}),
			},
		],
		[
			"commute",
			"Commute",
			commute
				? { figure: commute.value, line: commute.label }
				: commuteRows
					? { figure: counties(commuteRows.rows.length), line: "avg commute" }
					: null,
			{
				parts: [],
				figures: commute ? [commute] : [],
				...(commuteRows ? { rows: commuteRows } : {}),
			},
		],
		[
			"weather",
			"Weather",
			hot
				? {
						figure: `${hot.value} days`,
						line: [
							"at 90°F",
							...(wet ? [`${wet.value} ${wet.label}`] : []),
						].join(" · "),
					}
				: wet
					? // The wet days alone: the cell as its card prints it.
						{ figure: wet.value, line: wet.label }
					: months
						? { figure: "12 months", line: "By month" }
						: null,
			{
				parts: [],
				figures: [hot, wet].flatMap((f) => (f ? [f] : [])),
				...(months ? { months } : {}),
			},
		],
	];
	return all.flatMap(([key, label, face, sheet]) =>
		face ? [{ key, label, ...face, sheet }] : [],
	);
}

/**
 * The slugs of the area's cities that have a page on Percho, in the parts'
 * order, each once — what "Browse cities" deals (`areaCities`,
 * `lib/feed/place-deck.ts`).
 */
export function areaCitySlugs(parts: readonly AreaPart[]): string[] {
	const out: string[] = [];
	for (const p of parts) {
		for (const c of p.cities) {
			if (c.slug && !out.includes(c.slug)) out.push(c.slug);
		}
	}
	return out;
}
