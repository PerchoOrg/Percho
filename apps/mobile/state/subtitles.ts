/**
 * Whether city and community films show their subtitles (phase990). On by
 * default (owner 2026-12-11, 「a」: always shown, a switch in Settings to turn
 * them off). The button on the film (phase1607) and that switch are this one
 * setting.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SubtitlesState {
	subtitlesOn: boolean;
	setSubtitlesOn: (on: boolean) => void;
	/** Times the film's own button was pressed; the card answers each. */
	presses: number;
	/** The film's button. */
	toggle: () => void;
}

export const useSubtitlesStore = create<SubtitlesState>()(
	persist(
		(set) => ({
			subtitlesOn: true,
			setSubtitlesOn: (on) => set({ subtitlesOn: on }),
			presses: 0,
			toggle: () =>
				set((s) => ({ subtitlesOn: !s.subtitlesOn, presses: s.presses + 1 })),
		}),
		{
			name: "percho-v3:subtitles:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ subtitlesOn: s.subtitlesOn }),
		},
	),
);
