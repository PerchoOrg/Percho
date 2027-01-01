/**
 * `useLiveHomes` — the homes for sale that Filters read, asked for again while
 * the screen is the one in front (`state/live-homes.ts`, phase1653).
 */
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";
import {
	type LiveHomesState,
	loadLiveHomes,
	useLiveHomesStore,
} from "../state/live-homes";

/** How often it is looked at; one read two minutes ago or less is left alone. */
const LOOK_MS = 60_000;

export function useLiveHomes(): Pick<LiveHomesState, "homes" | "failed"> {
	const homes = useLiveHomesStore((s) => s.homes);
	const failed = useLiveHomesStore((s) => s.failed);
	useFocusEffect(
		useCallback(() => {
			void loadLiveHomes();
			const timer = setInterval(() => void loadLiveHomes(), LOOK_MS);
			const sub = AppState.addEventListener("change", (state) => {
				if (state === "active") void loadLiveHomes();
			});
			return () => {
				clearInterval(timer);
				sub.remove();
			};
		}, []),
	);
	return { homes, failed };
}
