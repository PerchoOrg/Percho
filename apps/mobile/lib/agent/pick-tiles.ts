/**
 * The places an agent chooses from, as the tiles a list keeps, made from the
 * pool the phone already has (phase1680).
 *
 * They were asked of the server each time the page opened. It answered with the
 * same communities and cities, out of that same pool, and read every home for
 * sale again to count them: 2.6 to 5.8 s with nothing on the page or its map
 * (owner, 2027-01-01: 「大概花了两到三秒钟去 load … 和这个主 tab 里边的地图 … 时间相差太多」).
 *
 * PURE: no react / expo imports.
 */
import { tourFigures } from "@percho/shared/glance";
import type { FeedPool } from "../feed/generate-feed";
import type { PickTile } from "./api";

export function pickTiles({
	geoUnits,
	communities,
}: Pick<FeedPool, "geoUnits" | "communities">): PickTile[] {
	return [
		...geoUnits.flatMap((u): PickTile[] =>
			u.videoUrl && u.citySlug
				? [
						{
							kind: "city",
							id: u.id,
							slug: u.citySlug,
							name: u.name,
							place: `${u.name}, ${u.state}`,
							cover: u.heroUrl ?? "",
							...tourFigures(u.glance),
							homes: 0,
							homesAll: 0,
							at: null,
						},
					]
				: [],
		),
		...communities.map((c): PickTile => {
			const homes = c.homesForSale ?? 0;
			return {
				kind: "community",
				id: c.id,
				slug: c.slug,
				name: c.name,
				place: `${c.city}, ${c.state}`,
				cover: c.heroUrl,
				...tourFigures(c.glance),
				homes,
				homesAll: homes,
				at:
					c.lat !== undefined && c.lng !== undefined
						? { lat: c.lat, lng: c.lng }
						: null,
			};
		}),
	];
}
