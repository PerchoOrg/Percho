/**
 * Saved store — the card bookmark's target and the Saved tab's data.
 *
 * ── v3 (phase B, store launch): the server is the truth ─────────────────────
 *
 * Saving now requires an account (owner 2026-09-04: accounts are in v1, and
 * saves sync across devices). Rows live in `saved_listings` /
 * `saved_communities` — the tables baseline 0016 built for exactly this
 * moment — written directly with the anon client under RLS
 * (`user_id = auth.uid()`). An authenticated save sets
 * `device_id = user_id`, so the existing (device_id, item_id) primary key
 * dedupes per USER: the same account on two phones cannot double-save.
 *
 * The local list stays, demoted to a write-through cache: it renders the
 * Saved tab instantly and keeps the tab honest offline. On sign-in it is
 * reconciled — pre-account local saves are pushed up ONCE (`migratedAt`
 * guards the push, otherwise a stale device cache would resurrect saves the
 * user deliberately removed elsewhere) — then replaced by the server list.
 * On sign-out it clears: another person signing in on this phone must not
 * inherit the list.
 *
 * `kind: "area"` never reaches the server — there is no table for it — so
 * area entries stay device-local. They still need an account since phase313
 * (owner: "iOS 保存区域（县）仍然不用登录 - 改"): every save is gated the same
 * way, and they clear on sign-out with the rest of the list.
 *
 * ── v2 (phase116): entries carry their kind ─────────────────────────────────
 *
 * v1 stored bare listing ids. Persisted v1 arrays migrate as
 * `kind: "listing"` — the feed only ever routed listing saves into the store,
 * so that is what those ids are.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { supabase } from "../lib/supabase";
import { trackUsage } from "../lib/usage/track";
import { useAuthStore } from "./auth";

/** What a saved id points at — which detail surface can resolve it. */
export type SavedKind = "listing" | "community" | "area";

export interface SavedItem {
	id: string;
	kind: SavedKind;
}

interface SavedState {
	/** Saved entries, most recent first. */
	items: readonly SavedItem[];
	hydrated: boolean;
	/** ISO timestamp of the one-time local→server push. Null = not yet run. */
	migratedAt: string | null;
	/**
	 * Toggle an entry's saved state. Returns the new state. Signed out, any
	 * kind routes to the sign-in screen instead of toggling — the gate
	 * lives HERE so every bookmark in the app (five call sites and counting)
	 * gets it without repeating itself. The save waits for the sign-in and is
	 * made then (`pendingSave`); `onSaved` runs when it is — a caller's like.
	 * `name` is the place's, where the caller has it: sign-in says what it
	 * is keeping (`pendingSaveName`, phase1514).
	 */
	toggle: (
		id: string,
		kind: SavedKind,
		onSaved?: () => void,
		name?: string,
	) => boolean;
	isSaved: (id: string) => boolean;
}

const TABLE: Record<
	Exclude<SavedKind, "area">,
	{ table: string; column: string }
> = {
	listing: { table: "saved_listings", column: "listing_id" },
	community: { table: "saved_communities", column: "community_id" },
};

/** Insert one save. Duplicate (23505) is success: the row is there. */
async function pushSave(uid: string, item: SavedItem): Promise<void> {
	if (item.kind === "area") return;
	const { table, column } = TABLE[item.kind];
	const { error } = await supabase()
		.from(table)
		.insert({ device_id: uid, user_id: uid, [column]: item.id });
	if (error && error.code !== "23505") throw new Error(error.message);
}

async function pushRemove(uid: string, item: SavedItem): Promise<void> {
	if (item.kind === "area") return;
	const { table, column } = TABLE[item.kind];
	const { error } = await supabase()
		.from(table)
		.delete()
		.eq("user_id", uid)
		.eq(column, item.id);
	if (error) throw new Error(error.message);
}

async function fetchServerItems(uid: string): Promise<SavedItem[]> {
	const rows: Array<SavedItem & { created_at: string }> = [];
	for (const kind of ["listing", "community"] as const) {
		const { table, column } = TABLE[kind];
		// `select("*")` over an interpolated column list: the untyped client's
		// template-literal parser rejects dynamic strings at compile time.
		const { data, error } = await supabase()
			.from(table)
			.select("*")
			.eq("user_id", uid);
		if (error) throw new Error(error.message);
		for (const row of (data ?? []) as Array<Record<string, string>>) {
			const id = row[column];
			const created_at = row.created_at;
			if (id && created_at) rows.push({ id, kind, created_at });
		}
	}
	rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
	return rows.map(({ id, kind }) => ({ id, kind }));
}

/**
 * A heart tapped while signed out (phase1191). Since phase1083 a buyer meets
 * the sign-in screen first at their first save, and the save was lost on the
 * way: they came back to an unlit heart and had to tap it again. It waits
 * here — not in `items`, which only ever holds what the server has — and is
 * made once the account's list is back (`syncSaved`). Only the last one, and
 * for ten minutes: a sign-in long after was not for this heart.
 */
let pendingSave: {
	item: SavedItem;
	onSaved: (() => void) | null;
	name: string | null;
	at: number;
} | null = null;
const PENDING_MS = 10 * 60 * 1000;

/** The name of the place whose heart is waiting for an account, if it was given. */
export function pendingSaveName(): string | null {
	if (!pendingSave || Date.now() - pendingSave.at > PENDING_MS) return null;
	return pendingSave.name;
}

/** Forget a waiting save. Exported for tests. */
export function forgetPendingSave(): void {
	pendingSave = null;
}

function makePendingSave(): void {
	const waiting = pendingSave;
	pendingSave = null;
	if (!waiting || Date.now() - waiting.at > PENDING_MS) return;
	const saved = useSavedStore.getState();
	if (saved.isSaved(waiting.item.id)) return;
	if (saved.toggle(waiting.item.id, waiting.item.kind)) waiting.onSaved?.();
}

export const useSavedStore = create<SavedState>()(
	persist(
		(set, get) => ({
			items: [],
			hydrated: false,
			migratedAt: null,
			toggle: (id, kind, onSaved, name) => {
				const before = get().items;
				const has = before.some((x) => x.id === id);
				const uid = useAuthStore.getState().session?.user.id;
				// Signed out, nothing saves — send the user to sign in instead
				// (areas too since phase313, though they stay on this device).
				// The save waits for the account (`pendingSave`).
				if (!uid) {
					if (!has)
						pendingSave = {
							item: { id, kind },
							onSaved: onSaved ?? null,
							name: name ?? null,
							at: Date.now(),
						};
					router.push("/auth");
					return has;
				}

				const items = has
					? before.filter((x) => x.id !== id)
					: [{ id, kind }, ...before];
				set({ items });
				trackUsage({ type: "save", id, kind, on: !has });

				if (uid && kind !== "area") {
					const op = has
						? pushRemove(uid, { id, kind })
						: pushSave(uid, { id, kind });
					op.catch(() => {
						// Server said no — the optimistic flip was wrong; put it back.
						set({ items: before });
					});
				}
				return !has;
			},
			isSaved: (id) => get().items.some((x) => x.id === id),
		}),
		{
			name: "percho-v3:saved:v1",
			version: 3,
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) =>
				s.items.length === 0 && s.migratedAt === null
					? {}
					: { items: s.items, migratedAt: s.migratedAt },
			migrate: (persisted) => {
				const old = persisted as { ids?: unknown };
				if (Array.isArray(old?.ids)) {
					return {
						items: old.ids
							.filter((id): id is string => typeof id === "string")
							.map((id) => ({ id, kind: "listing" as const })),
					};
				}
				// v2 → v3 adds fields with defaults; the shape passes through.
				return persisted as Partial<SavedState>;
			},
			onRehydrateStorage: () => () => {
				useSavedStore.setState({ hydrated: true });
			},
		},
	),
);

/** Resolves once the persisted state is back from AsyncStorage. */
function savedHydrated(): Promise<void> {
	if (useSavedStore.getState().hydrated) return Promise.resolve();
	return new Promise((resolve) => {
		const unsub = useSavedStore.subscribe((s) => {
			if (s.hydrated) {
				unsub();
				resolve();
			}
		});
	});
}

/**
 * The server's list with the saved areas back in it, each over the save it
 * stood over on this phone: the server holds none, and they were put at the
 * foot at every launch, a city saved yesterday under everything (phase1600).
 */
export function withAreas(
	server: readonly SavedItem[],
	local: readonly SavedItem[],
): SavedItem[] {
	const out = [...server];
	let below = out.length;
	for (const item of [...local].reverse()) {
		if (item.kind === "area") {
			out.splice(below, 0, item);
			continue;
		}
		const at = out.findIndex((x) => x.id === item.id);
		if (at !== -1) below = at;
	}
	return out;
}

/**
 * Reconcile with the server for a freshly signed-in user. Exported for tests;
 * fired by the auth subscription below. A network failure leaves the local
 * cache in place — the next sign-in state change retries.
 *
 * Waits for rehydration first: on a signed-in cold start the session can win
 * the race against AsyncStorage, and syncing over a not-yet-hydrated store
 * would both skip the one-time migration (items still []) and let the late
 * rehydrate stomp the fresh server list.
 */
export async function syncSaved(uid: string): Promise<void> {
	await savedHydrated();
	const { items, migratedAt } = useSavedStore.getState();

	if (migratedAt === null) {
		for (const item of items) {
			if (item.kind === "area") continue;
			await pushSave(uid, item).catch(() => {
				// One failed push must not strand the rest; the row is also
				// recoverable — the item is still in the local list.
			});
		}
		useSavedStore.setState({ migratedAt: new Date().toISOString() });
	}

	try {
		const server = await fetchServerItems(uid);
		useSavedStore.setState({
			items: withAreas(server, useSavedStore.getState().items),
		});
	} catch {
		// Offline sync failure: keep showing the cache.
	}
	makePendingSave();
}

/** The account's list as it comes in after a sign-in; done when none is on its way. */
let syncing: Promise<void> = Promise.resolve();
/** A heart set while it comes in would be lost to it: wait here first (phase1643). */
export const savedSynced = (): Promise<void> => syncing;

let lastUid: string | null = null;
useAuthStore.subscribe((state) => {
	const uid = state.session?.user.id ?? null;
	if (uid === lastUid) return;
	lastUid = uid;
	if (uid) {
		syncing = syncSaved(uid);
	} else if (state.hydrated) {
		// Sign-out (not cold start): the list belongs to the account, not the
		// device. Keep `migratedAt` — the one-time push already happened.
		useSavedStore.setState({ items: [] });
	}
});
