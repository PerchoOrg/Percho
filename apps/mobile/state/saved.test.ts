/**
 * Saved store v3 — the server-backed contract. What needs proving:
 *
 *   1. The sign-in gate lives in `toggle` (signed out → route to /auth, no
 *      local mutation — an unsynced save must never exist).
 *   2. Optimistic writes revert when the server says no.
 *   3. `syncSaved` pushes pre-account local saves exactly ONCE (`migratedAt`),
 *      then adopts the server list, newest first.
 *   4. Sign-out clears the list (it belongs to the account, not the device).
 *
 * `lib/supabase` is mocked with a tiny in-memory table pair; `expo-router`
 * with a spy. Everything else is the real store.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const routerPush = vi.fn();
vi.mock("expo-router", () => ({
	router: { push: (p: string) => routerPush(p) },
}));

type Row = Record<string, string>;
const db: { saved_listings: Row[]; saved_communities: Row[] } = {
	saved_listings: [],
	saved_communities: [],
};
let insertError: { code: string; message: string } | null = null;
let clock = 0;

function table(name: keyof typeof db) {
	return {
		insert: async (row: Row) => {
			if (insertError) return { error: insertError };
			db[name].push({ ...row, created_at: `2026-09-04T00:00:0${clock++}Z` });
			return { error: null };
		},
		delete: () => {
			const filters: Array<[string, string]> = [];
			const builder = {
				eq(col: string, val: string) {
					filters.push([col, val]);
					return builder;
				},
				// biome-ignore lint/suspicious/noThenProperty: supabase-js query builders ARE thenables — `.delete().eq().eq()` is awaited directly in the store, so the mock must be awaitable the same way.
				then(resolve: (v: { error: null }) => void) {
					db[name] = db[name].filter(
						(r) => !filters.every(([col, val]) => r[col] === val),
					);
					resolve({ error: null });
				},
			};
			return builder;
		},
		select: () => ({
			eq: async (col: string, val: string) => ({
				data: db[name].filter((r) => r[col] === val),
				error: null,
			}),
		}),
	};
}

vi.mock("../lib/supabase", () => ({
	supabase: () => ({ from: (name: string) => table(name as keyof typeof db) }),
}));

import { useAuthStore } from "./auth";
import {
	type SavedItem,
	forgetPendingSave,
	syncSaved,
	useSavedStore,
	withAreas,
} from "./saved";

const flush = () => new Promise((r) => setTimeout(r, 0));

function signIn(uid: string) {
	useAuthStore.setState({
		session: { user: { id: uid } } as never,
		hydrated: true,
	});
}

beforeEach(async () => {
	db.saved_listings = [];
	db.saved_communities = [];
	insertError = null;
	clock = 0;
	routerPush.mockClear();
	forgetPendingSave();
	vi.restoreAllMocks();
	useAuthStore.setState({ session: null, hydrated: true });
	useSavedStore.setState({ items: [], hydrated: true, migratedAt: null });
	await flush();
	// The auth subscription reacted to the resets above; start each test clean.
	useSavedStore.setState({ items: [], migratedAt: null });
});

describe("toggle, signed out", () => {
	it("routes to /auth and does not save", () => {
		const result = useSavedStore.getState().toggle("l1", "listing");
		expect(result).toBe(false);
		expect(useSavedStore.getState().items).toEqual([]);
		expect(routerPush).toHaveBeenCalledWith("/auth");
	});

	it("gates area entries too (phase313)", () => {
		expect(useSavedStore.getState().toggle("a1", "area")).toBe(false);
		expect(useSavedStore.getState().items).toEqual([]);
		expect(routerPush).toHaveBeenCalledWith("/auth");
	});
});

describe("a heart while signed out (phase1191)", () => {
	const settle = async () => {
		for (let i = 0; i < 6; i++) await flush();
	};

	it("is made once the account's list is back, and its like with it", async () => {
		const onSaved = vi.fn();
		expect(useSavedStore.getState().toggle("c1", "community", onSaved)).toBe(
			false,
		);
		expect(useSavedStore.getState().items).toEqual([]);
		signIn("u1");
		await settle();
		expect(useSavedStore.getState().isSaved("c1")).toBe(true);
		expect(db.saved_communities).toEqual([
			expect.objectContaining({ user_id: "u1", community_id: "c1" }),
		]);
		expect(onSaved).toHaveBeenCalledTimes(1);
	});

	it("is not taken away when the account already had it", async () => {
		db.saved_communities.push({
			user_id: "u1",
			community_id: "c1",
			created_at: "2026-09-05T00:00:00Z",
		});
		const onSaved = vi.fn();
		useSavedStore.getState().toggle("c1", "community", onSaved);
		signIn("u1");
		await settle();
		expect(useSavedStore.getState().isSaved("c1")).toBe(true);
		expect(onSaved).not.toHaveBeenCalled();
	});

	it("is dropped after ten minutes", async () => {
		const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
		const onSaved = vi.fn();
		useSavedStore.getState().toggle("c1", "community", onSaved);
		now.mockReturnValue(1_000_000 + 11 * 60 * 1000);
		signIn("u1");
		await settle();
		expect(useSavedStore.getState().isSaved("c1")).toBe(false);
		expect(onSaved).not.toHaveBeenCalled();
	});
});

describe("toggle, signed in", () => {
	it("saves optimistically and writes the user's row", async () => {
		signIn("u1");
		await flush();
		expect(useSavedStore.getState().toggle("l1", "listing")).toBe(true);
		expect(useSavedStore.getState().isSaved("l1")).toBe(true);
		await flush();
		expect(db.saved_listings).toEqual([
			expect.objectContaining({
				device_id: "u1",
				user_id: "u1",
				listing_id: "l1",
			}),
		]);
	});

	it("saves an area on this device only", async () => {
		signIn("u1");
		await flush();
		expect(useSavedStore.getState().toggle("a1", "area")).toBe(true);
		await flush();
		expect(useSavedStore.getState().items).toEqual([
			{ id: "a1", kind: "area" },
		]);
		expect(db.saved_listings).toEqual([]);
		expect(db.saved_communities).toEqual([]);
		expect(routerPush).not.toHaveBeenCalled();
	});

	it("unsave deletes the row", async () => {
		signIn("u1");
		await flush();
		useSavedStore.getState().toggle("c1", "community");
		await flush();
		useSavedStore.getState().toggle("c1", "community");
		await flush();
		expect(db.saved_communities).toEqual([]);
		expect(useSavedStore.getState().items).toEqual([]);
	});

	it("reverts the optimistic flip when the server refuses", async () => {
		signIn("u1");
		await flush();
		insertError = { code: "42501", message: "denied" };
		useSavedStore.getState().toggle("l1", "listing");
		expect(useSavedStore.getState().isSaved("l1")).toBe(true);
		await flush();
		expect(useSavedStore.getState().isSaved("l1")).toBe(false);
	});
});

describe("syncSaved", () => {
	it("pushes local saves once, then adopts the server list newest-first", async () => {
		useSavedStore.setState({
			items: [
				{ id: "local-l", kind: "listing" },
				{ id: "a1", kind: "area" },
			],
			migratedAt: null,
		});
		db.saved_communities.push({
			user_id: "u1",
			community_id: "remote-c",
			created_at: "2026-09-05T00:00:00Z",
		});

		await syncSaved("u1");

		// Local push happened…
		expect(db.saved_listings).toEqual([
			expect.objectContaining({ user_id: "u1", listing_id: "local-l" }),
		]);
		// …server list adopted (remote community is newer than the pushed row),
		// area entries kept device-local at the end.
		expect(useSavedStore.getState().items).toEqual([
			{ id: "remote-c", kind: "community" },
			{ id: "local-l", kind: "listing" },
			{ id: "a1", kind: "area" },
		]);
		expect(useSavedStore.getState().migratedAt).not.toBeNull();

		// A second sync must NOT re-push (the migration is one-time).
		db.saved_listings = [];
		await syncSaved("u1");
		expect(db.saved_listings).toEqual([]);
	});

	it("keeps a saved area where it stood among the rest", () => {
		const place = (id: string): SavedItem => ({ id, kind: "community" });
		const area = (id: string): SavedItem => ({ id, kind: "area" });
		expect(
			withAreas(
				// "new" was saved on another phone, "gone" taken off there.
				[place("new"), place("c2"), place("c1")],
				[area("a3"), place("c2"), area("a2"), place("gone"), place("c1")],
			).map((i) => i.id),
		).toEqual(["new", "a3", "c2", "a2", "c1"]);
		expect(withAreas([], [area("a1"), area("a2")])).toHaveLength(2);
	});
});

describe("auth subscription", () => {
	it("clears the list on sign-out", async () => {
		signIn("u1");
		await flush();
		useSavedStore.getState().toggle("l1", "listing");
		await flush();
		useAuthStore.setState({ session: null, hydrated: true });
		await flush();
		expect(useSavedStore.getState().items).toEqual([]);
	});
});
