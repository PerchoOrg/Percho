/**
 * The parts of Atlanta, as broadly as people name them (phase765).
 *
 * "Which area are you looking at?" listed four cities for a day, and the
 * owner found that too fine a choice to open on (2026-12-07: 「哪个城市太具体
 * 了。你可以说大的范围 比如north atlanta之类的」). So someone who lives here is
 * asked a part of the metro instead, and a place is in one by:
 *
 *   · the highway its own card names — the metro's parts ARE its highways:
 *     GA-400 runs north, I-85 northeast, I-75 and I-575 northwest;
 *   · failing that (a city's film, a place on the Perimeter), the bearing
 *     from downtown to its point, the north taken wide to the east because
 *     GA-400 leans that way (Johns Creek and Cumming are "north");
 *   · inside the Perimeter's reach, "intown"; too far out to be Atlanta at
 *     all, nothing.
 *
 * Pure: a place's highway and point in, a region out.
 *
 * In the shared package since phase1095: Search's Where offers these parts
 * (owner, 2026-12-21: 「where可以」, on `/demos/search-saved-v3`), and the
 * server answers a search by them as the phone does.
 *
 * The highway names the part only for a place north of downtown — every
 * part a highway stands for is a northern one. Sable Chase, in South Fulton
 * below the airport, reaches I-85 at its southern end and was "Northeast
 * Atlanta" by its highway alone.
 */
import type { ItemFeatures } from "./recommend";

export type Region =
	| "intown"
	| "north"
	| "northeast"
	| "east"
	| "south"
	| "west"
	| "northwest";

/** As a button says them. */
export const REGION_LABEL: Readonly<Record<Region, string>> = {
	intown: "Intown Atlanta",
	north: "North Atlanta",
	northeast: "Northeast Atlanta",
	east: "East of Atlanta",
	south: "South of Atlanta",
	west: "West of Atlanta",
	northwest: "Northwest Atlanta",
};

/** The metro area they are the parts of, by the slug of its page. */
export const ATLANTA_AREA = "greater-atlanta-ga";

export function isRegion(v: string): v is Region {
	return v in REGION_LABEL;
}

const DOWNTOWN = { lat: 33.749, lng: -84.388 };
/** Within this of downtown is intown, whichever way. */
const INTOWN_MILES = 7;
/** Past this it is not Atlanta: Fripp Island is 244 miles out. */
const METRO_MILES = 75;

/** The part of the metro each highway trunk runs through (`corridorOf`). */
const BY_HIGHWAY: Readonly<Record<string, Region>> = {
	"GA-400": "north",
	"I-85": "northeast",
	"I-575": "northwest",
	"I-75": "northwest",
};

/**
 * By compass, clockwise from north, each up to its bearing. North runs from
 * 340° to 30°: the last entry wraps round to it.
 */
const BY_BEARING: readonly [number, Region][] = [
	[30, "north"],
	[80, "northeast"],
	[125, "east"],
	[235, "south"],
	[290, "west"],
	[340, "northwest"],
	[360, "north"],
];

export function regionOf(
	f: Pick<ItemFeatures, "corridor" | "point">,
): Region | undefined {
	if (f.point !== undefined) {
		const north = (f.point.lat - DOWNTOWN.lat) * 69;
		const east =
			(f.point.lng - DOWNTOWN.lng) *
			69 *
			Math.cos((DOWNTOWN.lat * Math.PI) / 180);
		const miles = Math.hypot(north, east);
		if (miles > METRO_MILES) return undefined;
		if (miles <= INTOWN_MILES) return "intown";
		const highway =
			f.corridor === undefined || north <= 0
				? undefined
				: BY_HIGHWAY[f.corridor];
		if (highway !== undefined) return highway;
		const bearing = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
		return BY_BEARING.find(([to]) => bearing < to)?.[1];
	}
	return f.corridor === undefined ? undefined : BY_HIGHWAY[f.corridor];
}
