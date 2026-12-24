/**
 * A short menu on Android (phase1229), or null. iOS has its action sheet;
 * Android has none, and its `Alert` holds three buttons, one fewer than a
 * conversation's "…" needs — and sets even three out of their order, across
 * the box's two sides. `lib/messages/menu.ts` opens it, and so does anything
 * else that offers a choice of things to do (an agent's ways to be reached,
 * a list of picks' "…"); `components/MenuSheet.tsx` draws it over whatever
 * page that was.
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
	/** Whose menu it is, over its lines: a name. None on a conversation's. */
	title: string | null;
	open: (lines: readonly MenuLine[], cancel: string, title?: string) => void;
	close: () => void;
}

export const useMenu = create<MenuState>()((set) => ({
	lines: null,
	cancel: "Cancel",
	title: null,
	open: (lines, cancel, title) => set({ lines, cancel, title: title ?? null }),
	close: () => set({ lines: null }),
}));
