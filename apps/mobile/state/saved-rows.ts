import type { CommunityProfile } from "@percho/shared/community-profile";
import type { PlaceGlance } from "@percho/shared/glance";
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
 * A kept row is a picture of the past, so it is fetched again once per launch
 * and whenever the tab opens on one older than `FRESH_MS`; the kept one stays
 * on screen until the new one lands, and through a failed fetch.
 *
 * Saved AREAS resolve from the feed pool, not a detail endpoint; the tab hands
 * what it worked out to `keepArea` so those open at once as well.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { communityDetailUrl, listingDetailUrl } from "../lib/api/base";
import { type PlaceLines, communityLines, homeLines } from "../lib/place/lines";
import { formatPrice, specsLine } from "../lib/saved/rows";
import type { ShelfEntry } from "../lib/saved/shelves";
import { type SavedItem, useSavedStore } from "./saved";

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

/** Resolve one saved listing/community id to a row via its detail endpoint. */
async function fetchRow(item: SavedItem): Promise<SavedRow> {
	const url =
		item.kind === "listing"
			? listingDetailUrl(item.id)
			: communityDetailUrl(item.id);
	try {
		const res = await fetch(url);
		if (res.status === 404) return { status: "gone" };
		if (!res.ok) return { status: "error" };
		if (item.kind === "listing") {
			const d = (await res.json()) as {
				id: string;
				address: string;
				city: string;
				state: string;
				price?: number;
				beds?: number;
				baths?: number;
				sqft?: number;
				photos: { url: string }[];
				mlsNumber?: string;
			};
			const price = formatPrice(d.price);
			const specs = specsLine(d.beds, d.baths, d.sqft);
			return {
				status: "ready",
				title: price ?? d.address,
				// The card is already under its town, so the sub-line spends its
				// width on what distinguishes this home from the one beside it.
				sub: specs ?? d.address,
				place: placeOf(d.city),
				thumbUrl: d.photos[0]?.url,
				href: `/listing/${d.id}`,
				...(d.mlsNumber ? { mlsNumber: d.mlsNumber } : {}),
				lines: homeLines(d),
			};
		}
		const d = (await res.json()) as {
			slug: string;
			name: string;
			city: string;
			state: string;
			heroUrl: string;
			center?: { lat: number; lng: number };
			glance?: PlaceGlance;
			profile?: Pick<CommunityProfile, "priceRange">;
		};
		const place = d.glance?.place;
		const range = d.profile?.priceRange;
		return {
			status: "ready",
			title: d.name,
			// The line above its feed card, "Suwanee, GA · Forsyth County".
			sub: place
				? [place.lead, place.rest].filter(Boolean).join(" · ")
				: [d.city, d.state].filter(Boolean).join(", "),
			place: placeOf(d.city),
			thumbUrl: d.heroUrl,
			href: `/community/${d.slug}`,
			lines: communityLines({
				name: d.name,
				city: d.city,
				state: d.state,
				...(range ? { priceRange: range } : {}),
				...(d.glance ? { glance: d.glance } : {}),
			}),
			...(d.center ? { center: d.center } : {}),
		};
	} catch {
		return { status: "error" };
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
 * Fetch one row and keep it. A row already on screen stays there until the
 * answer lands, and through a failed fetch — last known beats "couldn't load".
 */
export async function loadSavedRow(item: SavedItem): Promise<void> {
	if (item.kind === "area" || inFlight.has(item.id)) return;
	inFlight.add(item.id);
	const put = (row: SavedRow) =>
		useSavedRowsStore.setState((s) => ({
			rows: { ...s.rows, [item.id]: row },
		}));
	// A retry of a failed row shows that it is trying.
	if (useSavedRowsStore.getState().rows[item.id]?.status === "error") {
		put({ status: "loading" });
	}
	const row = await fetchRow(item);
	inFlight.delete(item.id);
	// Removed while its fetch was out: it must not come back.
	if (!isSaved(item.id)) return;
	if (row.status === "error") {
		if (useSavedRowsStore.getState().rows[item.id]?.status !== "ready") {
			put(row);
		}
		return;
	}
	fetchedAt.set(item.id, Date.now());
	put(row);
}

/**
 * Bring the kept rows in line with the saved list: drop what is no longer
 * saved (a removal, a sign-out — the next person must not see them), fetch
 * what is missing or older than `FRESH_MS`. Runs whenever the list changes
 * and when the Saved tab opens; cheap when there is nothing to do.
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
	for (const item of items) {
		// Homes are fetched too: the tab draws them for every account since
		// phase562 (`useHomesOn`), and a home skipped here sat under a spinner
		// that never resolved (owner: 「saved 里homes一直loading不出来」).
		const at = fetchedAt.get(item.id);
		if (at !== undefined && now - at < FRESH_MS) continue;
		void loadSavedRow(item);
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
