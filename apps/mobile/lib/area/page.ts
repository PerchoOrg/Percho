/**
 * A metro area's page, shaped for drawing (phase1461). PURE.
 *
 * The page is a city's page (owner 2026-12-29: 「explore页面需要整体和city
 * community保持一致」): one block of Facts, then tiles of one figure and one
 * line, each opening a sheet. `areaTiles` says which tiles an area has and
 * what each sheet holds; the body only draws them.
 */
import type {
	AreaDetailDTO,
	AreaFact,
	AreaFactTopic,
	AreaPart,
} from "@percho/shared/area";

type Figure = AreaDetailDTO["figures"][number];
type Area = Pick<AreaDetailDTO, "figures" | "facts" | "parts">;

/** Facts as the Facts block and its sheet take them (`PlaceFacts`). */
export interface AreaFacts {
	good: AreaFact[];
	watch: AreaFact[];
}

export const AREA_TILE_KEYS = [
	"where",
	"cost",
	"commute",
	"weather",
	"schools",
	"life",
] as const;
export type AreaTileKey = (typeof AREA_TILE_KEYS)[number];

export interface AreaTile {
	key: AreaTileKey;
	label: string;
	figure: string;
	line?: string;
	/** What the tile's sheet holds, in the order it is drawn: parts, figures, facts. */
	sheet: { parts: AreaPart[]; figures: Figure[]; facts: AreaFacts };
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

/** The facts of these groups as one: the groups in their arriving order, good then trade-offs. */
function factsOf(
	groups: Area["facts"],
	topics?: readonly AreaFactTopic[],
): AreaFacts {
	const of = topics ? groups.filter((g) => topics.includes(g.topic)) : groups;
	return {
		good: of.flatMap((g) => g.good),
		watch: of.flatMap((g) => g.watch),
	};
}

/** Every fact of the area, for the one Facts block at the head of the page. */
export function allFacts(facts: Area["facts"]): AreaFacts {
	return factsOf(facts);
}

/** "4 facts" and the first of them: the face of a tile that has no figure. */
function factsFace(facts: AreaFacts): { figure: string; line?: string } | null {
	const count = facts.good.length + facts.watch.length;
	const first = facts.good[0] ?? facts.watch[0];
	if (!first) return null;
	return {
		figure: count === 1 ? "1 fact" : `${count} facts`,
		line: first.line,
	};
}

/**
 * The page's tiles, in order: where to live, cost, commute, weather, schools,
 * life. Each is ONE figure and one line, as a city's (`cityTiles`).
 *
 * The four figures are told apart by their label, as the server writes them
 * (`apps/web/lib/cities/area-figures.ts`): the DTO gives them no key. A tile
 * whose figure did not come is not lost with it while its topic has facts: it
 * counts them, as Schools and Life always do. A tile with nothing behind it
 * is not in the list.
 */
export function areaTiles(d: Area): AreaTile[] {
	const figures = d.figures ?? [];
	const groups = d.facts ?? [];
	const parts = d.parts ?? [];
	const cell = (label: string) => figures.find((f) => f.label === label);
	const price = cell("median price");
	const commute = cell("avg commute");
	const hot = cell("days at 90°F");
	const wet = cell("wet days a year");

	const where = factsOf(groups, ["sides"]);
	const cost = factsOf(groups, ["costs", "homes"]);
	const work = factsOf(groups, ["work", "getting-about"]);
	const weather = factsOf(groups, ["weather"]);

	const all: [
		AreaTileKey,
		string,
		{ figure: string; line?: string } | null,
		AreaTile["sheet"],
	][] = [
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
				: factsFace(where),
			{ parts, figures: [], facts: where },
		],
		[
			"cost",
			"Cost",
			price ? { figure: price.value, line: price.label } : factsFace(cost),
			{ parts: [], figures: price ? [price] : [], facts: cost },
		],
		[
			"commute",
			"Commute",
			commute
				? { figure: commute.value, line: commute.label }
				: factsFace(work),
			{ parts: [], figures: commute ? [commute] : [], facts: work },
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
					: factsFace(weather),
			{
				parts: [],
				figures: [hot, wet].flatMap((f) => (f ? [f] : [])),
				facts: weather,
			},
		],
		...(["schools", "life"] as const).map((topic): (typeof all)[number] => {
			const facts = factsOf(groups, [topic]);
			return [
				topic,
				topic === "schools" ? "Schools" : "Life",
				factsFace(facts),
				{ parts: [], figures: [], facts },
			];
		}),
	];
	return all.flatMap(([key, label, face, sheet]) =>
		face ? [{ key, label, ...face, sheet }] : [],
	);
}
