/**
 * Kept Saved rows (phase465). What needs proving:
 *
 *   1. A save's row is fetched when the saved list changes — before the tab.
 *   2. A fetched row is not fetched again while it is fresh.
 *   3. A failed refresh leaves the kept row on screen.
 *   4. Rows leave with their save: a removal, a sign-out.
 *   5. Only drawable rows are written to the device.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));
vi.mock("../lib/supabase", () => ({
	supabase: () => ({
		from: () => ({
			insert: async () => ({ error: null }),
			select: () => ({ eq: async () => ({ data: [], error: null }) }),
		}),
	}),
}));

import { useSavedStore } from "./saved";
import { keepArea, refreshSavedRows, useSavedRowsStore } from "./saved-rows";

const flush = () => new Promise((r) => setTimeout(r, 0));

let status = 200;
const fetchMock = vi.fn(async (url: string) => {
	const slug = url.split("/").pop() ?? "";
	return {
		status,
		ok: status === 200,
		json: async () => ({
			slug,
			name: `Name of ${slug}`,
			city: "Suwanee",
			state: "GA",
			heroUrl: `https://img/${slug}.jpg`,
		}),
	};
});
vi.stubGlobal("fetch", fetchMock);

let n = 0;
/** A fresh id per test: freshness is remembered per id for the launch. */
const nextId = () => `c${n++}`;

beforeEach(async () => {
	await flush();
	status = 200;
	useSavedStore.setState({ items: [], hydrated: true });
	useSavedRowsStore.setState({ rows: {}, areas: {} });
	await flush();
	fetchMock.mockClear();
});

describe("saved rows", () => {
	it("fetches a row when the save appears, and keeps it", async () => {
		const id = nextId();
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(useSavedRowsStore.getState().rows[id]).toMatchObject({
			status: "ready",
			title: `Name of ${id}`,
			place: "Suwanee",
			href: `/community/${id}`,
		});
	});

	it("does not fetch a fresh row again", async () => {
		const id = nextId();
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		refreshSavedRows();
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("keeps the last known row through a failed refresh", async () => {
		const id = nextId();
		// A row kept from an earlier launch: on screen, never fetched this one.
		useSavedRowsStore.setState({
			rows: {
				[id]: {
					status: "ready",
					title: "Kept",
					sub: "",
					place: "X",
					href: "/",
				},
			},
		});
		status = 500;
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(useSavedRowsStore.getState().rows[id]).toMatchObject({
			title: "Kept",
		});
	});

	it("marks a save the server no longer has as gone", async () => {
		const id = nextId();
		status = 404;
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		expect(useSavedRowsStore.getState().rows[id]).toEqual({ status: "gone" });
	});

	it("drops rows and areas whose save is gone", async () => {
		const id = nextId();
		useSavedStore.setState({
			items: [
				{ id, kind: "community" },
				{ id: "area:x", kind: "area" },
			],
		});
		keepArea({ id: "area:x", kind: "area", place: "Suwanee" });
		await flush();
		expect(useSavedRowsStore.getState().areas["area:x"]).toBeDefined();
		// Sign-out empties the list; the next person must not see these.
		useSavedStore.setState({ items: [] });
		await flush();
		expect(useSavedRowsStore.getState()).toMatchObject({ rows: {}, areas: {} });
	});

	it("fetches a save again when it is removed and put back (phase1191)", async () => {
		const id = nextId();
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		useSavedStore.setState({ items: [] });
		await flush();
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(useSavedRowsStore.getState().rows[id]).toMatchObject({
			status: "ready",
		});
	});

	it("does not bring back a save removed while its fetch was out", async () => {
		const id = nextId();
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		useSavedStore.setState({ items: [] });
		await flush();
		expect(useSavedRowsStore.getState().rows[id]).toBeUndefined();
	});

	it("writes only drawable rows to the device", () => {
		const partialize = useSavedRowsStore.persist.getOptions().partialize;
		const kept = partialize?.({
			rows: {
				a: { status: "ready", title: "A", sub: "", place: "X", href: "/" },
				b: { status: "error" },
				c: { status: "loading" },
			},
			areas: {},
		}) as { rows: Record<string, unknown> };
		expect(Object.keys(kept.rows)).toEqual(["a"]);
	});
});
