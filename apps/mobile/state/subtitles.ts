/**
 * Whether city and community films show their subtitles (phase990). On by
 * default (owner 2026-12-11, 「a」: always shown, a switch in Settings to turn
 * them off); turned off, a card shows the film's name where the words were.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SubtitlesState {
	subtitlesOn: boolean;
	setSubtitlesOn: (on: boolean) => void;
}

export const useSubtitlesStore = create<SubtitlesState>()(
	persist(
		(set) => ({
			subtitlesOn: true,
			setSubtitlesOn: (on) => set({ subtitlesOn: on }),
		}),
		{
			name: "percho-v3:subtitles:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ subtitlesOn: s.subtitlesOn }),
		},
	),
);
