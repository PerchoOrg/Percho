/**
 * Send picks, as far as the agent has got (phase902; owner: 「允许这四步骤可以
 * 返回到之前的页面 并且自动存draft」). Every answer is written here as it is
 * given and kept on the phone, so leaving the flow and coming back — or
 * opening saved picks from step 2 and returning — finds it where it was. The
 * Agent tab offers to continue it. It is cleared once every client is sent
 * to, or when the agent discards it.
 *
 * Beginning picks never loses the ones in hand (phase1172; owner, of "Start
 * new picks? The picks you were making will be discarded.": 「不明白discard意味着
 * 啥」, then 「做」 on `/demos/client-chat-v2`): they are kept beside the new
 * ones, each a Draft card on Community Picks, and picks begun for a client who
 * has unfinished ones take those up again.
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
import { PICKS_MAX } from "@percho/shared/picks";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PickTile, SavedPicks } from "../lib/agent/api";
import { makeUuid } from "../lib/uuid";
import { keptFilters } from "./finder";

export type DraftLetter = { title: string; note: string };

/** The four steps; Done ends the flow and clears the draft (phase911). */
export type DraftStep = 1 | 2 | 3 | 4;

export interface PicksDraft {
	/** Which it is among the ones kept (phase1172). */
	id: string;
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
	/**
	 * The client's page the flow was opened from, by its key (phase1172): it
	 * ends there.
	 */
	chat: string | null;
	/**
	 * The list made for each client at their first send, by name; and, under
	 * `LINK`, the one link for several (phase1636).
	 */
	lists: Record<string, string>;
	sent: string[];
	/** Whose share sheet closed without saying whether the link went (phase1179). */
	unsure: string[];
	updatedAt: string;
}

const EMPTY: Omit<PicksDraft, "id" | "userId" | "updatedAt"> = {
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
	chat: null,
	lists: {},
	sent: [],
	unsure: [],
};

/** Unfinished picks kept beside the ones in hand, at most; the oldest go first. */
const KEPT_MAX = 8;

interface DraftState {
	draft: PicksDraft;
	/** Picks begun and left for others, the latest left first. */
	kept: PicksDraft[];
	/** Write some answers; the step reached moves with `step`. */
	patch: (userId: string | null, p: Partial<PicksDraft>) => void;
	/** Clear the picks in hand: they are sent, or discarded. */
	reset: (userId: string | null, start?: Partial<PicksDraft>) => void;
	/**
	 * Begin picks — optionally from saved picks' communities, reasons and name.
	 * The ones in hand are kept; begun for one client who has unfinished picks,
	 * those are taken up where they stopped.
	 */
	begin: (userId: string | null, start?: Partial<PicksDraft>) => void;
	/** Take up picks that were kept; the ones in hand are kept in their place. */
	resume: (userId: string | null, id: string) => void;
	/** Discard picks that were kept. */
	drop: (id: string) => void;
}

const fresh = (
	userId: string | null,
	start?: Partial<PicksDraft>,
): PicksDraft => ({
	...EMPTY,
	...start,
	id: makeUuid(),
	userId,
	updatedAt: new Date().toISOString(),
});

const sameName = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A draft the phone kept of a link for anyone, which can be chosen no more
 * (phase1647): its communities stay, and who it is for is asked. A link it had
 * made is a list of its own on Community Picks.
 */
const forNobody = (d: PicksDraft): Partial<PicksDraft> =>
	"anyone" in d && d.anyone === true && d.clients.length === 0
		? { step: 1, lists: {}, sent: [], unsure: [] }
		: {};

/** The picks in hand and the ones kept, as one list: what must not be lost. */
const unfinished = (
	s: Pick<DraftState, "draft" | "kept">,
	userId: string | null,
) => (draftInProgress(s.draft, userId) ? [s.draft, ...s.kept] : s.kept);

export const usePicksDraft = create<DraftState>()(
	persist(
		(set, get) => ({
			draft: fresh(null),
			kept: [],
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
			begin: (userId, start = {}) => {
				const all = unfinished(get(), userId);
				const [who, ...others] = start.clients ?? [];
				const theirs =
					who !== undefined && others.length === 0
						? all.find(
								(k) =>
									draftInProgress(k, userId) &&
									k.clients.length === 1 &&
									sameName(k.clients[0] ?? "", who),
							)
						: undefined;
				const step = Math.max(theirs?.step ?? 1, start.step ?? 1) as DraftStep;
				set({
					draft: theirs
						? {
								...theirs,
								threads: { ...theirs.threads, ...start.threads },
								chat: start.chat ?? null,
								step,
								reached: Math.max(theirs.reached, step) as DraftStep,
							}
						: fresh(userId, start),
					kept: all.filter((k) => k !== theirs).slice(0, KEPT_MAX),
				});
			},
			resume: (userId, id) => {
				const all = unfinished(get(), userId);
				const taken = all.find((k) => k.id === id);
				if (!taken) return;
				set({ draft: taken, kept: all.filter((k) => k !== taken) });
			},
			drop: (id) => set({ kept: get().kept.filter((k) => k.id !== id) }),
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
					kept: (raw.kept ?? []).map((k) => ({
						...k,
						unsure: k.unsure ?? [],
						...forNobody(k),
					})),
					draft: {
						...draft,
						// One kept from before phase1172 has no id, and was opened from no page.
						id: draft.id ?? makeUuid(),
						chat: draft.chat ?? null,
						filters: keptFilters(draft.filters, draft.kind),
						kind: "all",
						langs: draft.langs ?? {},
						threads: draft.threads ?? {},
						unsure: draft.unsure ?? [],
						...forNobody(draft),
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
 * 选名字阶段」). Tiles are passed when the caller has them. One saved when a
 * list held ten stops at the communities, for some to be taken out (phase1214).
 */
export function fromSaved(
	saved: SavedPicks,
	tiles: Readonly<Record<string, PickTile>> = {},
): Partial<PicksDraft> {
	const ticked = [...(saved.cityIds ?? []), ...saved.communityIds];
	return {
		savedId: saved.id,
		filters: keptFilters(saved.filters, saved.kind),
		kind: "all",
		ticked,
		tiles: { ...tiles },
		reasons: saved.reasons,
		name: saved.name,
		nameEdited: true,
		mode: "find",
		step: ticked.length > PICKS_MAX ? 2 : 3,
	};
}
