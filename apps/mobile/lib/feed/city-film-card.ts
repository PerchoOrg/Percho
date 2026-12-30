/**
 * A city card, as the community card's face draws it (phase329).
 *
 * Owner, on the first city card in the app: "视频本身的字和卡片的字重合了 city
 * label也没有像community卡的位置一样 视频没有进度条 等等 你再看看community card,
 * 要保持一致". The city card had its own face (`AreaFace`) — no place label, no
 * progress bar, its name and link where the film draws its figures. So a city
 * with a film is now drawn by `CommunityFace`, which already does all of it;
 * this maps the city's unit into the fields that face reads.
 *
 * The card in the DECK stays `kind: "area"`: its id, its save and its swipe
 * signal are a city's. Only the face is shared.
 *
 * A city or a metro area with no film whose photographs stand in for it
 * (phase1554) wears it too.
 *
 * Null for a city with neither — that city has nothing for this face to
 * play, and `AreaFace` still draws it.
 */
import type { AreaCardV3, CommunityCardV3, FeedCardV3 } from "./card-types";
import { isMetroArea } from "./metro-area";

export function cityFilmCard(card: AreaCardV3): CommunityCardV3 | null {
	const { unit } = card;
	if (!unit.videoUrl && !unit.stills) return null;
	return {
		kind: "community",
		id: card.id,
		slug: unit.citySlug ?? unit.areaSlug ?? unit.id,
		name: unit.name,
		city: unit.name,
		state: unit.state,
		heroUrl: unit.heroUrl ?? "",
		...(unit.videoUrl ? { videoUrl: unit.videoUrl } : {}),
		...(unit.stills ? { stills: unit.stills } : {}),
		geoUnitId: unit.id,
		lat: unit.centroid.lat,
		lng: unit.centroid.lng,
		...(unit.tourSegments && unit.tourSegments.length > 0
			? { tourSegments: unit.tourSegments }
			: {}),
		...(unit.tourChapters && unit.tourChapters.length > 0
			? { tourChapters: unit.tourChapters }
			: {}),
		...(unit.subtitles && unit.subtitles.length > 0
			? { subtitles: unit.subtitles }
			: {}),
		...(unit.frameCredits && unit.frameCredits.length > 0
			? { frameCredits: unit.frameCredits }
			: {}),
	};
}

/**
 * Where the card's page after the film opens its map (phase714): the
 * `/around/[slug]` params — a community by its id, a city's film by the
 * slug its card reads the places by. Null for a card with no such page — a
 * metro area's among them: its film has no page after it (phase1461).
 */
export function aroundRouteParams(
	card: FeedCardV3 | undefined,
): { slug: string; scope?: "city" } | null {
	if (card?.kind === "community") return { slug: card.id };
	const film =
		card?.kind === "area" && !isMetroArea(card.unit)
			? cityFilmCard(card)
			: null;
	return film ? { slug: film.slug, scope: "city" } : null;
}
