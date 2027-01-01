/**
 * v3 feed card union — the 4 kinds the feed shows as of 2026-08-15.
 *
 * The owner cut the funnel down to the discovery surface: ask (purpose / life /
 * lifestyle / budget / geo), challenge, insight and milestone are gone. What
 * remains is what a buyer actually swipes through — area (city/zip), listing,
 * community, and trade-off.
 *
 * Parallel to `packages/shared/src/types.ts`, which stays as the contract for
 * the legacy web browse feed.
 *
 * PURITY: this directory imports nothing from react / react-native / expo /
 * zustand, so it lifts to `packages/shared` verbatim when the server-side
 * `generateDiscoveryFeed` lands. Type-only imports of the shared dim vocabulary
 * are erased at compile time and cost nothing at runtime.
 */
import type {
	CommunityCommute,
	CommunityHomeFacts,
	CommunityProfile,
} from "@percho/shared/community-profile";
import type { PlaceGlance } from "@percho/shared/glance";
import type { CardIconName } from "@percho/shared/icons";
import type { PlaceMatch as SharedPlaceMatch } from "@percho/shared/recommend";
import type { FilmSubtitle } from "@percho/shared/subtitles";
import type { DimKey } from "@percho/shared/types";
import type { GeoUnit } from "./geo-unit";

/**
 * The discovery funnel's stage. 2026-08-15: the ask/challenge/insight/milestone
 * cards were deleted, so the stage machine has no preference input left and the
 * feed is a single unlocked mix — stage is pinned at 4. Kept as a type because
 * search's "Your journey" strip reads it.
 */
export type FunnelStage = 4;

/**
 * Four-dimension neighborhood scores, as carried on a listing card.
 *
 * Declared here rather than imported from `apps/web/lib/feed/neighborhood-score`
 * on purpose: this directory is the PURE layer (see the file header) and must not
 * reach into the web app. The server computes; this is the wire shape.
 *
 * `score: null` means "no source for this dimension", NOT zero. Safety and
 * Potential are null today — there is no crime feed and no sold-price history in
 * the database — and the card renders those as an em dash.
 */
export type ScoreDimensionKey =
	| "safety"
	| "schools"
	| "convenience"
	| "potential";

export interface ScoreDimension {
	key: ScoreDimensionKey;
	label: string;
	score: number | null;
	count: number;
	nearestM?: number;
	reason?: string;
}

export interface NeighborhoodScores {
	/** Mean of the dimensions that have data, or null when none do. */
	overall: number | null;
	dims: readonly ScoreDimension[];
}

/**
 * The §1.2 layer-tag vocabulary, reduced to what still exists.
 *
 * `area` / `city` / `zip` / `community` are geographic and show the map thumb.
 * `purpose` / `life` / `lifestyle` were removed with their ask cards
 * (owner, 2026-08-15: 「把 your purpose card 先全部删掉」 + life 卡也删).
 */
export type FunnelLayer = "area" | "city" | "zip" | "community";

// ─── Area (§1.3) — one card kind for all three granularities ────────

export interface AreaCardV3 {
	kind: "area";
	id: string;
	unit: GeoUnit;
	/** Real editorial vibe line, or absent. Never generated to fill space. */
	vibe?: string;
}

// ─── Listing / Community front faces (§1.4) ─────────────────────────

export interface ListingCardV3 {
	kind: "listing";
	id: string;
	slug: string;
	address: string;
	priceLabel: string;
	bedBathSqft: string;
	heroUrl: string;
	videoUrl?: string;
	/**
	 * Listing coordinates, for the card's locality map thumbnail (2026-07-28
	 * structure change). Optional: external imports without geocoding simply
	 * render no map.
	 */
	lat?: number;
	lng?: number;
	/**
	 * Pre-rendered locality map tile (public Storage URL). Cached server-side so
	 * the card costs no Static Maps request per render and no API key ships in
	 * the JS bundle.
	 */
	mapUrl?: string;
	/** The community's SLUG — the wire sends the slug, not the row's uuid. */
	communityId?: string;
	/**
	 * The community's own name and county, carried on the LISTING.
	 *
	 * The header used to look the community up in the pool, which only carries
	 * communities that have a cover photo — five of 16,504 under the phone's
	 * `videosOnly`. A home whose community was not one of those five printed
	 * its city on both header lines. These two fields are what the header
	 * reads now; the pool lookup is only an enrichment.
	 */
	communityName?: string;
	communityCounty?: string;
	/**
	 * "Peachtree Corners, GA" — the sub-line under the address.
	 */
	locality?: string;
	/**
	 * Zip code, carried from the server's `listing.zip`. Merged with the
	 * address row on the card face.
	 */
	zip?: string;
	/**
	 * The agent's own listing prose, paragraph-split. Fills the card's leftover
	 * height under the 1:1 media block (line-clamped to the measured space).
	 */
	description?: readonly string[];
	/**
	 * Four-dimension neighborhood scores for the card's score panel.
	 *
	 * A dimension whose `score` is `null` has NO SOURCE — Safety and Potential
	 * are both null today — and renders as an em dash, never as a zero.
	 */
	scores?: NeighborhoodScores;
	/** The geo unit this listing sits in — a swipe credits it. */
	geoUnitId?: string;
	matchScore?: number;
	/**
	 * The price as a NUMBER, alongside `priceLabel`. The server has always sent
	 * it; the client started reading it for the trade-off card's median, which
	 * cannot be computed from a formatted string without re-parsing it.
	 */
	price?: number;
	/**
	 * The three structured axes the v2 trade-off bank measures against
	 * (`SideMatch`). Sent alongside the formatted `bedBathSqft` because a
	 * predicate cannot re-parse a display string, and because the same numbers
	 * decide the card's homes-count and median.
	 *
	 * Every one is optional: a listing with no `sqft` simply falls on neither
	 * side of a size question rather than defaulting onto one.
	 */
	yearBuilt?: number;
	sqft?: number;
	beds?: number;
	/**
	 * The vision tagger's aggregate style call for the listing's photos —
	 * `luxury | modern | traditional | cozy | rural` (`listings.ai_style`).
	 * The server sends it only when the tagger was confident; a ranking
	 * feature, never rendered.
	 */
	styleTag?: string;
	dims?: readonly DimKey[];
	/**
	 * Photo count for the redline's "⊕ N Photos" hero pill. Server sends it only
	 * when the listing has more than one photo.
	 */
	photoCount?: number;
	/** FMLS listing number, FMLS listings only — IDX rule 13.7.b puts it on the card. */
	mlsNumber?: string;
	/** When it was last updated from FMLS (VOW 12.3(h)); FMLS listings only. */
	fmlsUpdatedAt?: string;
	/** The feed's status, present only when the card marks it (Pending, Active Under Contract). */
	fmlsStatus?: string;
	/** Listing agent and brokerage, verbatim from FMLS; FMLS listings only. */
	listAgentName?: string;
	listOfficeName?: string;
	/**
	 * Every photo, in the listing's order, with its pixel size — the home card
	 * draws them whole as one strip (phase537). Two or more, or absent.
	 */
	photos?: readonly ListingPhoto[];
	/** The card's music, a public mp3: the track the home's tour was cut to. */
	musicUrl?: string;
}

/** One listing photo: its URL and pixel size (null when not recorded). */
export interface ListingPhoto {
	url: string;
	w: number | null;
	h: number | null;
}

/** One "why people love it" tile. Mirrors `CommunityReason` on the server. */
export interface CommunityReasonV3 {
	/** The attribute as residents left it on Nextdoor. Never paraphrased. */
	label: string;
	icon: CardIconName;
	/** Present only when a DB row is evidence for this specific reason. */
	fact?: string;
}

/**
 * One lifestyle signal and the glyph it wears. The glyph is chosen server-side
 * next to the phrase table (`apps/web/lib/feed/community-signals.ts`), same
 * rule as the reason tiles.
 *
 * `icon` is often ABSENT and that is not a defect: the shipped font is a
 * 14-glyph subset and several real signals ("Lake nearby", "Golf nearby") have
 * no honest match. The card skips those rather than borrowing a wrong glyph.
 */
export interface CommunitySignalV3 {
	label: string;
	icon?: CardIconName;
}

export interface CommunityCardV3 {
	kind: "community";
	id: string;
	slug: string;
	name: string;
	city: string;
	state: string;
	/**
	 * The county, bare ("Gwinnett", not "Gwinnett County") — the header adds
	 * the word. Absent for a community the server has no county for, and then
	 * the context row simply reads metro › city as it did before.
	 */
	county?: string;
	heroUrl: string;
	videoUrl?: string;
	/**
	 * A place with no film (phase1554): its card's one photograph, `heroUrl`
	 * too. The segment, the line and the credit are then that photograph's.
	 */
	stills?: readonly string[];
	/**
	 * The film's opening frame, sent with `videoUrl`: what the card shows while
	 * the film loads. `heroUrl` is the community's cover, kept for thumbnails —
	 * it is not a frame of the film (owner, 2026-12-16, Chestnut Hill).
	 */
	posterUrl?: string;
	geoUnitId?: string;
	/**
	 * The community's own centroid — the point the map endpoint draws its dot
	 * at. Lets the header's Map button land ON the community instead of on its
	 * whole city (owner, 2026-09-14). Both or neither, like a listing's.
	 */
	lat?: number;
	lng?: number;
	priceLabel?: string;
	homes?: number;
	pills?: readonly string[];
	dims?: readonly DimKey[];
	/**
	 * The three "why people love it" tiles — the resident-stated
	 * `communities.attributes` VERBATIM, each with a glyph and sometimes one
	 * factual sub-line.
	 */
	reasons?: readonly CommunityReasonV3[];
	/**
	 * The chip row's 2-3 distinctive lifestyle signals, computed per community
	 * by the server (`apps/web/lib/feed/community-signals.ts`): "Mature
	 * trees", "3 parks nearby", "Quiet streets". Never generic category words
	 * (Restaurants / Walkability / Trees).
	 */
	signals?: readonly CommunitySignalV3[];
	/**
	 * One entry per PLACE in the attached tour, in play order, for the card's
	 * dashed progress bar (owner 2026-08-22: "make it dotted line and each
	 * represents a specific content").
	 *
	 * `endFraction` is where that place's stretch ENDS as a fraction of the
	 * finished film, so a dash's share of the bar is its own end minus the
	 * previous one's. Built server-side in `lib/feed/tour-segments.ts` — the
	 * clip durations it is derived from overlap by a crossfade, which is not
	 * arithmetic the card should be doing.
	 *
	 * Absent whenever the video did not come from a tour assembly; the card
	 * draws a plain continuous bar then.
	 *
	 * `distance` is how far the place is from the community ("0 mi" for its own
	 * amenities), absent when unknown. Since phase174 these entries also drive
	 * the card's place LABEL, not just the bar — the render worker used to burn
	 * that label into the film and no longer does.
	 *
	 * Since phase1593 a film's are not here: they come with its subtitles as
	 * its card is mounted (`useFilmWords`). A card of photographs has its one.
	 */
	tourSegments?: readonly {
		name: string;
		endFraction: number;
		distance?: string;
	}[];
	/**
	 * A city film's chapters, in film order — `name` is the chapter's label
	 * ("Schools"). When present the bar is cut by chapter rather than by place
	 * and a tap jumps to the chapter's start (phase345); the place label still
	 * follows `tourSegments`. Never set for a community.
	 */
	tourChapters?: readonly { name: string; endFraction: number }[];
	/** What its film shows of its own, a golf course or a lake: the score's (`filmTags`, phase1593). */
	filmTags?: readonly string[];
	/** Whose the photograph is, on the frame's lower right (phase1067). A film's come with its subtitles. */
	frameCredits?: readonly FilmSubtitle[];
	/**
	 * The place line and figures printed above the card (phase378) — worded
	 * by the server, drawn as sent. Absent from an older server; the block
	 * then names the place from `city` / `county` and prints no figures.
	 */
	glance?: PlaceGlance;
	/**
	 * What the homes sold here are (phase740): kinds, year built, size, lot,
	 * dues, shared amenities — from FMLS closed sales. Search finds communities
	 * by it and the feed's questions are decided by it. Absent for a community
	 * with fewer than five sales in the window, and from an older server.
	 */
	homeFacts?: CommunityHomeFacts;
	/**
	 * The drive from here to each place of work, off-peak and at rush hour
	 * (phase1095) — Search's "Close to work" reads it, and a tile says the
	 * minutes once a place of work is chosen. Absent from an older server and
	 * for a community not yet measured.
	 */
	commute?: CommunityCommute;
	/** The school district its own schools belong to (phase1096). Search's School area finds it. */
	schoolDistrict?: string;
	/**
	 * The drive to the nearest highway, "6 min" / "to I-85" (phase1096). The
	 * score and the parts of the metro read the highway here: the card's third
	 * figure is the year built once the server sends this.
	 */
	highway?: { display: string; label: string };
	/**
	 * What homes here cost (phase776): the 10th to the 90th FMLS sale, or of
	 * today's list prices where too few sold. The Search tile prints it and
	 * the finder's Price matches on it. Absent from an older server.
	 */
	priceRange?: NonNullable<CommunityProfile["priceRange"]>;
	/**
	 * How many homes are for sale here on Percho (phase783): the homes this
	 * community's own deck holds. Absent when there are none, and from an older
	 * server. The card's "Homes" button is drawn from it — the homes themselves
	 * are read when the deck is opened.
	 */
	homesForSale?: number;
	/**
	 * The agent whose Neighborhood Spotlight `videoUrl` is (phase442) — the
	 * button under the heart. Absent whenever the film is Percho's own.
	 */
	spotlightBy?: SpotlightBy;
	/**
	 * The Spotlight's film has the agent's talking portrait burned in at the
	 * top right (phase498) — the card puts the agent's tag below it.
	 */
	spotlightPortrait?: true;
}

/** An agent a card credits, and how a buyer reaches them (phase442). */
export interface SpotlightBy {
	/** The agent's id: with it a buyer can message them here (phase1137). */
	agentId?: string;
	name: string;
	brokerage: string | null;
	phone: string | null;
	email: string;
	photoUrl: string | null;
}

// ─── Trade-off (§1.6) ───────────────────────────────────────────────

/** One photograph on a trade-off door. */
export interface DoorPhoto {
	url: string;
	/**
	 * The vision tagger's factual sentence for THIS frame — "Modern kitchen with
	 * white cabinetry, stainless appliances, and center island".
	 *
	 * Rendered only when the door shows exactly ONE photo. With three on screen
	 * a single sentence reads as describing all of them, which it does not: it
	 * is trustworthy precisely because it describes one frame.
	 */
	caption?: string;
	/**
	 * The home the frame came from. Present on room-keyed photos, which is where
	 * `lightSide` needs it: a side with a `match` may only draw homes that
	 * satisfy it, and a door never shows two frames of the same house.
	 */
	listingId?: string;
}

/**
 * Which of the eight themes a question belongs to. Used for pacing — the deck
 * opens with the themes a photograph can settle and saves money and timing for
 * a buyer who has already answered a couple.
 */
export type TradeoffTheme =
	| "era"
	| "layout"
	| "spare-room"
	| "land"
	| "location"
	| "money"
	| "daily"
	| "timing";

/**
 * How to test one pool listing against one side of a question.
 *
 * Declared only where the pool can actually decide it today (owner 2026-08-29:
 * 「if data is ready then use them, if not, just the questions themselves are
 * fine」). A side with no `match` still asks its question — it simply shows no
 * count and no median, and its door stays unlit unless a `dim` lights it.
 *
 * Deliberately DATA, not a closure: `content.ts` has to stay a plain table that
 * can be read, diffed and eventually served from the database, and closures
 * would also break the engine's purity guarantee.
 */
export type SideMatch =
	| { field: "yearBuilt"; op: "gte" | "lte"; value: number }
	| { field: "beds"; op: "gte" | "lte"; value: number }
	| {
			field: "sqft" | "price" | "sqftPerBed";
			op: "aboveMedian" | "belowMedian";
	  };

/**
 * How to test a PLACE — a neighbourhood, or a city's film — against one side of
 * a question (phase427). The place-question twin of `SideMatch`, and data for
 * the same reason. Read by `place-score.ts` against a place's own figures.
 *
 *   `priceNear` — within about a fifth of `value`. The budget question's two
 *                 figures are chosen when it is dealt, so `value` is filled
 *                 in then (`generate-feed.ts`) and recorded with the answer.
 *   `minutes`   — a neighbourhood's own drive to the highway.
 *   `cityDrive` — the drive downtown from the place's city, as its city's
 *                 film prints it.
 *   `tag` / `notTag` — a character tag (`placeTags` in `place-score.ts`).
 *   `corridor`  — the highway its drive is to, by its trunk ("GA-400"); the
 *                 side-of-town question's two are chosen when it is dealt.
 *   `built` / `dues` / `homeSqft` / `homeKind` / `amenity` — what the homes
 *                 sold there are (`homeFacts`, from FMLS closed sales).
 *
 * One definition, the score's: `@percho/shared/recommend`.
 */
export type PlaceMatch = SharedPlaceMatch;

export interface TradeoffSideV3 {
	/** What the door says. 2-4 words — it is a headline, not a sentence. */
	label: string;
	/** One quiet line under it. Always present: an unlit door needs it. */
	support: string;
	/** The glyph for an unlit door. */
	icon?: CardIconName;
	/**
	 * The preference dimension this side boosts on a vote, and the key its
	 * photographs are looked up under. Optional since the v2 bank: most of the
	 * 32 questions are about a MEASURABLE property of the house, not one of the
	 * eleven lifestyle dims, and forcing a dim onto them would record a
	 * preference the buyer never expressed.
	 */
	dim?: DimKey;
	/** How to test a pool listing against this side. Absent = no data yet. */
	match?: SideMatch;

	/**
	 * Which ROOM types depict this side, best first — the photo source for the
	 * questions that carry no dim (owner, 2026-09-12: 「If no real rooms, can we
	 * show some pictures instead the empty card?」).
	 *
	 * Declared per side rather than derived, because the bar is that the photo
	 * DEPICTS the choice: "A home office" earns `office`, "Nothing to mow" earns
	 * nothing, and a door with no honest room keeps its unlit field. A side that
	 * also carries a `match` only draws rooms from homes that satisfy it — "Newer
	 * build" shows the kitchen of a 2015 home, never of a 1974 one.
	 *
	 * Ignored when the side has a `dim`: that path is already room-matched and
	 * ranks a claiming listing first.
	 */
	rooms?: readonly string[];

	/** How to test a place against this side — the place questions only. */
	place?: PlaceMatch;
	/**
	 * A door that narrows nothing (phase759): "Not for us" under "Do schools
	 * decide it?". Its `place` is only what pictures it; choosing it states no
	 * condition and counts for and against no place.
	 */
	open?: true;
	/**
	 * A figure the door's second line says of the places on this side, worked
	 * out when the card is dealt (phase741): the middle lot ("Lots around 0.4
	 * acre"), the middle home ("Homes around 2,400 sq ft"), the middle dues
	 * ("Around $240/mo"). What the choice costs or buys, in the
	 * catalogue's own numbers. With too few places to say, `support` stands.
	 */
	figure?: "lotAcres" | "homeSqft" | "dues";
	/**
	 * Hand-picked frames of Percho's own films that depict this side, for a
	 * place question's door (phase427, as `/demos/question-cards-v1` showed
	 * them). A side no frame can depict — a budget figure, "No club" — has
	 * none and keeps its unlit field.
	 */
	frames?: readonly string[];

	/**
	 * What this door shows: up to three DETAIL photos, never a listing hero
	 * (owner, 2026-08-29 — a front-elevation shot cannot say "move-in ready").
	 *
	 * Three, and from three different homes, because one photograph makes the
	 * door a claim about that kitchen — its cabinets, its light, its staging —
	 * while three make it a claim about KITCHENS, which is what a dimension is.
	 *
	 * Resolved by `lightSide` in `generate-feed.ts`. Empty when neither a dim
	 * photo set nor a community hero exists, and the door renders its unlit
	 * field rather than an unrelated picture.
	 */
	photos?: readonly DoorPhoto[];
	/**
	 * How many homes in the loaded pool fall on this side.
	 *
	 * RANKING ONLY — never rendered. The card used to print "18 homes · median
	 * $342,000" under each door; the owner cut it on 2026-09-12 (「no need to
	 * show that, just asking preference」): a trade-off asks what the buyer
	 * wants, and a market statistic under the choice answers a question nobody
	 * asked. Nothing reads it since phase461, which asks a house question only
	 * when both its doors are pictured.
	 */
	homes?: number;
}

/**
 * What an option of a list question asks of a place (phase759) — the
 * conditions only an opening question states, read on the phone
 * (`lib/feed/opening.ts`): a price band, a place to be near, a part of the
 * metro (`regions.ts`).
 */
export type OptionMatch =
	| { field: "priceBand"; from: number; to: number }
	| { field: "near"; lat: number; lng: number; miles: number }
	| { field: "region"; value: string };

/** One row of a list question. */
export interface QuestionOptionV3 {
	id: string;
	label: string;
	/** A second, smaller line: "New to the area". */
	support?: string;
	/** Absent: the option narrows nothing ("Nowhere in particular"). */
	where?: OptionMatch;
	/**
	 * A place question's answer (phase968): what choosing it asks of a place,
	 * read by the score as a door's `place` is. `against` is what it counts
	 * half against, as the door not chosen does — absent, it counts against
	 * nothing.
	 */
	place?: PlaceMatch;
	against?: PlaceMatch;
	/** Narrows nothing: "I work from home". Counted for and against no place. */
	open?: true;
	/** The photograph a picture question's answer shows (a film frame). */
	frame?: string;
	/** Where in the frame to hold, as a share of its height (0 top, 1 foot). */
	focusY?: number;
	/** The glyph a list answer wears (`QuestionGlyph`). */
	glyph?: QuestionGlyphName;
	/** A third line under `support`: "Around 2,400 sq ft". */
	detail?: string;
	/**
	 * A figure the third line says of the places this answer brings, worked
	 * out when the card is dealt, as a door's `figure` is: the middle home, or
	 * the middle drive to the highway.
	 */
	figure?: "homeSqft" | "minutes";
}

/** The glyphs a list question's answers wear (`components/cards/QuestionGlyph`). */
export type QuestionGlyphName =
	| "highway"
	| "house"
	| "laptop"
	| "school"
	| "book"
	| "leaf"
	| "key"
	| "compass"
	| "briefcase";

export interface TradeoffCardV3 {
	kind: "tradeoff";
	id: string;
	theme: TradeoffTheme;
	/**
	 * What the axis is, for the one-question-per-axis rule. Two questions that
	 * share an axis are never both asked in a session — a buyer who has said
	 * "another bedroom" learns nothing new from "room to spread out", and being
	 * asked twice about the same thing reads as an interrogation.
	 */
	axis: string;
	/**
	 * The card's headline, per question. Replaces the single fixed "What matters
	 * more to you?" the card carried while there were seven questions: with 32,
	 * a generic prompt wastes the one line the buyer definitely reads.
	 */
	prompt: string;
	left: TradeoffSideV3;
	right: TradeoffSideV3;
	/**
	 * A question about the PLACE rather than the house (phase427): the only
	 * kind the build without homes deals, scored against neighbourhoods and
	 * city films by `place` matchers.
	 */
	places?: boolean;
	/**
	 * Its turn among the opening questions (phase741; eight of them since
	 * phase759, `part`). They are asked first and in that order; the rest of
	 * the bank are trade-offs, asked by how evenly they split the places.
	 */
	first?: number;
	/**
	 * Its turn among the trade-offs (phase1635; owner, 2026-12-31: 「可以先问
	 * 房型」): those with one are asked first, in that order. Without one a
	 * trade-off is asked by how evenly it splits the places.
	 */
	turn?: number;
	/**
	 * A buyer's answer to it is a condition on every place, as the budget is
	 * (`conditionsOf`): the places that meet it come first, all of them.
	 */
	condition?: true;
	/**
	 * The opening questions' two parts (phase759; owner, 2026-12-07, on
	 * `/demos/feed-questions-v2`: 「可以」): `move` is why, asked after the
	 * third film (phase1514; before the first until then); `live` comes after
	 * it — a buyer's budget (phase786).
	 */
	part?: "move" | "live";
	/**
	 * A list question (phase759): three to six rows, one to tap, in place of
	 * the two doors — why are you here, how far along, a price band. `left`
	 * and `right` are then empty and nothing draws them.
	 */
	options?: readonly QuestionOptionV3[];
	/**
	 * Kept for the answers it already has and never asked again: the
	 * two-figure budget, which the price bands replaced (phase759); whether
	 * they live in Atlanta, near where, which part and how far along, which
	 * what someone does in Search and on the deck replaced (phase786).
	 */
	retired?: true;
	/**
	 * What it asks, when the bank asks one thing more than one way (phase741).
	 * In this catalogue price, home size, lot, age and the drive move together
	 * — the dear places are the large, old, far ones — so "grown in or brand
	 * new", "on the highway or tucked away" and "closer in or more house" are
	 * one question, and one of them is asked.
	 */
	asks?: string;
	/**
	 * How the card is drawn (phase968, the owner's `Percho-V4.html`): four
	 * pictures in a square (`grid`), a picture over a list of answers with
	 * glyphs (`list`), or two pictures side by side (`duo`). Absent: the
	 * older faces — `TradeoffFace`'s doors, `OptionsFace`'s buttons.
	 */
	look?: "grid" | "list" | "duo";
	/** The question as the card sets it, its line break included. */
	title?: string;
	/** The line under it. */
	hint?: string;
	/** Its name on "My picks": "Weekends". */
	topic?: string;
	/** The picture over a `list` card's answers. */
	scene?: "commute" | "school";
	/**
	 * A last row of a `list` card that is not an answer (phase1514): it goes
	 * somewhere. The first question's "I'm a real estate agent" starts the
	 * agent's sign-up (`state/role-ask.ts`).
	 */
	link?: {
		to: "agent";
		label: string;
		support: string;
		glyph: QuestionGlyphName;
	};
}

export type FeedCardV3 =
	| AreaCardV3
	| ListingCardV3
	| CommunityCardV3
	| TradeoffCardV3;

export type CardKindV3 = FeedCardV3["kind"];

export const CARD_KINDS: readonly CardKindV3[] = [
	"area",
	"listing",
	"community",
	"tradeoff",
] as const;

export type SwipeVerdict = "left" | "right";
