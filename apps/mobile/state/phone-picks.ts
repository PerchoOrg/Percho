/**
 * The agents' lists this phone opened with no account (phase1643). Owner,
 * 2026-12-31, of a client he sent one to: 「看完后app啥也没留下？我们难道不应该用她的
 * 名字注册一个账号？」, and 「可以」 to `/demos/picks-stay-v1`: the list stays on
 * the phone — its agent's row in Messages, what was liked on it in Saved — and
 * is the account's as soon as there is one, wherever they sign in.
 *
 * It loosens "a save needs an account" (2026-09-04) for an agent's list alone.
 * A place liked anywhere else still asks for one (`./saved.ts`).
 *
 * One list a link, as its reader had it last. A phone handed on ("Not you?")
 * reads the list again as the next person's, so nobody's answers go to
 * another's account; the server, too, gives an account only the list this
 * phone is on now (`lib/picks/who.ts` on the web).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { askForPush } from "../lib/push/device";
import {
	type BuyerPick,
	type BuyerPickPage,
	claimPick,
	getPickPage,
} from "../lib/you/agent-picks";
import { useAuthStore } from "./auth";
import { useBuyerPicksStore } from "./buyer-picks";
import { useMessagesStore } from "./messages";
import { takeAnswer } from "./pick-verdict";
import { savedSynced } from "./saved";

type Open = Extract<BuyerPickPage, { closed: false }>;

export type PhonePlace = {
	id: string;
	slug: string;
	kind: "community" | "city";
	name: string;
	place: string;
	cover: string;
	liked: boolean;
};

export type PhonePick = {
	code: string;
	title: string;
	/** What the agent knows its reader by; null until they say it. */
	name: string | null;
	agent: BuyerPick["agent"];
	places: PhonePlace[];
	openedAt: string;
	/** An account was offered once the shortlist had gone, and passed by. */
	later: boolean;
};

/** The newest this many; a client has a few. */
const KEPT = 20;

interface PhonePicksState {
	lists: readonly PhonePick[];
	/** The list as its reader has it now. */
	keep: (page: Open, now: string) => void;
	like: (code: string, placeId: string, on: boolean) => void;
	named: (code: string, name: string) => void;
	passBy: (code: string) => void;
	drop: (code: string) => void;
}

export const usePhonePicks = create<PhonePicksState>()(
	persist(
		(set) => {
			const change = (code: string, to: (l: PhonePick) => PhonePick) =>
				set((s) => ({
					lists: s.lists.map((l) => (l.code === code ? to(l) : l)),
				}));
			return {
				lists: [],
				keep: (page, now) =>
					set((s) => {
						const { agent } = page;
						const had = s.lists.find((l) => l.code === page.code);
						const list: PhonePick = {
							code: page.code,
							title: page.title,
							name: page.who.name,
							agent: {
								...(agent.id ? { id: agent.id } : {}),
								name: agent.name,
								photoUrl: agent.photoUrl,
								brokerage: agent.brokerage,
							},
							places: page.places.map((p) => ({
								id: p.id,
								slug: p.slug,
								kind: p.kind ?? "community",
								name: p.name,
								place: p.place,
								cover: p.cover,
								liked: p.reaction.verdict === "like",
							})),
							openedAt: now,
							later: had?.later ?? false,
						};
						const rest = s.lists.filter((l) => l !== had);
						return { lists: [list, ...rest].slice(0, KEPT) };
					}),
				like: (code, placeId, on) =>
					change(code, (l) => ({
						...l,
						places: l.places.map((p) =>
							p.id === placeId ? { ...p, liked: on } : p,
						),
					})),
				named: (code, name) => change(code, (l) => ({ ...l, name })),
				passBy: (code) => change(code, (l) => ({ ...l, later: true })),
				drop: (code) =>
					set((s) => ({ lists: s.lists.filter((l) => l.code !== code) })),
			};
		},
		{
			name: "percho-v3:phone-picks:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ lists: s.lists }),
		},
	),
);

/** A list as the Messages tab draws the ones an account has. */
export function asBuyerPick(l: PhonePick): BuyerPick {
	const shown = l.places.slice(0, 4);
	return {
		code: l.code,
		url: "",
		title: l.title,
		agent: l.agent,
		communities: l.places.filter((p) => p.kind === "community").length,
		cities: l.places.filter((p) => p.kind === "city").length,
		liked: l.places.filter((p) => p.liked).length,
		covers: shown.map((p) => p.cover),
		likedCovers: shown.filter((p) => p.liked).map((p) => p.cover),
		sentAt: l.openedAt,
	};
}

export const firstName = (name: string): string => name.split(" ")[0] || name;

/** Read back from the phone. */
function ready(): Promise<void> {
	if (usePhonePicks.persist.hasHydrated()) return Promise.resolve();
	return new Promise((resolve) => {
		const stop = usePhonePicks.persist.onFinishHydration(() => {
			stop();
			resolve();
		});
	});
}

/**
 * Somebody signed in: every list this phone keeps is joined to the account, and
 * what was liked on it is the account's hearts, as when a list is opened signed
 * in. One that is not theirs (the link is another person's, or their own as its
 * agent) gives them nothing. A list leaves the phone once the server has
 * answered for it; with no answer it is tried again at the next start.
 */
export async function joinPhonePicks(userId: string): Promise<void> {
	await ready();
	const { lists, drop } = usePhonePicks.getState();
	if (lists.length === 0) return;
	await savedSynced();
	const here = () => useAuthStore.getState().session?.user.id === userId;
	for (const { code } of lists) {
		if (!here()) return;
		const { status } = await claimPick(code);
		if (status === 404) drop(code);
		if (status !== 200) continue;
		const r = await getPickPage(code);
		if (!r.ok || !here()) continue;
		const { page, mine } = r.data;
		if (!page.closed && !mine && page.who.is === "mine") {
			for (const p of page.places)
				await takeAnswer(userId, page.code, p, p.reaction.verdict, true);
		}
		await useBuyerPicksStore.getState().load(userId);
		drop(code);
	}
	void useMessagesStore.getState().reload(userId);
	// The agent's answer comes to this phone.
	void askForPush();
}

let lastUid: string | null = null;
useAuthStore.subscribe((state) => {
	const uid = state.session?.user.id ?? null;
	if (uid === lastUid) return;
	lastUid = uid;
	if (uid) void joinPhonePicks(uid);
});
