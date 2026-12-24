/**
 * A short menu on Android (phase1229), or null. iOS has its action sheet;
 * Android has none, and its `Alert` holds three buttons, one fewer than a
 * conversation's "…" needs. `lib/messages/menu.ts` opens it;
 * `components/MenuSheet.tsx` draws it over whatever page that was.
 */
import { create } from "zustand";

export type MenuLine = {
	/** Already in the reader's language. */
	label: string;
	go: () => void;
	destructive?: boolean;
};

interface MenuState {
	lines: readonly MenuLine[] | null;
	cancel: string;
	open: (lines: readonly MenuLine[], cancel: string) => void;
	close: () => void;
}

export const useMenu = create<MenuState>()((set) => ({
	lines: null,
	cancel: "Cancel",
	open: (lines, cancel) => set({ lines, cancel }),
	close: () => set({ lines: null }),
}));
