/**
 * A community's films, when it has more than one (phase515, owner:
 * 「同一个小区可以允许多个视频 包括平台的」 — shown 「放小区页里」): Percho's own
 * and each agent's Neighborhood Spotlight. The page lists them under its name
 * and plays the one tapped. The server orders them; nothing here re-orders.
 */
import type { CommunityDetailDTO, CommunityFilmDTO } from "./detail-dto";

/**
 * The films to list — none unless there are at least two playable ones. The
 * page is cast from JSON, not parsed, so an entry without its two URLs is
 * dropped here rather than drawn as a blank tile.
 */
export function listedFilms(
	data: Pick<CommunityDetailDTO, "films">,
): CommunityFilmDTO[] {
	const films = (Array.isArray(data.films) ? data.films : []).filter(
		(f) =>
			typeof f?.videoUrl === "string" &&
			f.videoUrl !== "" &&
			typeof f.posterUrl === "string",
	);
	return films.length > 1 ? films : [];
}

/**
 * The film on screen: the one tapped, else the one the page opened on (the
 * feed card's), else the first.
 */
export function playingFilm(
	films: readonly CommunityFilmDTO[],
	picked: string | null,
	pageVideoUrl: string | undefined,
): CommunityFilmDTO | undefined {
	return (
		films.find((f) => f.videoUrl === picked) ??
		films.find((f) => f.videoUrl === pageVideoUrl) ??
		films[0]
	);
}

/** A tile's two lines: whose film it is. */
export function filmCaption(film: CommunityFilmDTO): {
	title: string;
	sub: string | null;
} {
	if (!film.spotlight) return { title: "Percho", sub: null };
	if (!film.by) return { title: "Spotlight", sub: null };
	return { title: film.by.name, sub: film.by.brokerage };
}
