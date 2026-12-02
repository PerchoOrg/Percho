/**
 * The listing detail DTO client-side, plus the hook the explore screen uses.
 *
 * Mirrors `apps/web/lib/listing/detail.ts` — keep the two in sync. The mirror is
 * hand-maintained rather than generated because the shapes are small and the
 * comment about WHY a field is absent is the valuable half.
 *
 * `daysOnMarket` is absent from both by design: the schema has no listing date.
 * Do not add it speculatively.
 */
import { useCallback, useEffect, useState } from "react";
import { listingDetailUrl } from "../api/base";
import type { NeighborhoodScores } from "../feed/card-types";

export interface PhotoTagsDTO {
	room_type?: string | null;
	caption?: string | null;
	style_signals?: string[] | null;
	subject_bbox?: number[] | null;
	quality?: number | null;
	hero_score?: number | null;
	usable?: boolean | null;
}

export interface DetailPhotoDTO {
	id: string;
	url: string;
	/** Present only for photos the vision tagger has processed. */
	tags?: PhotoTagsDTO;
}

export interface CompsCohortDTO {
	/** The cohort actually measured — a city today, never a subdivision. */
	cohortLabel: string;
	pricesUsd: number[];
	medianPricePerSqft?: number;
	medianPricePerSqftSampleSize?: number;
}

/** The listing's own walkthrough video, when one has been rendered. */
export interface ListingVideoDTO {
	/** HLS manifest URL (Cloudflare Stream). */
	url: string;
	posterUrl: string;
	durationSec?: number;
}

/** One source under an insight card. */
export interface InsightBasisDTO {
	note: string;
	url?: string;
}

/**
 * One approved "After you move in" card (phase130). `kind` and `theme` are
 * passed through as strings so an unknown value degrades to a neutral card.
 */
export interface InsightDTO {
	id: string;
	headline: string;
	detail: string;
	kind: string;
	theme: string;
	verify?: string;
	basis: InsightBasisDTO[];
	decisiveness: 1 | 2 | 3;
}

/** Typical single-family rent in the ZIP — a default for the ROI block, not a valuation. */
export interface RentEstimateDTO {
	monthlyUsd: number;
	/** Month the index covers, ISO date. */
	asOf: string;
	source: string;
	zip: string;
}

/** Nearest public school at one level. `assigned` is false until zones are seeded. */
export interface SchoolDTO {
	level: "elementary" | "middle" | "high";
	name: string;
	district?: string;
	grades?: string;
	distanceKm: number;
	assigned: boolean;
	/** % Proficient-or-above on GA Milestones — the state's figure, not ours. */
	proficiencyPct?: number;
	testYear?: string;
	enrollment?: number;
}

export interface ListingDetailDTO {
	id: string;
	slug: string;
	address: string;
	city: string;
	state: string;
	price?: number;
	beds?: number;
	baths?: number;
	sqft?: number;
	yearBuilt?: number;
	/** RAW text — parse with `parseHoaMonthlyUsd`. */
	hoaRaw?: string;
	description?: string[];
	photos: DetailPhotoDTO[];
	comps: CompsCohortDTO;
	communityId?: string;
	/** From the `mls_listings` mirror; absent when no mirror row is linked. */
	daysOnMarket?: number;
	/** RAW lot text ("0.31 acres", "13,504 sqft"…). */
	lotSizeRaw?: string;
	/** Mirror acres — present only when `lotSizeRaw` is not. */
	lotSizeAcres?: number;
	zip?: string;
	neighborhood?: string;
	/** The FMLS listing number (`listings.mls_number`), FMLS listings only. */
	mlsNumber?: string;
	/** When it was last updated from FMLS (VOW 12.3(h)); FMLS listings only. */
	fmlsUpdatedAt?: string;
	/**
	 * Listing agent and brokerage of an FMLS listing. FMLS's detail disclosure
	 * says "the listing brokerage is identified in any listing details".
	 */
	listAgentName?: string;
	listOfficeName?: string;
	video?: ListingVideoDTO;
	/** Approved "After you move in" cards. Absent when the listing has none. */
	insights?: InsightDTO[];
	rentEstimate?: RentEstimateDTO;
	/** Nearest public school per level; absent when the home has no coordinate. */
	schools?: SchoolDTO[];
	/**
	 * Four-dimension neighborhood scores (phase280) — the same wire shape the
	 * feed card carries. Absent when the home has no POI rows at all.
	 */
	scores?: NeighborhoodScores;
	/** Absolute public web page — what the share sheet sends. Absent = no page. */
	shareUrl?: string;
}

type State =
	| { status: "loading" }
	| { status: "ready"; detail: ListingDetailDTO }
	| { status: "missing" }
	| { status: "error"; message: string };

/**
 * Fetches one listing. `missing` is modelled separately from `error` because the
 * screen says different things for "this home is gone" and "the network failed",
 * and collapsing them would show a retry button that can never succeed.
 */
export function useListingDetail(idOrSlug: string | undefined): State & {
	reload: () => void;
} {
	const [state, setState] = useState<State>({ status: "loading" });
	const [nonce, setNonce] = useState(0);

	const reload = useCallback(() => setNonce((n) => n + 1), []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `nonce` is the reload TRIGGER, not a value this effect reads. Biome sees no read and calls it unnecessary; removing it makes `reload()` a no-op.
	useEffect(() => {
		if (!idOrSlug) {
			setState({ status: "missing" });
			return;
		}

		// Guards against a late response from a previous id overwriting the
		// current one — a real hazard here because the buyer can pop back to the
		// feed and open a different listing before the first request lands.
		let live = true;
		setState({ status: "loading" });

		(async () => {
			try {
				const res = await fetch(listingDetailUrl(idOrSlug));
				if (!live) return;
				if (res.status === 404) {
					setState({ status: "missing" });
					return;
				}
				if (!res.ok) {
					setState({ status: "error", message: `HTTP ${res.status}` });
					return;
				}
				const detail = (await res.json()) as ListingDetailDTO;
				if (!live) return;
				setState({ status: "ready", detail });
			} catch (err) {
				if (!live) return;
				setState({
					status: "error",
					message: err instanceof Error ? err.message : "network error",
				});
			}
		})();

		return () => {
			live = false;
		};
	}, [idOrSlug, nonce]);

	return { ...state, reload };
}
