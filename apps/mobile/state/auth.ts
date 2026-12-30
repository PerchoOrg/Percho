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
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase } from "../lib/supabase";

interface AuthState {
	session: Session | null;
	hydrated: boolean;
	/** An account has been signed in on this phone before. */
	returning: boolean;
}

export const useAuthStore = create<AuthState>(() => ({
	session: null,
	hydrated: false,
	returning: false,
}));

const RETURNING_KEY = "percho-v3:signed-in-before:v1";

function noteSignedIn(session: Session | null): void {
	if (!session || useAuthStore.getState().returning) return;
	useAuthStore.setState({ returning: true });
	AsyncStorage.setItem(RETURNING_KEY, "1").catch(() => {});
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
