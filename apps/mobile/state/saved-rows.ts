/**
 * What each saved id resolved to — the Saved tab's cards, kept (phase465).
 *
 * Owner: 「点击saved 页面要加载几秒」. The saved store keeps ids only, and the
 * tab used to resolve every one from its detail endpoint when it first opened
 * — 1.5–2.5 s a request, measured on production — so the tab opened on
 * spinners. Two things change that:
 *
 *   · the resolved rows are kept on the device, so the tab draws what it knew
 *     last time at once, and
 *   · they are fetched when the saved list is known (launch, sign-in, a new
 *     save), not when the tab opens — in the background, so nothing waits.
 *
 * All the communities in one request and all the homes in another (phase1595).
 * Each was asked for alone until then, by its whole page: at every launch 13
 * requests for 13 saves, in the same second as the feed's own.
 *
 * A kept row is a picture of the past, so it is fetched again once per launch
 * and whenever the tab opens on one older than `FRESH_MS`; the kept one stays
 * on screen until the new one lands, and through a failed fetch.
 *
 * Saved AREAS resolve from the feed pool, not a detail endpoint; the tab hands
 * what it worked out to `keepArea` so those open at once as well.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import type { PlaceGlance } from "@percho/shared/glance";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { savedPlacesUrl } from "../lib/api/base";
import { type PlaceLines, communityLines, homeLines } from "../lib/place/lines";
import { formatPrice, specsLine } from "../lib/saved/rows";
import type { ShelfEntry } from "../lib/saved/shelves";
import { type SavedItem, type SavedKind, useSavedStore } from "./saved";

/** What one saved id resolved to. */
export type SavedRow =
	| { status: "loading" }
	| {
			status: "ready";
			title: string;
			sub: string;
			/** The city — the shelf this save belongs on. */
			place: string;
			thumbUrl?: string;
			href: string;
			mlsNumber?: string;
			/**
			 * Name, where, figures (phase958). Absent on a row kept from an
			 * older build until it is fetched again — once a launch.
			 */
			lines?: PlaceLines;
			center?: { lat: number; lng: number };
	  }
	| { status: "gone" }
	| { status: "error" };

/** How long a fetched row is taken as current. */
const FRESH_MS = 5 * 60 * 1000;

interface SavedRowsState {
	rows: Record<string, SavedRow>;
	/** Saved areas as the tab last drew them, by saved id. */
	areas: Record<string, ShelfEntry>;
}

/**
 * The shelf a save lands on.
 *
 * A blank `city` is rare but real, and without this it would produce an
 * unnamed shelf — or worse, fall into `unplaced` and sit under a spinner that
 * never resolves, because the row IS ready. One named bucket is honest and
 * keeps the save reachable.
 */
function placeOf(city: string | undefined): string {
	return city?.trim() || "Elsewhere";
}

interface HomeAnswer {
	id: string;
	address: string;
	city: string;
	state: string;
	price?: number;
	beds?: number;
	baths?: number;
	sqft?: number;
	thumbUrl?: string;
	mlsNumber?: string;
}

interface CommunityAnswer {
	id: string;
	slug: string;
	name: string;
	city: string;
	state: string;
	heroUrl?: string;
	center?: { lat: number; lng: number };
	glance?: PlaceGlance;
	priceRange?: CommunityProfile["priceRange"];
}

function homeRow(d: HomeAnswer): SavedRow {
	const price = formatPrice(d.price);
	const specs = specsLine(d.beds, d.baths, d.sqft);
	return {
		status: "ready",
		title: price ?? d.address,
		// The card is already under its town, so the sub-line spends its
		// width on what distinguishes this home from the one beside it.
		sub: specs ?? d.address,
		place: placeOf(d.city),
		...(d.thumbUrl ? { thumbUrl: d.thumbUrl } : {}),
		href: `/listing/${d.id}`,
		...(d.mlsNumber ? { mlsNumber: d.mlsNumber } : {}),
		lines: homeLines(d),
	};
}

function communityRow(d: CommunityAnswer): SavedRow {
	const place = d.glance?.place;
	return {
		status: "ready",
		title: d.name,
		// The line above its feed card, "Suwanee, GA · Forsyth County".
		sub: place
			? [place.lead, place.rest].filter(Boolean).join(" · ")
			: [d.city, d.state].filter(Boolean).join(", "),
		place: placeOf(d.city),
		...(d.heroUrl ? { thumbUrl: d.heroUrl } : {}),
		href: `/community/${d.slug}`,
		lines: communityLines(d),
		...(d.center ? { center: d.center } : {}),
	};
}

/** The most ids one request may carry (`SUMMARY_IDS_LIMIT` on the server). */
const A_REQUEST = 24;

type AskedKind = Exclude<SavedKind, "area">;

/** The rows of these saves, all of one kind; one that is not answered is gone. */
async function fetchRows(
	kind: AskedKind,
	ids: readonly string[],
): Promise<Map<string, SavedRow>> {
	try {
		const res = await fetch(savedPlacesUrl(kind, ids));
		if (!res.ok) throw new Error(String(res.status));
		const body = (await res.json()) as {
			communities?: CommunityAnswer[];
			listings?: HomeAnswer[];
		};
		const rows =
			kind === "listing"
				? body.listings?.map((d) => [d.id, homeRow(d)] as const)
				: body.communities?.map((d) => [d.id, communityRow(d)] as const);
		// Not an answer: nothing may be taken for gone by it.
		if (!rows) throw new Error("no places in the answer");
		const found = new Map<string, SavedRow>(rows);
		return new Map(ids.map((id) => [id, found.get(id) ?? { status: "gone" }]));
	} catch {
		return new Map(ids.map((id) => [id, { status: "error" }]));
	}
}

export const useSavedRowsStore = create<SavedRowsState>()(
	persist((): SavedRowsState => ({ rows: {}, areas: {} }), {
		name: "percho-v3:saved-rows:v1",
		storage: createJSONStorage(() => AsyncStorage),
		// Only what is worth drawing next launch: a spinner or a failure is not.
		partialize: (s) => ({
			rows: Object.fromEntries(
				Object.entries(s.rows).filter(([, r]) => r.status === "ready"),
			),
			areas: s.areas,
		}),
	}),
);

/** When each row was last fetched, this launch. Kept rows start stale. */
const fetchedAt = new Map<string, number>();
const inFlight = new Set<string>();

function isSaved(id: string): boolean {
	return useSavedStore.getState().items.some((x) => x.id === id);
}

/**
 * Fetch these rows and keep them. A row already on screen stays there until
 * the answer lands, and through a failed fetch — last known beats "couldn't
 * load".
 */
async function loadRows(kind: AskedKind, ids: readonly string[]) {
	const put = (rows: Iterable<readonly [string, SavedRow]>) =>
		useSavedRowsStore.setState((s) => ({
			rows: { ...s.rows, ...Object.fromEntries(rows) },
		}));
	const had = useSavedRowsStore.getState().rows;
	// A failed row that is asked for again shows that it is trying.
	const failed = ids.filter((id) => had[id]?.status === "error");
	if (failed.length > 0) put(failed.map((id) => [id, { status: "loading" }]));
	for (const id of ids) inFlight.add(id);
	const answer = await fetchRows(kind, ids);
	for (const id of ids) inFlight.delete(id);
	const { rows } = useSavedRowsStore.getState();
	const now = Date.now();
	const landed: [string, SavedRow][] = [];
	for (const [id, row] of answer) {
		// Removed while its fetch was out: it must not come back.
		if (!isSaved(id)) continue;
		if (row.status === "error") {
			if (rows[id]?.status !== "ready") landed.push([id, row]);
			continue;
		}
		fetchedAt.set(id, now);
		landed.push([id, row]);
	}
	if (landed.length > 0) put(landed);
}

/**
 * Bring the kept rows in line with the saved list: drop what is no longer
 * saved (a removal, a sign-out — the next person must not see them), fetch
 * what is missing, failed or older than `FRESH_MS`. Runs whenever the list
 * changes, when the Saved tab opens and on its "Retry"; cheap when
 * there is nothing to do.
 */
export function refreshSavedRows(): void {
	if (!useSavedRowsStore.persist.hasHydrated()) return;
	const { items, hydrated } = useSavedStore.getState();
	if (!hydrated) return;

	const saved = new Set(items.map((i) => i.id));
	// A removed save forgets when it was fetched: put back within FRESH_MS it
	// was skipped below and sat with no row, a spinner, once the tab let go
	// of the card it had kept (phase1191).
	for (const id of fetchedAt.keys()) if (!saved.has(id)) fetchedAt.delete(id);
	const { rows, areas } = useSavedRowsStore.getState();
	const stale = (kept: Record<string, unknown>) =>
		Object.keys(kept).some((id) => !saved.has(id));
	if (stale(rows) || stale(areas)) {
		const keep = <T>(kept: Record<string, T>) =>
			Object.fromEntries(Object.entries(kept).filter(([id]) => saved.has(id)));
		useSavedRowsStore.setState({ rows: keep(rows), areas: keep(areas) });
	}

	const now = Date.now();
	const due = (item: SavedItem) =>
		!inFlight.has(item.id) &&
		now - (fetchedAt.get(item.id) ?? Number.NEGATIVE_INFINITY) >= FRESH_MS;
	// Homes are fetched too: the tab draws them for every account since
	// phase562 (`useHomesOn`), and a home skipped here sat under a spinner
	// that never resolved (owner: 「saved 里homes一直loading不出来」).
	for (const kind of ["community", "listing"] as const) {
		const ids = items.filter((i) => i.kind === kind && due(i)).map((i) => i.id);
		for (let at = 0; at < ids.length; at += A_REQUEST)
			void loadRows(kind, ids.slice(at, at + A_REQUEST));
	}
}

/** Keep a saved area as the tab just drew it. No-op when nothing changed. */
export function keepArea(entry: ShelfEntry): void {
	const had = useSavedRowsStore.getState().areas[entry.id];
	if (had && JSON.stringify(had) === JSON.stringify(entry)) return;
	if (!isSaved(entry.id)) return;
	useSavedRowsStore.setState((s) => ({
		areas: { ...s.areas, [entry.id]: entry },
	}));
}

useSavedStore.subscribe(refreshSavedRows);
useSavedRowsStore.persist.onFinishHydration(refreshSavedRows);
