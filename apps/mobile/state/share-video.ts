/**
 * A film being fetched for sharing as a video file (phase592): the line the
 * notice shows while it is made and downloaded, or null when nothing is.
 */
import { create } from "zustand";

interface ShareVideoState {
	label: string | null;
	setLabel: (label: string | null) => void;
}

export const useShareVideo = create<ShareVideoState>()((set) => ({
	label: null,
	setLabel: (label) => set({ label }),
}));
