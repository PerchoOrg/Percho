/**
 * A tap on a film turns to its next picture, or to the one before (phase1685;
 * owner, 2027-01-01: 「做 A」 on `/demos/film-skim-v1`). The watch in the middle
 * ran 3 s of a 78 s film: the pace is the viewer's now, and the film is still
 * a film. PURE.
 */
import type { FeedCardV3 } from "./card-types";

export type TurnStep = 1 | -1;

/**
 * The film a card's face plays, and how the card itself says it is cut — a
 * film's cut comes with its subtitles as the card is mounted (`useFilmWords`),
 * and this is what the face falls back on. Null for a card that plays none.
 */
export function cardFilm(
	card: FeedCardV3 | undefined,
): { url: string; cut: readonly { endFraction: number }[] } | null {
	if (!card) return null;
	if (card.kind === "area") {
		return card.unit.videoUrl
			? { url: card.unit.videoUrl, cut: card.unit.tourSegments ?? [] }
			: null;
	}
	if (card.kind === "community") {
		return card.videoUrl
			? { url: card.videoUrl, cut: card.tourSegments ?? [] }
			: null;
	}
	// A home with a gallery is its photographs, not a film (`HomePhotoFace`).
	if (
		card.kind === "listing" &&
		card.videoUrl &&
		!(card.photos && card.photos.length > 1)
	) {
		return { url: card.videoUrl, cut: [] };
	}
	return null;
}

/** A tap on this much of the screen's left turns back; anywhere else turns on. */
const BACK_SHARE = 0.3;

/**
 * How far past a picture's first frame a turn lands, as a share of the film.
 * A picture is the first whose end is at or past the film's place, so a turn
 * to the boundary itself would still be the picture before it, and the next
 * tap would go nowhere. Four hundredths of a second of a 90 s film.
 */
const TURN_IN = 0.0005;

/** Which way a bare tap at `x` turns, on a screen `width` wide. */
export function turnStep(x: number, width: number): TurnStep {
	return x < width * BACK_SHARE ? -1 : 1;
}

/** The picture on screen at `at` of the film, as `CommunityFace` names it. */
export function pictureAt(ends: readonly number[], at: number): number {
	const index = ends.findIndex((end) => at <= end);
	return index < 0 ? Math.max(0, ends.length - 1) : index;
}

/**
 * Where the film goes, 0..1 of its length: the start of the picture after the
 * one at `at`, or of the one before it. On from the last picture is `end` —
 * where the page after the film begins; with no such page the film starts over,
 * and a stopped one could not do that from its own end. Back from the first is
 * its start.
 */
export function turnTo(
	ends: readonly number[],
	at: number,
	step: TurnStep,
	end?: number,
): number {
	const on = pictureAt(ends, at);
	if (step === -1) return on < 2 ? 0 : (ends[on - 2] ?? 0) + TURN_IN;
	const next = ends[on];
	if (on < ends.length - 1 && next !== undefined) return next + TURN_IN;
	return end === undefined ? 0 : Math.min(1, end + TURN_IN);
}
