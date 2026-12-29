import { filmUid } from "@percho/shared/lang-served";
import type { FilmSubtitle } from "@percho/shared/subtitles";
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { SUBTITLE_WIDTH } from "../../theme/display-family";
import { SUBTITLE_SIZE, laidSubtitles } from "../feed/subtitles";
import { useTranslatedFilms } from "./films";

/**
 * A film's subtitles as they are to be shown: in the buyer's language, laid to
 * the `room` the line has on this phone, in points (phase1451). 0 — not yet
 * measured — leaves the lines as they were cut.
 */
export function useSubtitles(
	videoUrl: string | undefined,
	english: readonly FilmSubtitle[],
	room: number,
): readonly FilmSubtitle[] {
	const uid = filmUid(videoUrl);
	const words =
		useTranslatedFilms((s) => (uid ? s.films[uid] : undefined)) ?? english;
	// The phone's own text size draws the line larger.
	const { fontScale } = useWindowDimensions();
	return useMemo(
		() =>
			room > 0
				? laidSubtitles(
						words,
						english,
						room / (SUBTITLE_SIZE * fontScale * SUBTITLE_WIDTH),
					)
				: words,
		[words, english, room, fontScale],
	);
}
