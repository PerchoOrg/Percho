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
/** Ids the server has no page for any more. */
let gone: string[] = [];
const fetchMock = vi.fn(async (url: string) => {
	const { pathname, searchParams } = new URL(url);
	const ids = (searchParams.get("ids") ?? "")
		.split(",")
		.filter((id) => !gone.includes(id));
	const at = { city: "Suwanee", state: "GA" };
	return {
		status,
		ok: status === 200,
		json: async () =>
			pathname.endsWith("/listings")
				? {
						listings: ids.map((id) => ({
							...at,
							id,
							address: `${id} Main St`,
							price: 535000,
						})),
					}
				: {
						communities: ids.map((id) => ({
							...at,
							id,
							slug: `slug-${id}`,
							name: `Name of ${id}`,
							heroUrl: `https://img/${id}.jpg`,
							priceRange: { lo: 500000, hi: 700000 },
						})),
					},
	};
});
vi.stubGlobal("fetch", fetchMock);

let n = 0;
/** A fresh id per test: freshness is remembered per id for the launch. */
const nextId = () => `c${n++}`;

beforeEach(async () => {
	await flush();
	status = 200;
	gone = [];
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
			href: `/community/slug-${id}`,
			thumbUrl: `https://img/${id}.jpg`,
			lines: { where: "Suwanee, GA", price: "$500K–$700K" },
		});
	});

	it("asks for all the communities at once and all the homes at once (phase1595)", async () => {
		const places = [nextId(), nextId(), nextId()];
		const homes = [nextId(), nextId()];
		useSavedStore.setState({
			items: [
				...places.map((id) => ({ id, kind: "community" as const })),
				...homes.map((id) => ({ id, kind: "listing" as const })),
				{ id: "area:city:x", kind: "area" },
			],
		});
		await flush();
		expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
			expect.stringContaining(`/communities?ids=${places.join(",")}`),
			expect.stringContaining(`/listings?ids=${homes.join(",")}`),
		]);
		const { rows } = useSavedRowsStore.getState();
		expect(Object.keys(rows).sort()).toEqual([...places, ...homes].sort());
		expect(rows[homes[0] ?? ""]).toMatchObject({
			status: "ready",
			title: "$535,000",
			href: `/listing/${homes[0]}`,
		});
	});

	it("asks 24 at a time, the most the server answers", async () => {
		const ids = Array.from({ length: 50 }, nextId);
		useSavedStore.setState({
			items: ids.map((id) => ({ id, kind: "community" })),
		});
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(Object.keys(useSavedRowsStore.getState().rows)).toHaveLength(50);
	});

	it("asks for a new save alone, not for those just read", async () => {
		const [a, b] = [nextId(), nextId()];
		useSavedStore.setState({ items: [{ id: a, kind: "community" }] });
		await flush();
		useSavedStore.setState({
			items: [
				{ id: b, kind: "community" },
				{ id: a, kind: "community" },
			],
		});
		await flush();
		expect(fetchMock.mock.calls.at(-1)?.[0]).toMatch(new RegExp(`ids=${b}$`));
	});

	it("tries every failed row again on one Retry", async () => {
		const ids = [nextId(), nextId()];
		status = 500;
		useSavedStore.setState({
			items: ids.map((id) => ({ id, kind: "community" })),
		});
		await flush();
		expect(Object.values(useSavedRowsStore.getState().rows)).toEqual([
			{ status: "error" },
			{ status: "error" },
		]);
		status = 200;
		refreshSavedRows();
		expect(useSavedRowsStore.getState().rows[ids[0] ?? ""]).toEqual({
			status: "loading",
		});
		await flush();
		for (const id of ids)
			expect(useSavedRowsStore.getState().rows[id]?.status).toBe("ready");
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
		const [id, still] = [nextId(), nextId()];
		gone = [id];
		useSavedStore.setState({
			items: [
				{ id, kind: "community" },
				{ id: still, kind: "community" },
			],
		});
		await flush();
		const { rows } = useSavedRowsStore.getState();
		expect(rows[id]).toEqual({ status: "gone" });
		expect(rows[still]?.status).toBe("ready");
	});

	it("takes nothing for gone from an answer that is not one", async () => {
		const id = nextId();
		fetchMock.mockResolvedValueOnce({
			status: 200,
			ok: true,
			json: async () => ({}) as never,
		});
		useSavedStore.setState({ items: [{ id, kind: "community" }] });
		await flush();
		expect(useSavedRowsStore.getState().rows[id]).toEqual({ status: "error" });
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
