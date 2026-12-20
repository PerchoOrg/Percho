/**
 * Feeds the first films' trace (`film-trace.ts`) from one feed player.
 * Listens only — it never touches playback. Temporary (phase1077).
 */
import type { VideoPlayer } from "expo-video";
import { useEffect } from "react";
import { AppState } from "react-native";
import { type TraceRow, createFilmTrace } from "./film-trace";
import { trackUsage } from "./track";

const trace = createFilmTrace({
	now: () => Date.now(),
	send: (rows: TraceRow[], batch: number) =>
		trackUsage({ type: "film_trace", batch, rows }),
	after: (fn, ms) => {
		const timer = setTimeout(fn, ms);
		return () => clearTimeout(timer);
	},
});
AppState.addEventListener("change", (next) => {
	trace.note("app", "state", next);
	if (next !== "active") trace.flush();
});

let players = 0;

type Sub = { remove(): void };

export function useFilmTrace(
	player: VideoPlayer,
	filmId: string | undefined,
	isTop: boolean,
): void {
	useEffect(() => {
		players += 1;
		// Which player: its number this launch, and the end of its film's id.
		const who = `${players}:${(filmId ?? "").slice(-6)}`;
		trace.note(who, "top", isTop);
		trace.note(who, "status", player.status);
		trace.note(who, "playing", player.playing);
		trace.note(who, "muted", player.muted);
		let ticks = 0;
		const subs: Sub[] = [
			player.addListener("playingChange", (e) =>
				trace.note(who, "playing", e.isPlaying),
			),
			player.addListener("statusChange", (e) =>
				trace.note(
					who,
					"status",
					e.error ? `${e.status}: ${e.error.message}` : e.status,
				),
			),
			player.addListener("mutedChange", (e) =>
				trace.note(who, "muted", e.muted),
			),
			player.addListener("volumeChange", (e) =>
				trace.note(who, "volume", e.volume),
			),
			player.addListener("playbackRateChange", (e) =>
				trace.note(who, "rate", e.playbackRate),
			),
			player.addListener("sourceLoad", (e) =>
				trace.note(
					who,
					"load",
					`${e.duration}s v${e.availableVideoTracks?.length ?? 0} a${e.availableAudioTracks?.length ?? 0}`,
				),
			),
			player.addListener("videoTrackChange", (e) =>
				trace.note(
					who,
					"video",
					e.videoTrack
						? `${e.videoTrack.size?.width}x${e.videoTrack.size?.height} ${e.videoTrack.bitrate ?? ""}`
						: "none",
				),
			),
			player.addListener("audioTrackChange", (e) =>
				trace.note(who, "audio", e.audioTrack?.label ?? "none"),
			),
		];
		// The film in front: where it is and how far it is buffered, once a second.
		if (isTop) {
			subs.push(
				player.addListener("timeUpdate", (e) => {
					ticks += 1;
					if (ticks % 4 !== 1) return;
					trace.note(
						who,
						"at",
						`${e.currentTime.toFixed(2)} buf ${player.bufferedPosition.toFixed(1)}`,
					);
				}),
			);
		}
		return () => {
			for (const sub of subs) sub.remove();
			if (isTop) trace.flush();
		};
	}, [player, filmId, isTop]);
}
