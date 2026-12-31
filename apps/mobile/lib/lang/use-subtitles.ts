import type { FilmSubtitle } from "@percho/shared/subtitles";
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { SUBTITLE_WIDTH } from "../../theme/display-family";
import { SUBTITLE_SIZE, laidSubtitles } from "../feed/subtitles";

/**
 * A film's subtitles as they are to be shown: in the buyer's language where it
 * has them (`said`), laid to the `room` the line has on this phone, in points
 * (phase1451). 0 — not yet measured — leaves the lines as they were cut.
 */
export function useSubtitles(
	english: readonly FilmSubtitle[],
	said: readonly FilmSubtitle[] | undefined,
	room: number,
): readonly FilmSubtitle[] {
	const words = said && said.length > 0 ? said : english;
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
