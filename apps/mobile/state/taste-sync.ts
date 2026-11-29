import { defaultWeights } from "@percho/shared/priorities";
/**
 * A signed-in buyer's taste, kept with their account (phase464.1; owner,
 * 2026-11-29: 「要做 … 5」).
 *
 * The same posture as Saved (`state/saved.ts`): the phone writes its own row
 * of `buyer_tastes` with the anon key under RLS, and the local stores stay
 * what the feed reads.
 *
 *   · Sign-in (and a signed-in cold start): read the account's row and make
 *     one taste of it and this phone's (`mergeTaste`) — a new phone takes the
 *     account's whole; a phone that has been used signed out keeps what it
 *     learned too. The result goes back up.
 *   · After that, every change goes up four seconds after the last, and at
 *     once when the app goes to the background.
 *   · Sign-out: the taste leaves this phone with the account, as the saved
 *     list does — the next person to sign in must not inherit it.
 *
 * A failed read or write changes nothing here: the feed works from the local
 * stores, and the next change or sign-in tries again.
 */
import { AppState } from "react-native";
import {
	TASTE_VERSION,
	type TasteState,
	isBlankTaste,
	mergeTaste,
	readTaste,
} from "../lib/feed/taste-merge";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "./auth";
import { useFeedSession } from "./feed-session";
import { usePriorityStore } from "./priorities";

const PUSH_AFTER_MS = 4000;

/** The taste the stores hold now. */
export function localTaste(): TasteState {
	const s = useFeedSession.getState();
	return {
		v: TASTE_VERSION,
		signals: s.signals,
		hiddenIds: s.hiddenIds,
		recent: s.recent,
		priorities: usePriorityStore.getState().weights,
	};
}

/** Both stores read back from the phone — before that, "local" is a default. */
function hydrated(): Promise<void> {
	const ready = () =>
		useFeedSession.getState().hydrated && usePriorityStore.getState().hydrated;
	if (ready()) return Promise.resolve();
	return new Promise((resolve) => {
		const stop = [
			useFeedSession.subscribe(() => {
				if (ready()) done();
			}),
			usePriorityStore.subscribe(() => {
				if (ready()) done();
			}),
		];
		function done() {
			for (const s of stop) s();
			resolve();
		}
	});
}

/** The account the phone is syncing for, once its row has been reconciled. */
let syncedFor: string | null = null;
/** True while a merged taste is written into the stores — not a change to push. */
let applying = false;
let timer: ReturnType<typeof setTimeout> | null = null;

async function push(uid: string, taste: TasteState): Promise<void> {
	const { error } = await supabase().from("buyer_tastes").upsert({
		user_id: uid,
		state: taste,
		updated_at: new Date().toISOString(),
	});
	if (error) throw new Error(error.message);
}

function apply(taste: TasteState): void {
	applying = true;
	try {
		useFeedSession.setState({
			signals: taste.signals,
			hiddenIds: taste.hiddenIds,
			recent: taste.recent,
		});
		usePriorityStore.setState({ weights: taste.priorities });
	} finally {
		applying = false;
	}
}

/** Read the account's taste and make one of it and this phone's. Exported for tests. */
export async function reconcileTaste(uid: string): Promise<void> {
	await hydrated();
	const { data, error } = await supabase()
		.from("buyer_tastes")
		.select("state")
		.eq("user_id", uid)
		.maybeSingle();
	if (error) return;
	const server = readTaste((data as { state?: unknown } | null)?.state);
	const local = localTaste();
	const merged =
		server === null
			? local
			: isBlankTaste(local)
				? server
				: mergeTaste(local, server);
	if (merged !== local) apply(merged);
	syncedFor = uid;
	if (!isBlankTaste(merged)) await push(uid, merged).catch(() => {});
}

function schedulePush(): void {
	if (applying || syncedFor === null) return;
	if (timer) clearTimeout(timer);
	timer = setTimeout(flush, PUSH_AFTER_MS);
}

function flush(): void {
	if (timer) {
		clearTimeout(timer);
		timer = null;
	}
	const uid = syncedFor;
	if (uid === null) return;
	void push(uid, localTaste()).catch(() => {});
}

// Changes to what is kept: the signals, the hidden places, RECENT, priorities.
useFeedSession.subscribe((s, prev) => {
	if (
		s.signals !== prev.signals ||
		s.hiddenIds !== prev.hiddenIds ||
		s.recent !== prev.recent
	) {
		schedulePush();
	}
});
usePriorityStore.subscribe((s, prev) => {
	if (s.weights !== prev.weights) schedulePush();
});

// A pending change goes up before the app is put away.
AppState.addEventListener("change", (state) => {
	if (state !== "active" && timer) flush();
});

let lastUid: string | null = null;
useAuthStore.subscribe((state) => {
	const uid = state.session?.user.id ?? null;
	if (uid === lastUid) return;
	const was = lastUid;
	lastUid = uid;
	if (uid) {
		void reconcileTaste(uid);
	} else if (was !== null && state.hydrated) {
		// Sign-out: the taste was the account's, and it is safe with it.
		if (timer) clearTimeout(timer);
		timer = null;
		syncedFor = null;
		applying = true;
		try {
			useFeedSession.getState().clearSignals();
			usePriorityStore.setState({ weights: defaultWeights() });
		} finally {
			applying = false;
		}
	}
});
