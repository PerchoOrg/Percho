import type { CitySource } from "@percho/shared/city";
import type { CommunityProfile } from "@percho/shared/community-profile";
import type { InLang } from "@percho/shared/lang-served";
import type { PriceTrend } from "@percho/shared/price-trend";
import type { ReviewDimension } from "@percho/shared/review-dimensions";
import type { FilmSubtitle } from "@percho/shared/subtitles";
import type { TourSegment } from "@percho/shared/tour-buckets";
/**
 * The community detail DTO client-side.
 *
 * Mirrors `apps/web/lib/communities/detail.ts` — keep the two in sync. The
 * mirror is hand-maintained rather than generated for the reason
 * `lib/listing/detail-dto.ts` gives: the shapes are small and the comment about
 * WHY a field is absent is the valuable half.
 *
 * It lived inside `app/community/[slug].tsx` until phase261, when the compare
 * screen became a second reader. Two hand-kept copies of one wire shape is the
 * defect phases 259–260 were both about, so it moved here rather than being
 * declared twice.
 *
 * Deliberately absent, and permanently: `avg_income`. The column exists on the
 * row and the server refuses to project it — household income on a
 * neighbourhood surface steers buyers by proxy, which is the same fair-housing
 * problem `community-reasons.ts` refuses it for.
 */
// From `icon-font.ts`, which DECLARES the union, and not from `RedlineChrome`,
// which only re-exports it: this module is reached by the pure-TS vitest suite
// (see vitest.config.ts — no React Native runtime), and the component file
// pulls in react-native through its own imports.
import type { RedlineIconName } from "../../components/cards/redline/icon-font";
import type { SpotlightBy } from "../feed/card-types";

export interface CommunityReasonDTO {
	label: string;
	icon: RedlineIconName;
	/** Present only when a DB row is evidence for THIS reason. */
	fact?: string;
}

export interface CommunityReviewsDTO {
	count: number;
	avgRating: number;
	dimensionAvgs: Partial<Record<ReviewDimension, number>>;
	items: {
		id: string;
		rating: number;
		dimensions: Partial<Record<ReviewDimension, number>>;
		body: string;
		date: string;
	}[];
}

/** One photo on the community's Photos wall (phase572). */
export interface CommunityPhotoDTO {
	id: string;
	/** The whole photo. */
	url: string;
	/** A square crop for the grid. */
	thumbUrl: string;
	/** The place it shows; empty when unknown. */
	name: string;
	/** "1.4 mi"; "0 mi" for the community's own places. */
	distance?: string;
	/** The author to credit beside the photo. */
	credit?: string;
	width?: number;
	height?: number;
	/** What it shows, most of all first: `CommunityPhotoKind` (phase1553). Absent on an older API. */
	shows?: string[];
}

/** One of a community's films, as its page lists it (phase515). */
export interface CommunityFilmDTO {
	videoUrl: string;
	posterUrl: string;
	tourSegments?: TourSegment[];
	/** This film's own Photos wall (phase626). Absent on an older API. */
	photos?: CommunityPhotoDTO[];
	/** True for an agent's Spotlight; absent for Percho's own film. */
	spotlight?: true;
	/** The Spotlight's agent — absent when they keep their name off it. */
	by?: SpotlightBy;
	/** The agent's talking portrait is burned into it (phase858). */
	portrait?: true;
}

export interface CommunityDetailDTO {
	id: string;
	slug: string;
	name: string;
	city: string;
	state: string;
	/** Its city's page (phase1612); absent where it has none, and on an older API. */
	cityPage?: { slug: string; photo?: string };
	/** Absent when the row has no cover photo — the map's dots reach every
	 *  active community, photo or not, and the hero shows the initial. */
	heroUrl?: string;
	/** Where it is, for the Saved tab's map view. Absent on an older API. */
	center?: { lat: number; lng: number };
	/**
	 * Where Directions takes a buyer (phase1605): a street its homes stand on,
	 * which `center` need not be. Absent where the server knows of none.
	 */
	visit?: { lat: number; lng: number };
	/** The community's film — the SAME one the feed card plays. */
	videoUrl?: string;
	/** Present only when `videoUrl` is the assembled tour. */
	tourSegments?: TourSegment[];
	/**
	 * The film's subtitles (phase990) — the film `videoUrl` / `bodyVideoUrl`
	 * is, not the Spotlights in `films`. Absent when it has none.
	 */
	subtitles?: FilmSubtitle[];
	/** Who took each Google photo, credited on the frame (phase1067). */
	frameCredits?: FilmSubtitle[];
	/** The page's lines and its film's subtitles in the buyer's language (phase1593). */
	inLang?: InLang;
	/**
	 * The film without its end card, and its segments — what the feed card
	 * plays where it draws its own last page. The page plays it too, so both
	 * end the same way (phase681). Absent when there is no such cut.
	 */
	bodyVideoUrl?: string;
	bodyTourSegments?: TourSegment[];
	/**
	 * When `videoUrl` is an agent's Spotlight: its agent (absent when they keep
	 * their name off it) and whether it carries their talking portrait — what
	 * the feed card knows as `spotlightBy` / `spotlightPortrait` (phase858).
	 */
	videoBy?: SpotlightBy;
	videoPortrait?: true;
	/**
	 * Every film of the community when it has more than one (phase515) —
	 * Percho's own first, then each agent's Spotlight. Absent for a community
	 * with one film, and on an older API. Read through `lib/community/films.ts`.
	 */
	films?: CommunityFilmDTO[];
	/** Prose description. Fetched but no longer shown — see the screen header. */
	blurb?: string;
	topReasons: CommunityReasonDTO[];
	moreReasons: CommunityReasonDTO[];
	/**
	 * Up to three figures, printed VERBATIM from their columns (they are text:
	 * "1,050", "35%", "42"), so nothing here rounds a number the seed did not.
	 * A community missing a column simply has fewer entries.
	 */
	stats: { label: string; value: string }[];
	/**
	 * Counts of real places by kind, biggest first. Charted, not narrated.
	 * Optional because a phone can be newer than the deployed API — this
	 * shipped 2026-09-05 and a build in the field must not crash without it.
	 */
	nearby?: { bucket: string; count: number }[];
	interests: string[];
	/** Approved resident reviews (phase E). Absent until one is approved. */
	reviews?: CommunityReviewsDTO;
	/** Google authors of the film's photos, in film order. Absent when none. */
	photoCredits?: string[];
	/**
	 * The community's photos as stills (phase572) — the film's own first, then
	 * the chosen ones it left out. Absent when none, and on an older API.
	 */
	photos?: CommunityPhotoDTO[];
	/**
	 * What the explore page says (`communities.profile`, phase339). Absent for a
	 * community nobody has researched — the screen then draws the page it
	 * always drew.
	 */
	profile?: CommunityProfile;
	/**
	 * The violent crime its city's police reported, for the page's Crime
	 * section (phase1540). The city's figure, never the community's: absent
	 * where the city has no department of its own, and on an older API.
	 */
	cityCrime?: {
		rate: number;
		stateRate: number;
		usRate?: number;
		/** "Georgia" */
		against: string;
		year: number;
		/** "Alpharetta Police Department" */
		agency: string;
		source: CitySource;
	};
	/**
	 * The figure of the force that serves this community, and whose it is: its
	 * city's inside the limits, the county's outside them (phase1563). What the
	 * page draws; `cityCrime` is for an app from before it. Absent where that
	 * force has no figure, and on an older API.
	 */
	policeCrime?: PoliceCrime;
	/** What homes have cost month by month (phase1596). Absent on an older API. */
	priceTrend?: PriceTrend;
}

export type PoliceCrime = NonNullable<
	CommunityDetailDTO["cityCrime"]
> & {
	level: "city" | "county";
	/** "Suwanee", "Forsyth County" */
	place: string;
};
