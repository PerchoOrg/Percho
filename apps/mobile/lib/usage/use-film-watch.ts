/**
 * Counts the film time that ran while a film was in front of the buyer and
 * reports it as one `film_watch` when it leaves (phase586). Listens only —
 * it never touches playback.
 */
import { useEffect } from "react";
import { filmWatchedThrough } from "../review/ask";
import { watchedThrough } from "../review/rule";
import { EMPTY_TALLY, type FilmWatchEvent, addTick } from "./events";
import { takeReached, takeSkim } from "./film-skim";
import { trackUsage } from "./track";

/** Under this much film time nothing is reported: a card swiped straight past. */
const MIN_PLAYED_S = 1;

interface WatchedPlayer {
	duration: number;
	addListener(
		event: "timeUpdate",
		listener: (payload: { currentTime: number }) => void,
	): { remove(): void };
}

export function useFilmWatch(
	player: WatchedPlayer,
	/** Absent or `active` false: nothing is counted. */
	filmId: string | undefined,
	surface: FilmWatchEvent["surface"],
	active: boolean,
): void {
	useEffect(() => {
		if (!filmId || !active) return;
		// What was counted while it was not in front is not this stretch's.
		takeSkim(filmId);
		takeReached(filmId);
		let tally = EMPTY_TALLY;
		// Read on each tick: by the cleanup the player may have been released.
		let duration = 0;
		const sub = player.addListener("timeUpdate", ({ currentTime }) => {
			duration = player.duration || duration;
			tally = addTick(tally, currentTime, duration);
		});
		return () => {
			sub.remove();
			const skim = takeSkim(filmId);
			const turnedTo = takeReached(filmId) * duration;
			// A film turned through in under a second of play was still gone through.
			if (tally.playedS < MIN_PLAYED_S && Object.keys(skim).length === 0) {
				return;
			}
			trackUsage({
				type: "film_watch",
				filmId,
				surface,
				playedMs: Math.round(tally.playedS * 1000),
				durationMs: Math.round(duration * 1000),
				loops: tally.loops,
				reachedMs: Math.round(Math.max(tally.reachedS, turnedTo) * 1000),
				...skim,
			});
			// A film seen to its end is the moment to ask for a rating (phase1158).
			if (watchedThrough(tally.playedS, duration, tally.loops)) {
				filmWatchedThrough();
			}
		};
	}, [player, filmId, surface, active]);
}
