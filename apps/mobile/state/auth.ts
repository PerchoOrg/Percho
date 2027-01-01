/**
 * Auth session mirror — the ONE place the app reads "who is signed in".
 *
 * supabase-js already persists and refreshes the session in AsyncStorage
 * (`lib/supabase.ts`); duplicating tokens into another persisted store would
 * create two sources of truth that drift. So this store is NOT persisted —
 * it is a live mirror of the client's session, filled by `initAuth()` once at
 * app start and kept current by `onAuthStateChange`.
 *
 * `hydrated` is false until the initial `getSession()` read returns, so
 * screens can tell "signed out" apart from "not yet known" (same pattern as
 * every persisted store here).
 *
 * `returning` IS kept on the phone (phase1514), and is no token: whether an
 * account has ever been signed in here. Sign-in opens on its form for such a
 * phone and on "Create account" for one that never has (`app/auth.tsx`).
 *
 * `lastWay` is kept beside it (phase1657): the way in used here last, which
 * the sign-in form then has on top (`wayOnTop` in `lib/auth-form.ts`). A way
 * in, not a person: no name and no address stay behind on a phone.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { type WayIn, onlyWayIn } from "../lib/auth-form";
import { supabase } from "../lib/supabase";

interface AuthState {
	session: Session | null;
	hydrated: boolean;
	/** An account has been signed in on this phone before. */
	returning: boolean;
	/** The way in used on this phone last. */
	lastWay: WayIn | null;
}

export const useAuthStore = create<AuthState>(() => ({
	session: null,
	hydrated: false,
	returning: false,
	lastWay: null,
}));

const RETURNING_KEY = "percho-v3:signed-in-before:v1";

function noteSignedIn(session: Session | null): void {
	if (!session || useAuthStore.getState().returning) return;
	useAuthStore.setState({ returning: true });
	AsyncStorage.setItem(RETURNING_KEY, "1").catch(() => {});
}

const LAST_WAY_KEY = "percho-v3:last-way-in:v1";

/** A sign-in went through this way; null forgets it, with a deleted account. */
export function noteWayIn(way: WayIn | null): void {
	useAuthStore.setState({ lastWay: way });
	(way
		? AsyncStorage.setItem(LAST_WAY_KEY, way)
		: AsyncStorage.removeItem(LAST_WAY_KEY)
	).catch(() => {});
}

async function readWayIn(): Promise<void> {
	const kept = await AsyncStorage.getItem(LAST_WAY_KEY);
	const way =
		kept === "apple" || kept === "google" || kept === "password"
			? kept
			: onlyWayIn(
					(await supabase().auth.getSession()).data.session?.user.app_metadata
						.providers,
				);
	// A sign-in may have gone through while this was read: that one is later.
	if (!way || useAuthStore.getState().lastWay) return;
	if (kept) useAuthStore.setState({ lastWay: way });
	else noteWayIn(way);
}

let started = false;

/**
 * Idempotent; called from the root layout. Split from the store definition so
 * importing `useAuthStore` (e.g. in tests) never touches the network.
 */
export function initAuth(): void {
	if (started) return;
	started = true;
	AsyncStorage.getItem(RETURNING_KEY)
		.then((v) => {
			if (v === "1") useAuthStore.setState({ returning: true });
		})
		.catch(() => {});
	readWayIn().catch(() => {});
	supabase()
		.auth.getSession()
		.then(({ data }) => {
			useAuthStore.setState({ session: data.session, hydrated: true });
			noteSignedIn(data.session);
		})
		.catch(() => {
			// A failed read means "no usable session", not "crash the app".
			useAuthStore.setState({ session: null, hydrated: true });
		});
	supabase().auth.onAuthStateChange((_event, session) => {
		useAuthStore.setState({ session, hydrated: true });
		noteSignedIn(session);
	});
}
