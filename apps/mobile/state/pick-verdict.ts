/**
 * An answer on an agent's list (`/picks/<code>`), taken into the app (phase921;
 * owner: 「如果用户已经注册了 在picks里的喜欢与否应该直接反映在app里」): a like is
 * the app's heart, and taking that like back takes the heart. A Pass or a Maybe
 * is an answer to the agent and nothing else: it hides nothing (phase1586;
 * owner, 2026-12-30: 「不存在强制不喜欢的这个选项」).
 *
 * An answer is taken ONCE. The list keeps it for good, and every opening of the
 * list used to make the app match it again: a heart taken away on the You tab
 * was back after a look at the list. So the phone remembers the answer it took
 * last, an account at a time, and takes only one that differs. One list has
 * two codes, the link's and the person's own, so a like found under one is not
 * news where the other brought it (phase1645).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { RecentPlace } from "../lib/feed/recent";
import type { BuyerPickPlace, BuyerVerdict } from "../lib/you/agent-picks";
import { useFeedSession } from "./feed-session";
import { savedSynced, useSavedStore } from "./saved";
import { clearLike, toggleLike } from "./verdict";

interface PicksTakenState {
	/** Whose answers these are. */
	userId: string | null;
	/** `<code>:<place>` → the answer last taken into the app. */
	taken: Readonly<Record<string, BuyerVerdict | null>>;
}

export const usePicksTaken = create<PicksTakenState>()(
	persist((): PicksTakenState => ({ userId: null, taken: {} }), {
		name: "percho-v3:picks-taken:v1",
		storage: createJSONStorage(() => AsyncStorage),
	}),
);

/** Read back from the phone: before that, every answer looks new. */
function ready(): Promise<void> {
	if (usePicksTaken.persist.hasHydrated()) return Promise.resolve();
	return new Promise((resolve) => {
		const stop = usePicksTaken.persist.onFinishHydration(() => {
			stop();
			resolve();
		});
	});
}

/**
 * A place as the app's hearts and Saved keep it. A city is an area, under its
 * card's id: the list's own id for it is one no card has.
 */
function asPlace(p: BuyerPickPlace): RecentPlace {
	const unit = p.kind === "city" ? `city:${p.slug}` : null;
	return {
		id: unit ? `area-${unit}` : p.id,
		kind: unit ? "area" : "community",
		title: p.name,
		subtitle: p.place,
		...(p.cover ? { thumbUrl: p.cover } : {}),
		...(unit ? { geoUnitId: unit } : {}),
	};
}

/** Where builds before phase1586 kept a city: a row with no name in Saved. */
function dropListId(id: string): void {
	clearLike(id, "area");
	if (useFeedSession.getState().recent.some((e) => e.id === id)) {
		useFeedSession.setState((s) => ({
			recent: s.recent.filter((e) => e.id !== id),
		}));
	}
}

/** The answer on one place, given in the app or `found` on the list as it opens. */
export async function takeAnswer(
	userId: string,
	code: string,
	pick: BuyerPickPlace,
	answer: BuyerVerdict | null,
	found = false,
): Promise<void> {
	await ready();
	await savedSynced();
	if (pick.kind === "city") dropListId(pick.id);
	const s = usePicksTaken.getState();
	const taken = s.userId === userId ? s.taken : {};
	const key = `${code}:${pick.id}`;
	const had = taken[key];
	if (had === answer) return;
	usePicksTaken.setState({ userId, taken: { ...taken, [key]: answer } });
	const likedBefore = Object.entries(taken).some(
		([k, v]) => v === "like" && k.endsWith(`:${pick.id}`),
	);
	if (found && had === undefined && answer === "like" && likedBefore) return;
	const place = asPlace(pick);
	if (answer === "like") {
		if (!useSavedStore.getState().isSaved(place.id)) toggleLike(place);
	} else if (had === "like") {
		clearLike(place.id, place.kind);
	}
}
