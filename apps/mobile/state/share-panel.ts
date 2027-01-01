/**
 * The agent's share panel (phase637): what it is open on, or null. The share
 * button opens it for a signed-in agent; `components/AgentSharePanel.tsx`
 * draws it over whatever page that was.
 */
import { create } from "zustand";
import type { ShareTarget } from "../lib/share/share-link";

/** What has a film the server can hand over as a file: not a home, not a metro area. */
export type PanelTarget = Exclude<ShareTarget, { kind: "home" | "area" }>;

interface SharePanelState {
	target: PanelTarget | null;
	/** The agent sent it somewhere — not called when they close a sheet. */
	onShared: (() => void) | null;
	open: (target: PanelTarget, onShared?: () => void) => void;
	close: () => void;
}

export const useSharePanel = create<SharePanelState>()((set) => ({
	target: null,
	onShared: null,
	open: (target, onShared) => set({ target, onShared: onShared ?? null }),
	close: () => set({ target: null, onShared: null }),
}));
