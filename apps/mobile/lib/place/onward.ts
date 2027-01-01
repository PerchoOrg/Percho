/**
 * What a place opened by itself goes on to (prototype, phase1633): the deck is
 * the feed's, cut to one part of the map — cities and communities together,
 * because nobody using the app thinks in levels. Never a home: those are
 * behind a community's own button.
 *
 *   · a metro area: its cities, each with two of its communities behind it
 *   · a city: its communities
 *   · a community: its city's others, nearest first
 *
 * A city of Greater Atlanta with next to nothing in it goes on to the cities
 * around it. Anywhere else with next to nothing in it — a metro area that is
 * one photograph, Greater Seattle with its cities and no community — goes on
 * to Greater Atlanta at the first swipe (owner, 2026-12-31: 「要滑的话，就让他
 * 尽快导到亚特兰大这个区域 … 我们现在只 focus 在这个 Greater Atlanta」).
 *
 * PURE: cut from the pool the phone already holds.
 */
import { ATLANTA_AREA } from "@percho/shared/regions";
import type { CommunityCardV3, FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import type { GeoUnit } from "../feed/geo-unit";
import { milesBetween } from "../search/answer";
import { type EndOf, cityCard, freshFirst, mixed } from "./whats-next";

/** With fewer than this inside, the cities around follow. */
const ENOUGH = 3;

export function onward(
	pool: FeedPool,
	card: FeedCardV3,
	seen: ReadonlySet<string>,
): { cards: readonly FeedCardV3[]; line: string; end: EndOf } | null {
	const bySlug = new Map(pool.geoUnits.map((u) => [u.citySlug, u]));
	const citiesOf = (area: GeoUnit) =>
		(area.citySlugs ?? []).flatMap((s) => bySlug.get(s) ?? []);
	const home = pool.areas?.find((a) => a.areaSlug === ATLANTA_AREA);
	/** Greater Atlanta, from its own card on. */
	const toHome = (before: readonly FeedCardV3[]) =>
		home
			? {
					cards: [
						...before,
						cityCard(home),
						...mixed(pool, citiesOf(home), seen),
					],
					line: `Swipe to explore ${home.name}`,
					end: { kind: "area" as const, id: ATLANTA_AREA },
				}
			: null;
	if (card.kind === "area" && card.unit.areaSlug !== undefined) {
		if (card.unit.areaSlug !== ATLANTA_AREA) return toHome([]);
		return {
			cards: mixed(pool, citiesOf(card.unit), seen),
			line: `Swipe to explore ${card.unit.name}`,
			end: { kind: "area", id: ATLANTA_AREA },
		};
	}
	const cityId =
		card.kind === "area"
			? card.unit.id
			: card.kind === "community"
				? card.geoUnitId
				: undefined;
	const city = pool.geoUnits.find((u) => u.id === cityId);
	// Not among what the phone holds: a place of photographs, somewhere else.
	if (!city) return card.kind === "listing" ? null : toHome([]);
	const from =
		card.kind === "community" &&
		card.lat !== undefined &&
		card.lng !== undefined
			? { lat: card.lat, lng: card.lng }
			: null;
	const miles = (c: CommunityCardV3) =>
		from && c.lat !== undefined && c.lng !== undefined
			? milesBetween(from, { lat: c.lat, lng: c.lng })
			: 0;
	const inside = pool.communities
		.filter((c) => c.geoUnitId === city.id && c.id !== card.id)
		.sort((a, b) => miles(a) - miles(b));
	const line = `Swipe to explore ${city.name}`;
	if (inside.length >= ENOUGH) {
		return {
			cards: from ? inside : freshFirst(inside, seen),
			line,
			end: { kind: "city", id: city.id },
		};
	}
	if (!home?.citySlugs?.includes(city.citySlug ?? "")) return toHome(inside);
	const around = citiesOf(home)
		.filter((u) => u.id !== city.id)
		.sort(
			(a, b) =>
				milesBetween(city.centroid, a.centroid) -
				milesBetween(city.centroid, b.centroid),
		);
	return {
		cards: [...inside, ...mixed(pool, around, seen)],
		line: `Swipe to explore around ${city.name}`,
		end: { kind: "area", id: ATLANTA_AREA },
	};
}
