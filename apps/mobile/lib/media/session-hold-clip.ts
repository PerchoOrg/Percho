/**
 * The app's one session hold (`session-hold.ts`), with its clip: an expo-video
 * player of a 30 s silent file — 32×32 black, AAC silence at 48 kHz stereo,
 * the films' own sound format. A player, not an audio API: expo-video sets the
 * session from its own players, so the clip has to be one of them.
 *
 * Unmuted on purpose: its silence goes out the way a film's sound will, so the
 * way out is running before the film starts. Its samples are all zero.
 *
 * It has no view, so expo-video does not pause it when the app goes to the
 * background (it pauses the players its views show); the clip follows the
 * app's state itself.
 */
import { createVideoPlayer } from "expo-video";
import { AppState } from "react-native";
import { type HoldClip, createSessionHold } from "./session-hold";

function makeClip(onPlaying: () => void): HoldClip {
	const player = createVideoPlayer(
		require("../../assets/media/session-hold.mp4"),
	);
	player.loop = true;
	player.muted = false;
	const playing = player.addListener("playingChange", ({ isPlaying }) => {
		// Development only, to Metro's log: the hold is in place before the film.
		if (__DEV__) console.warn(`[session-hold] clip playing: ${isPlaying}`);
		if (isPlaying) onPlaying();
	});
	let wanted = false;
	const state = AppState.addEventListener("change", (next) => {
		if (!wanted) return;
		if (next === "active") player.play();
		else if (next === "background") player.pause();
	});
	return {
		play() {
			wanted = true;
			// Not `=== "active"`: early in a cold start the state can still read
			// "unknown", and that is exactly when the first film is asked for.
			if (AppState.currentState !== "background") player.play();
		},
		pause() {
			wanted = false;
			player.pause();
		},
		release() {
			if (__DEV__) console.warn("[session-hold] released: a film is under way");
			wanted = false;
			playing.remove();
			state.remove();
			player.release();
		},
	};
}

export const sessionHold = createSessionHold({
	makeClip,
	after: (fn, ms) => {
		const timer = setTimeout(fn, ms);
		return () => clearTimeout(timer);
	},
});
