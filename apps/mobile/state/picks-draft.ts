/**
 * Send picks, as far as the agent has got (phase902; owner: 「允许这四步骤可以
 * 返回到之前的页面 并且自动存draft」). Every answer is written here as it is
 * given and kept on the phone, so leaving the flow and coming back — or
 * opening saved picks from step 2 and returning — finds it where it was. The
 * Agent tab offers to continue it. It is cleared once every client is sent
 * to, or when the agent discards it.
 *
 * Kept per account: a draft from another account signed in on the phone is
 * never shown.
 */
import {
	type FinderFilters,
	type FinderKind,
	NO_FILTERS,
} from "@percho/shared/finder";
import type { Lang } from "@percho/shared/lang";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PickTile, SavedPicks } from "../lib/agent/api";
import { keptFilters } from "./finder";

export type DraftLetter = { title: string; note: string };

/** The four steps; Done ends the flow and clears the draft (phase911). */
export type DraftStep = 1 | 2 | 3 | 4;

export interface PicksDraft {
	userId: string | null;
	step: DraftStep;
	/** The furthest step reached — the progress line opens any up to it. */
	reached: DraftStep;
	clients: string[];
	mode: "find" | "saved";
	/** Saved picks this started from, or that the first send saved. */
	savedId: string | null;
	filters: FinderFilters;
	kind: FinderKind;
	ticked: string[];
	/** The tiles of the ticked communities, so they draw without asking again. */
	tiles: Record<string, PickTile>;
	/** The places and budget of the conditions, from the server ("Suwanee under $750K"). */
	titleHint: string;
	name: string;
	/** The agent typed the name; until then it follows the clients and the places. */
	nameEdited: boolean;
	reasons: Record<string, string>;
	letters: Record<string, DraftLetter>;
	/** The language chosen for a client (phase1135); without one, their last list's. */
	langs: Record<string, Lang>;
	watchNew: boolean;
	/**
	 * A client's conversation, by name, when the flow was opened from their page
	 * (phase1137): the list is sent there.
	 */
	threads: Record<string, string>;
	/** The list made for each client at their first send, by name. */
	lists: Record<string, string>;
	sent: string[];
	updatedAt: string;
}

const EMPTY: Omit<PicksDraft, "userId" | "updatedAt"> = {
	step: 1,
	reached: 1,
	clients: [],
	mode: "find",
	savedId: null,
	filters: NO_FILTERS,
	kind: "all",
	ticked: [],
	tiles: {},
	titleHint: "",
	name: "",
	nameEdited: false,
	reasons: {},
	letters: {},
	langs: {},
	watchNew: true,
	threads: {},
	lists: {},
	sent: [],
};

interface DraftState {
	draft: PicksDraft;
	/** Write some answers; the step reached moves with `step`. */
	patch: (userId: string | null, p: Partial<PicksDraft>) => void;
	/** Start again — optionally from saved picks' communities, reasons and name. */
	reset: (userId: string | null, start?: Partial<PicksDraft>) => void;
}

const fresh = (
	userId: string | null,
	start?: Partial<PicksDraft>,
): PicksDraft => ({
	...EMPTY,
	...start,
	userId,
	updatedAt: new Date().toISOString(),
});

export const usePicksDraft = create<DraftState>()(
	persist(
		(set, get) => ({
			draft: fresh(null),
			patch: (userId, p) => {
				const before =
					get().draft.userId === userId ? get().draft : fresh(userId);
				const step = p.step ?? before.step;
				set({
					draft: {
						...before,
						...p,
						userId,
						reached: Math.max(before.reached, step) as DraftStep,
						updatedAt: new Date().toISOString(),
					},
				});
			},
			reset: (userId, start) => set({ draft: fresh(userId, start) }),
		}),
		{
			name: "percho-v3:picks-draft:v1",
			storage: createJSONStorage(() => AsyncStorage),
			// A draft kept from before phase1127 holds the old conditions: they are
			// read as Search reads a kept search — bands as a range, the highway
			// minutes let go.
			merge: (kept, current) => {
				const raw = (kept ?? {}) as Partial<typeof current>;
				const draft = raw.draft ?? current.draft;
				return {
					...current,
					...raw,
					draft: {
						...draft,
						filters: keptFilters(draft.filters, draft.kind),
						kind: "all",
						langs: draft.langs ?? {},
						threads: draft.threads ?? {},
					},
				};
			},
		},
	),
);

/** A draft worth continuing: someone or something chosen, and not all sent. */
export function draftInProgress(d: PicksDraft, userId: string | null): boolean {
	return (
		d.userId === userId &&
		d.step <= 4 &&
		(d.clients.length > 0 || d.ticked.length > 0)
	);
}

/**
 * What saved picks put into a draft (phase904): their communities, lines and
 * name, on to step 3 (owner: 「saved picks 可以看细节 或者直接选择 选择之后进入
 * 选名字阶段」). Tiles are passed when the caller has them.
 */
export function fromSaved(
	saved: SavedPicks,
	tiles: Readonly<Record<string, PickTile>> = {},
): Partial<PicksDraft> {
	return {
		savedId: saved.id,
		filters: keptFilters(saved.filters, saved.kind),
		kind: "all",
		ticked: [...(saved.cityIds ?? []), ...saved.communityIds],
		tiles: { ...tiles },
		reasons: saved.reasons,
		name: saved.name,
		nameEdited: true,
		mode: "find",
		step: 3,
	};
}
