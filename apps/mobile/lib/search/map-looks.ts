/**
 * What a place looks like on a map, whatever its level (phase1577; owner,
 * 2026-12-30: 「你在考虑下area和city 还有那些基本卡 所有的需要统一考虑」). Two
 * things are said and each in one way:
 *
 *   · its SHAPE says whether there is a video tour: a round photograph in a
 *     ring, or a small dot.
 *   · its SIZE says what it is: a metro area over a city over a community, in
 *     the mark and in the name. So does its COLOUR since phase1652 (owner,
 *     2027-01-01: 「其他地方有没有也需要变颜色的 比如地图」): the tag's.
 *
 * A film's name is in ink and one with no film's in grey, all in small letters.
 * Capitals are for a county, which is geography and takes no tap.
 *
 * `namesThatFit` reckons with these sizes and `components/search/map-marks.tsx`
 * draws by them. PURE.
 */

export interface Look {
	/** Half the mark across. */
	r: number;
	/** The box round it: what a finger has to hit. */
	pad: number;
	/** Its name's letters, and a line of them. */
	size: number;
	line: number;
	/** From the mark's edge to its name. */
	gap: number;
	/** How near the middle of it another's name may run. */
	keep: number;
}

const LOOK = {
	area: { r: 20, pad: 50, size: 16, line: 18, gap: 3, keep: 19 },
	city: { r: 16, pad: 42, size: 15, line: 17, gap: 3, keep: 15 },
	community: { r: 13, pad: 36, size: 13, line: 15, gap: 3, keep: 12 },
	basicArea: { r: 7, pad: 26, size: 13, line: 15, gap: 2, keep: 10 },
	basicCity: { r: 7, pad: 26, size: 13, line: 15, gap: 2, keep: 10 },
	basicCommunity: { r: 6, pad: 24, size: 12, line: 14, gap: 2, keep: 9 },
	/** Several places as one: how many of them have a film. */
	count: { r: 11, pad: 26, size: 13, line: 15, gap: 3, keep: 12 },
} as const satisfies Record<string, Look>;

export type LookName = keyof typeof LOOK;
export const LOOKS: Record<LookName, Look> = LOOK;
export type PlaceLook = Exclude<LookName, "count">;
export type Level = "area" | "city" | "community";

/**
 * The mark whose card is up: as much larger, in a ring this wide of its own
 * colour, on a rim of white. All of it inside the pad.
 */
export const UP = { more: 3, ring: 4, rim: 2 } as const;

const BASIC = {
	area: "basicArea",
	city: "basicCity",
	community: "basicCommunity",
} as const;

export const lookOf = (level: Level, film: boolean): PlaceLook =>
	film ? level : BASIC[level];

export const isFilm = (look: LookName): boolean =>
	look === "area" || look === "city" || look === "community";

/** Which side of its mark a name stands on. */
export type NameSide = "below" | "right" | "left" | "above";

/** The most lines a name takes: the longest live one has them all, and none is cut. */
export const NAME_LINES = 3;

/** The widest a name runs before it breaks, under or over its mark and beside it: 108 and 100 at 13 pt. */
export const nameWidth = (look: LookName, side: NameSide): number =>
	Math.round(
		LOOKS[look].size * (side === "below" || side === "above" ? 8.3 : 7.7),
	);

const FURTHER: Record<NameSide, number> = {
	below: 0,
	right: 1,
	left: 1,
	above: -1,
};
/** From the middle of a mark to its name. */
export const nameOff = (look: LookName, side: NameSide): number =>
	LOOKS[look].r + LOOKS[look].gap + FURTHER[side];

/** The room of the longest name, whatever the name: where it stands does not hang on how its letters come out. */
const nameHeight = (look: LookName): number => LOOKS[look].line * NAME_LINES;

/** How far a name runs past its mark's pad, on each side. */
export function pastPad(look: LookName, side: NameSide) {
	const half = LOOKS[look].pad / 2;
	const w = nameWidth(look, side);
	const h = nameHeight(look);
	const off = nameOff(look, side) - half;
	const upright = side === "below" || side === "above";
	const ends = Math.max(0, w / 2 - half);
	const middle = Math.max(0, h / 2 - half);
	return {
		paddingTop: side === "above" ? off + h : upright ? 0 : middle,
		paddingRight: side === "right" ? off + w : upright ? ends : 0,
		paddingBottom: side === "below" ? off + h : upright ? 0 : middle,
		paddingLeft: side === "left" ? off + w : upright ? ends : 0,
	};
}

/** The fraction of a box with that room round its pad at which the mark's middle is. */
export function anchorOf(look: LookName, side: NameSide = "below") {
	const { pad } = LOOKS[look];
	const p = pastPad(look, side);
	return {
		x: (p.paddingLeft + pad / 2) / (p.paddingLeft + pad + p.paddingRight),
		y: (p.paddingTop + pad / 2) / (p.paddingTop + pad + p.paddingBottom),
	};
}

/** Where a name's box is, from the edges of its mark's pad. */
export function nameAt(
	look: LookName,
	side: NameSide,
): {
	top?: number;
	right?: number;
	bottom?: number;
	left?: number;
	width: number;
	height: number;
} {
	const half = LOOKS[look].pad / 2;
	const width = nameWidth(look, side);
	const height = nameHeight(look);
	const edge = half + nameOff(look, side);
	const left = half - width / 2;
	const top = half - height / 2;
	switch (side) {
		case "below":
			return { top: edge, left, width, height };
		case "above":
			return { bottom: edge, left, width, height };
		case "right":
			return { left: edge, top, width, height };
		case "left":
			return { right: edge, top, width, height };
	}
}
