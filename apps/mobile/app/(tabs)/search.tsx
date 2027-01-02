import {
	type FinderFilters,
	NO_FILTERS,
	groupsOn,
} from "@percho/shared/finder";
import {
	type Found,
	askingRange,
	findByHomes,
	homesWordsOf,
	withParts,
} from "@percho/shared/finder-homes";
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { hasLink } from "@percho/shared/lookup";
/**
 * Search tab (spec-v3 `04-search.md`) — the map, with the finder's list
 * behind a switch.
 *
 * ── It opens on the map, for everyone (phase1604) ───────────────────────────
 * Owner, 2026-12-31: 「买家点进 Search 时默认显示地图,和经纪人现在一样」. The
 * whole metro area, a search's cards one under another below it, and the list
 * one tap away (`ViewSwitch`). What a tap chose holds until the app is closed.
 * It takes back the next section's "opens on a list"; the rest of that stands.
 * The app itself still opens on the feed for a buyer (`app/index.tsx`).
 *
 * ── A list, found by conditions (phase742) ──────────────────────────────────
 * Owner, 2026-12-06: 「主feed现在需要一个一个滑动看community 太多了用户滑几个不
 * 感兴趣就走了 我们需要加一些filtering」; of four ways drawn, 2026-12-07: 「用
 * 版本四」 — the feed untouched, this tab the place to find — and 「可以」 to
 * "Search 一进来是格子、地图退到右上角", told it overturns three rules below.
 *
 *   · the list is `components/search/Finder.tsx`: the filmed communities the
 *     conditions leave, two across. A tile opens the film in a deck of that
 *     result (`/place`, kind `list`).
 *   · List ↔ Map is one button floating at the foot (phase745,
 *     `ViewSwitch`). Map is everything below this section, unchanged,
 *     drawing only what the conditions leave.
 *   · the conditions are set over the map as over the list, by the same bar in
 *     the same place (`FilterBar`; owner, 2026-12-31: 「地图视角没有filtering」
 *     — an agent's tab opens on the map, and had to go to the list to find
 *     them). With one set the map is of the communities that pass alone, its
 *     counts too: no city, metro area or place with no film, which the
 *     conditions are not known of. A place just chosen, or nothing that passes
 *     in view, and the map moves to them.
 *   · a link to a point (the feed's Map button) brings the map up.
 *   · (until phase1500, see the next section) a typed search answers in a
 *     plain page under the box (phase748; owner,
 *     2026-12-07: 「搜索页面现在还是老的版本 有好几层 你看如何精简」): the
 *     filmed communities on the phone first, by name or city, then what the
 *     server adds. It used to bring the map up with a sheet over it — handle,
 *     title, its own ✕, three heights — and fit the map to the answers.
 *     With nothing typed the page holds the past searches, and those alone;
 *     what the box can search is listed only until there is one.
 *   · the list is laid OVER the map, which stays mounted — the switch is
 *     instant and the map keeps where it was left.
 *
 * ── By the homes for sale, and the place in the box (phase1653) ─────────────
 * Owner, 2027-01-01, on `/demos/search-live-v2`: 「每次做 filtering 的时候，就是对
 * 房子在做 filtering，然后显示这些 community」, 「这版基本上可以了」, 「做」.
 *
 *   · every condition is asked of each home for sale or pending, which the
 *     phone holds (`useLiveHomes`), by the rule the agent's Picks and the
 *     server have too (`@percho/shared/finder-homes`). A tap is answered here,
 *     at once. A card and a tile say the prices asked now and how many fit.
 *   · the box is where a place is chosen: tapped, it opens the page of places
 *     (`PlacePage`), and what is typed there names a city, a part of Atlanta,
 *     a school, a district, a metro area or a community. Everything else is
 *     behind Filters, and what is set is a green tag under the box.
 *   · what is typed is searched for as below when it is sent off — the
 *     keyboard's Search, `Search "…"` under the names, a community's row, a
 *     past search — or when it names no place: an address, a ZIP, a link.
 *
 * Superseded, and kept below as the record of how the map got its shape:
 * "No filter UI anywhere" (the conditions are the finder's), "No lens chips"
 * and "the sheet is for typed search" (phase748 took the sheet away: the
 * answers are a page, and the only panel left under the map is a request's
 * pin's).
 *
 * ── An agent's first screen; a search is answered on the map (phase1500) ────
 * Owner, 2026-12-30: 「对 agent 显示地图是第一页面，对 buyer 显示 feed 是第一页面」;
 * 「搜索出结果能不能…上面依然显示地图」, 「b - 竖着来」, 「搜索如果没有完全对应的有没有
 * 别的设计别让他落空？」; 「做」 on `/demos/agent-first-screen-v3`.
 *
 *   · an agent's app opens here (`app/index.tsx`), with the map up, as
 *     everyone's tab is since phase1604. It opens on the whole metro area.
 *   · typed words keep the map on top, drawing what they found and moved to
 *     hold it, and the cards stand one under another below it
 *     (`SearchPile`). A mark brings its card up; the card opens the place, and
 *     so does the mark once its card is up (phase1587). The
 *     box's × goes back to the list or the map as it was. For everyone: it is
 *     one tab. It replaces phase748's white page, which is left for the box
 *     open with nothing typed.
 *   · a search that is not met never comes up empty (`lib/search/answer.ts`):
 *     a community we have with no film, on its own card with a dashed ring at
 *     its point; the closest names for a misspelling; a name we do not know
 *     says so. Each has the two ways on, `TourActions`.
 *   · the filmed communities nearby come after all of that, as an aside
 *     (phase1506), by 1, 2 and 3 miles: near a community with no film, near
 *     the one chosen of several, near a school. For a city, and for a name we
 *     do not know, there is no point to measure from: they have no miles.
 *
 * ── Taken out in phase1083 ──────────────────────────────────────────────────
 * Owner, 2026-12-20: 「全部按照推荐的做」, on `/demos/app-subtraction-v1`:
 *
 *   · the row of kinds over the list. Seven of its nine words said what Home
 *     and More already offer; big lots is More's "Lot size".
 *   · the Explore page as where a filmed community opens. It opens its film
 *     from wherever it is tapped — the list, a card on the map's rail, a
 *     typed search's row — and the film is the way to its page. A community
 *     with no film opens its page, as before.
 *   · the county's pill and its page, `/area/[key]`. A county is an outline
 *     and a name; it takes no tap. The page had this one way in, and its
 *     monthly cost and school figures were not counted as a community's or a
 *     city's page counts them.
 *   · the line of examples under Recent (his own word, 2026-12-07: 「you can
 *     look up不需要那个了 并且要记住历史搜索记录」).
 *   · the tab's three-step walk-through (phase758): it said what the buttons
 *     say.
 *
 * ── v1 scope vs §4.1 ────────────────────────────────────────────────────────
 * The spec's full version wants: 3-detent sheet, pin↔row two-way sync,
 * popularity sorting server-side, listing price pins at zoom ≥14. This is the
 * honest subset that ships for the store launch (phase D):
 *
 *   · no query → map renders CITY pins from the feed pool, familiar ones
 *     sorted first (§4.3 "in your journey first"), and there is NO sheet
 *   · ≥2 characters → `/api/mobile/search` (`hooks/use-search.ts`) returns
 *     communities + homes; the sheet shows them grouped, plus any city whose
 *     name matches, and the map fits to the hits that have coordinates
 *   · community / home row tap → its detail page; city row tap → fly to it
 *     (city/zip "don't leave the surface" per §4.4)
 *
 * ── Zoom bands, no drill (phase281) ────────────────────────────────────────
 * The drill model (phase265's county → city → community) is gone by owner
 * decision (2026-09-13: "No need to have county and city levels in map…
 * don't zoom in that once clicked. The only things are community and homes
 * and schools… all based on zoomin scale"). The map is now a plain map: the
 * BUYER moves it, and what it shows depends only on how close they are.
 *
 *   metro  (Δlat > 0.30)  county lines + names, and a green mark where
 *                         Percho has films (a tap flies in to it). A county
 *                         takes no tap (phase1083).
 *   city   (≤ 0.30)       + the cities, community photo dots. Content comes
 *                         from `/api/mobile/map` — the viewport query,
 *                         re-asked when a pan/zoom settles (`useMapContent`).
 *   homes  (≤ 0.12)       + the homes, each AS its price chip — no icon
 *                         (owner: "Don't show house shape, just the
 *                         numbers").
 *   street (≤ 0.06)       + community names and schools — the schools in a
 *                         neutral colour unless the Schools lens is on.
 *
 * ── Every level is drawn by one rule (phase1577) ────────────────────────────
 * Owner, 2026-12-30: 「你在考虑下area和city 还有那些基本卡 所有的需要统一考虑」. A
 * metro area, a city and a community are the same mark in three sizes: a round
 * photograph where there is a film, a small green dot where there is none
 * (`lib/search/map-looks.ts`), in a typed search as on the map. A filmed city
 * was a white label until then, which lay over the photographs around it, and
 * one with no film had louder letters than the filmed.
 *
 * A name is in small letters and written where there is room for it (phase1573;
 * A1 of `/demos/map-names-v1`): under its mark, else right of it, left, above,
 * else not until the buyer goes in. The films' come first, then the schools',
 * those with no film and the counties'; a filmed city's, a filmed area's and
 * that of the one whose card is up are there always. Capitals are a county's.
 *
 * ── The places with no film are small green points (phase1566) ─────────────
 * Owner, 2026-12-30: 「有没有办法在地图上也能显示基本卡 … 又不要污染了其他视频卡」,
 * then A of the four on `/demos/map-basic-v1`. Communities from the homes'
 * band, cities from the city band, metro areas while the map shows counts. Never a photograph: there are thirteen of them to one film,
 * and many share a landmark's. They lie under every film's mark and keep clear
 * of it (`lib/search/basic-marks.ts`); the counts are of films alone; a card
 * comes on the row only when its point is tapped, and the row is theirs only
 * where the view has no film. They are read apart (`/api/mobile/map/basic`),
 * so the films never wait for them, and a failed read leaves the map without.
 *
 * ── Community boundaries are not drawn here, and that is now a rule ─────────
 * They have been tried twice and rejected twice for the same reason, in the
 * owner's own words: "all communities have different shapes, not consistent"
 * (2026-09-12, as a city-wide layer) and "it is ugly and unorganized"
 * (2026-09-14, as a street-zoom layer under the dots). The data is real; the
 * SET of shapes is not uniform enough to read as a layer at any zoom — some
 * are surveyed subdivisions, some are Nextdoor blobs, and their sizes differ
 * by an order of magnitude. A community's own shape belongs on its page,
 * where it is one figure with a frame around it. Don't re-add it here
 * without a third instruction that says so in as many words.
 *
 * A county is geography, not a control: its name is a label, and a tap on it
 * does nothing (it opened a pill until phase1083). So was a city's until
 * phase1468 — see "Cities and metro areas open" below.
 * City boundaries stay undrawn — there is still no city polygon in the
 * product (TIGER Places deferred again, owner 2026-09-13: "先不用").
 *
 * ── The sheet is for typed search, and nothing else (no sheet since phase748)
 * Three rounds of the same note (owner, 2026-09-09 ×2 and 2026-09-10): "the
 * map page only shows a preview, not a full screen details that hide map
 * itself" → "don't show the sheet with all community list after clicking the
 * city, I don't want to hide the map, same rule applied everywhere, too much
 * data and numbers" → "still see empty sheet for county and city… need a
 * different entry to see details". Each round moved the panel; the panel was
 * the problem. So:
 *
 *   · the sheet is MOUNTED only while a query is typed. Nothing a map tap can
 *     do brings it back — a sheet holding one line still reads as an empty
 *     panel, which is what the third note was about.
 *   · a county put a PILL on the map instead — back, the name, and the way
 *     into its page with the cost breakdown and the lens ranking. Pill and
 *     page went in phase1083.
 *   · the legend is CONDITIONAL (phase275). phase265 removed a permanent ramp
 *     with "PER MONTH ON A $500K HOME" over it, and that removal was right
 *     about the permanence and wrong about the key: with no legend at all the
 *     fills became decoration, which is what the owner eventually said out
 *     loud (2026-09-11: "I don't know the lens color meaning here, it is not
 *     very useful"). It now appears only while a lens is on — i.e. only in the
 *     moment the buyer asked the question — sits directly under the chip that
 *     turned it on, and is two short rows rather than a block.
 *
 * The "Your journey" layer chip moved OFF this screen (owner, 2026-09-07):
 * familiarity is the You tab's story (05 §5.3, "Your journey" section there),
 * and this surface just searches. The familiar-first sort stays because it
 * reads the same `areaFamiliarity` source, so the two faces cannot disagree.
 *
 * ── No filter UI anywhere (superseded by phase742 — see the top) ────────────
 * The only narrowing affordances were the search box and the viewport
 * (§4.1 铁律): no price/bed/bath picker on this screen. The finder's
 * conditions replaced this on the owner's word, 2026-12-07.
 *
 * ── The preview rail (phase503) ─────────────────────────────────────────────
 * Owner, 2026-12-01: 「可以一边看地图 一边在下面看到preview 再点开」. From the
 * city band in, the communities (and, from the homes band, the homes) in view
 * are also a row of cards along the foot of the map
 * (`components/search/MapRail.tsx`). A tap on a mark no longer opens its page:
 * it brings its card up, and the CARD opens the place — a filmed community on
 * its film, in a deck of the rail's filmed communities (phase1083); one with
 * no film, and a home, on its page. Swiping the rail rings the mark each card
 * belongs to and brings the map to it (phase1661, below). It is not the sheet the notes above are
 * about — it is one card high, and the map stays the subject. A typed search
 * has its cards down the page instead (phase1500).
 *
 * The mark whose card is up opens too (phase1587; owner, 2026-12-30, of a
 * search's marks: 「在地图上应该也有方式可以直接打开」): the first tap brings the
 * card up and rings the mark, a tap on the ringed one opens it. For every level,
 * on the rail and over a search. A house found by its address opens at once.
 *
 * ── The map and the row go together (phase1661) ─────────────────────────────
 * Owner, 2027-01-01: 「滑底下的列表，它会在地图里 highlight，但是没有居中 …
 * 先不说放大，就先居中 … 地图和列表一个互相辉映的关系」, and of the one card a
 * zoomed-out map had: 「也不要只放一个亚特兰大的 Greater Atlanta」.
 *
 *   · a swipe to another card brings its place to the middle of what is clear
 *     of the map, as close in as it was. A tap on a mark does not: the second
 *     tap opens it, and it must be under the finger still.
 *   · the row stays as it was while it is swiped along (`KeptRow`): the map
 *     did not move until now because the places coming into view would change
 *     the row under the finger. The buyer's own move of the map, other
 *     conditions, or a mark that has no card in it, and it is a new row.
 *   · while the map shows counts, the cities in view come after the metro
 *     areas, a few of the north first (`lib/search/map-row.ts`); under the
 *     finder's conditions, the communities they leave. They are in the counts:
 *     the one whose card is up is taken out of its count and has its mark.
 *   · where fewer than eight are in view, at any zoom, the nearest past the
 *     edges come after them. A street with one film had one card.
 *
 * ── Cities and metro areas open (phase1468) ─────────────────────────────────
 * Owner, 2026-12-29: 「点放大后击不了城市或者都会区」. A filmed city was one of
 * the green dots, and once a tap had flown in to it there was only its name,
 * which took no tap. Now, as a community's does, its mark brings its card up on
 * the rail and the card opens it: a filmed city's, from the city band in; a
 * metro area's (`pool.areas`, those on show) while the map shows counts, which
 * stand aside of it. A city with no card is not drawn: Apple's map has its name.
 *
 * ── No lens chips (phase411) ────────────────────────────────────────────────
 * From phase196 a chip row under the search pill recoloured the map by one
 * dimension; by 2026-11-23 it offered Schools only, and the owner took that
 * off too (2026-11-27: 「去掉school filtering 在搜索tab里」). School pins still
 * come out at street zoom, in their neutral colour. The lenses themselves stay
 * in `@percho/shared/lenses`; the county page and the county comparison that
 * drew them on the phone went in phase1083.
 *
 * ── A request says which community (phase625) ───────────────────────────────
 * Under an empty search the server's candidates — communities whose name is
 * close to the words — are ringed on the map, each with its card. Asking for a
 * place that is none of them, or that we do not know, turns the cards into a
 * short panel and puts a fixed pin at the map's centre: the buyer moves the map
 * under it and the point goes with the request. The pin is an overlay, not a marker —
 * no tap is involved, and this map's taps are not to be relied on.
 */
import { router, useLocalSearchParams } from "expo-router";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	Keyboard,
	Platform,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import MapView, {
	type LatLng,
	type MapPressEvent,
	Marker,
	Polygon,
} from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { PlaceRow } from "../../components/PlaceRow";
import { Text } from "../../components/Text";
import { STATIC_MARK_TRACKS, androidMap } from "../../components/map/android";
import { FilterBar, PlaceField } from "../../components/search/FilterBar";
import {
	Finder,
	type FinderEntry,
	type FoundEntry,
} from "../../components/search/Finder";
import { MapRail, type MapRailCard } from "../../components/search/MapRail";
import { PlacePage } from "../../components/search/PlacePage";
import {
	NoTourCard,
	type PileItem,
	SearchPile,
} from "../../components/search/SearchPile";
import {
	RequestPinPanel,
	TourActions,
} from "../../components/search/TourActions";
import {
	VIEW_SWITCH_HEIGHT,
	ViewSwitch,
} from "../../components/search/ViewSwitch";
import {
	CITY_DELTA,
	CountMark,
	MARK_LABEL_DELTA,
	MARK_TAP_RADIUS_PX,
	PlaceMark,
	PointMark,
	markStyles,
	withAlpha,
} from "../../components/search/map-marks";
import { useAreas } from "../../hooks/use-areas";
import { useBasicNames } from "../../hooks/use-basic-names";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { useLiveHomes } from "../../hooks/use-live-homes";
import { useLookupPreview } from "../../hooks/use-lookup-preview";
import { useMapContent } from "../../hooks/use-map-content";
import { useMapPlaces } from "../../hooks/use-map-places";
import { useSchools } from "../../hooks/use-schools";
import { MIN_QUERY_LEN, useSearch } from "../../hooks/use-search";
import { mapBasicUrl } from "../../lib/api/base";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { firstThose, hasHomes } from "../../lib/feed/for-sale";
import type { GeoUnit } from "../../lib/feed/geo-unit";
import {
	communityFeatures,
	scoreContext,
	scorePlace,
} from "../../lib/feed/place-score";
import { lookupImage, lookupRowLines } from "../../lib/lookup/result";
import {
	cityLines,
	communityLines,
	homeLines,
	rangeShort,
} from "../../lib/place/lines";
import { placeOfPath } from "../../lib/place/list-cards";
import { openCards, openPlace } from "../../lib/place/open-card";
import {
	type MapRegion,
	type SchoolPin,
	proficiencyStep,
	schoolNote,
	shortSchoolName,
	shouldLabel,
	visibleSchools,
} from "../../lib/schools/school-pins";
import {
	type Point,
	awayWords,
	closestFirst,
	heldTogether,
	nearbyByMile,
	nearestByMiles,
	pileTitle,
	pointOf,
	unmetOf,
} from "../../lib/search/answer";
import {
	ROOM_HOMES,
	ROOM_PLACES,
	ROOM_STREET,
	pointAt,
	pointsWithRoom,
} from "../../lib/search/basic-marks";
import {
	LOOKS,
	type Level,
	NAME_LINES,
	type PlaceLook,
	isFilm,
	lookOf,
} from "../../lib/search/map-looks";
import {
	HOLD_AREA,
	type PlaceCluster,
	clusterAt,
	clusterPlaces,
	countsBeside,
	nameOver,
	namesThatFit,
	placesInView,
	regionCentredOn,
	regionHolding,
	standingApart,
	zoomRegionFor,
} from "../../lib/search/map-places";
import { citiesInTurn, nextAfter, withKept } from "../../lib/search/map-row";
import type { SearchCommunity } from "../../lib/search/search-dto";
import { beginsWord, matchPlaces } from "../../lib/search/typed";
import {
	areaOfUnit,
	whereNamed,
	wherePlaces,
} from "../../lib/search/where-places";
import { trackUsage } from "../../lib/usage/track";
import { useFeedSession } from "../../state/feed-session";
import { useFinderStore } from "../../state/finder";
import { useFunnelStore } from "../../state/funnel";
import { loadLiveHomes } from "../../state/live-homes";
import { usePriorityStore } from "../../state/priorities";
import { useSearchHistory } from "../../state/search-history";
import { colors, kindLine, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The homes' own band, inside the city's (`map-marks.tsx`). */
const HOME_DELTA = 0.12;
/** Zoomed out past the metro, the counties shrink to a smudge: their names
 *  pile into one black knot over Atlanta and the outlines into a grey one
 *  (owner, 2026-12-01: 「缩小了以后地图黑黢黢的」). Names go first — they
 *  stop fitting a little past the opening frame (0.55) — outlines later. */
const COUNTY_NAME_MAX_DELTA = 1.2;
const COUNTY_LINE_MAX_DELTA = 3;

/**
 * What a tap on the map did, to Metro, in a development bundle only.
 *
 * A community that will not open has been reported seven times (six in
 * September, once on 2026-11-28) and has never been reproduced off the
 * owner's phone; every earlier fix was a guess at which of the five tap wires
 * was failing. This says which wires fired for a tap, what the resolver
 * measured, and where it stopped — so the next fix is read off the log.
 */
function tapLog(what: string, detail?: unknown): void {
	if (!__DEV__) return;
	console.warn(`[map-tap] ${what}`, detail === undefined ? "" : detail);
}

/** A place on the map as its card of the row. */
const cardOf = (p: OpenPlace): RowCard => ({
	path: p.path,
	at: { lat: p.lat, lng: p.lng },
	...p.card,
});

/** How far outside its label a name still takes the tap, in screen points.
 *  Little: past it, the tap is for the photograph beside it. */
const NAME_REACH_PX = 4;
/** Half a school's dot, or that of a community with no film. */
const SMALL_DOT_R = 6;
/** How near the middle of a mark a tap opens it: half a finger's target. One
 *  farther off (`MARK_TAP_RADIUS_PX`) only brings its card up. */
const OPEN_REACH_PX = 22;

/** A place a search answers with: its card, and its mark where it has a point. */
type FoundPlace = {
	path: string;
	at: Point | null;
	card: Omit<MapRailCard, "path">;
	community?: { id: string; slug: string; name: string; heroUrl?: string };
	/** A metro area, which its row says in place of "City". */
	metro?: true;
	/** It was not asked for, it is near what was: the line it stands under, and
	 *  "1.6 mi away" where that is measured from the place itself. */
	near?: { under?: string; away?: string };
};

/** A place on the map that opens, with its card on the rail (phase1468). */
type OpenPlace = {
	path: string;
	name: string;
	lat: number;
	lng: number;
	look: PlaceLook;
	card: Omit<MapRailCard, "path">;
};

/** What the row may come to hold: its card is made only once it does. */
type RowPlace = Point & { path: string; whole: () => OpenPlace };
/** A card of the row, and where its place is: a swipe to it takes the map there. */
type RowCard = MapRailCard & { at: Point | null };
/** The row as it was when it was first swiped along. */
type KeptRow = {
	cards: readonly RowCard[];
	/** The communities with no film the map had drawn. */
	basics: readonly SearchCommunity[];
	/** Under other conditions, or once the homes' prices are in, it is another row. */
	filters: FinderFilters;
	priced: boolean;
};

/** Most cards of places with no film in the row, where a view has no film. */
const BASIC_ROW = 20;
/** Most cards after the metro areas', zoomed out. */
const FAR_ROW = 20;

/** Landing spans for the `?focusLat=` deep link — the feed header's Map
 *  button on a community / home card (owner, 2026-09-14: land on the card's
 *  subject, "not just the county area").
 *
 *  The number that decides what you LAND at is `longitudeDelta`, not
 *  `latitudeDelta`: the map view is ~2× taller than wide, and iOS fits a
 *  requested region by showing BOTH spans, so on a phone the delivered
 *  latitude span ≈ `longitudeDelta × 1.6` (aspect × the ~0.83 cos-latitude
 *  squeeze on a degree of longitude here). Community originally asked for
 *  0.05/0.042 — delivered ≈ 0.068, just OUTSIDE `MARK_LABEL_DELTA` (0.06),
 *  which is why it arrived as a field of anonymous circles while home
 *  (0.017 → ≈ 0.028) arrived labelled (owner, 2026-09-15: "zoomin not
 *  enough to see the name … still a lot of community circles" / "Home is
 *  good"). Both pairs now deliver well inside the label band; community
 *  sits a notch wider than home because a neighbourhood is worth a street
 *  or two of context around its dot. */
const FOCUS_POINT_DELTA = {
	community: { latitudeDelta: 0.025, longitudeDelta: 0.018 },
	home: { latitudeDelta: 0.02, longitudeDelta: 0.017 },
	// A metro area's page (phase1470): the whole area — its point is a
	// downtown, not a street to land on.
	area: { latitudeDelta: 0.55, longitudeDelta: 0.45 },
} as const;

/** The deep-link flight's shape (owner, 2026-09-15: "add some effect like
 *  zooming in after redirecting"). The delay lets the metro frame PAINT
 *  before the flight starts — on the tab's first mount the fly used to run
 *  under the tab transition, so arriving read as a cut, not a zoom. Then a
 *  longer run than `flyTo`'s 500ms, because this flight crosses from the
 *  metro span down to a street span and needs the time to read as descent. */
const FOCUS_FLY_DELAY_MS = 350;

/** The List ↔ Map button floats this far above the foot of the page. */
const SWITCH_FOOT = 16;
/** Over the map: clear of the preview rail (a card is 82 high). */
const RAIL_CLEARANCE = 94;

/** A school row's badge, from `k12_schools.level`. */
const LEVEL_SHORT: Record<string, string> = {
	elementary: "Elem",
	middle: "Middle",
	high: "High",
};
const FOCUS_FLY_MS = 900;

/**
 * The map's opening frame: the whole metro area, Cumming to Peachtree City
 * (owner, 2026-12-30: 「展示用整个都会区」; downtown and the inner suburbs until
 * then). A phone shows about 1.15 degrees from top to bottom at this width,
 * just inside the band where the counties have their names.
 */
const METRO_REGION = {
	latitude: 33.93,
	longitude: -84.3,
	latitudeDelta: 1.1,
	longitudeDelta: 0.72,
};

/** While a search is up: the map's share of the page, and what lies over the
 *  map's edges — the box at the top, a name under the lowest mark. */
const FOUND_MAP_SHARE = 0.5;
const FOUND_EDGES = { right: 36, bottom: 58, left: 36 };
const BOX_CLEAR = 76;
/** From the top of the screen's safe area to the box, and under the box or its tags. */
const TOP_GAP = 8;
/** The box alone, before it is measured. */
const TOP_H = 46;
/** Filmed places listed where there is no point to measure miles from. */
const NEAR_ROWS = 8;
const LINE_NO_TOUR = "No video tour yet";

/** "$525K" / "$1.2M" — compact again (owner, 2026-09-13, after seeing the
 *  full digits on the phone: "use k, m for numbers for homes"). The chip IS
 *  the home now, so it is read at a glance and at a glance six digits are
 *  a wall; "$1.2M" is the number a buyer actually says out loud. */
function compactPrice(price: number | undefined): string | undefined {
	if (price === undefined || !Number.isFinite(price) || price <= 0) {
		return undefined;
	}
	if (price >= 1_000_000) {
		return `$${(price / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
	}
	if (price >= 1_000) {
		return `$${Math.round(price / 1_000)}K`;
	}
	return `$${Math.round(price)}`;
}

export default function SearchTab() {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();

	const stage = useFunnelStore((s) => s.stage);
	const signals = useFeedSession((s) => s.signals);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});

	// ── The finder (phase742) ─────────────────────────────────────────────────
	// A list of the filmed communities, found by conditions, laid over the map
	// when the switch asks for it. See the header.
	const view = useFinderStore((s) => s.view);
	const setView = useFinderStore((s) => s.setView);
	const finderFilters = useFinderStore((s) => s.filters);
	const setFilters = useFinderStore((s) => s.setFilters);
	const { homes: liveHomes, failed: homesFailed } = useLiveHomes();
	const priorities = usePriorityStore((s) => s.weights);
	const finder = useMemo(() => {
		const ctx = scoreContext(signals, pool, priorities);
		const areaOf = areaOfUnit(pool.areas);
		const scored = pool.communities.map((card) => {
			const features = communityFeatures(card);
			const inArea = areaOf(card.geoUnitId);
			const entry: FinderEntry = {
				id: card.id,
				name: card.name,
				city: card.city,
				...(card.state ? { state: card.state } : {}),
				...(inArea ? { area: inArea } : {}),
				features,
				...(card.priceRange ? { priceRange: card.priceRange } : {}),
				card,
			};
			return { entry, score: scorePlace(features, ctx).total };
		});
		// Those with homes for sale first (`for-sale.ts`); in each part the best
		// match first once the buyer has said or liked anything, and the pool's
		// own order until then (a stable sort keeps it among equals).
		const ordered = scored.some((x) => x.score !== 0);
		return {
			entries: withParts(
				firstThose(
					(ordered
						? [...scored].sort((a, b) => b.score - a.score)
						: scored
					).map((x) => x.entry),
					(e) => hasHomes(e.card),
				),
			),
		};
	}, [signals, pool, priorities]);
	/** The cities and metro areas Where offers, wherever they are (phase1602). */
	const basicNames = useBasicNames();
	const whereOffers = useMemo(
		() => wherePlaces(pool, basicNames),
		[pool, basicNames],
	);
	const everyPlace = useMemo(
		(): FoundEntry[] => [
			...whereOffers.areas,
			...whereOffers.cities,
			...finder.entries,
		],
		[whereOffers, finder.entries],
	);
	const among = useMemo(
		() => ({ places: everyPlace, homes: liveHomes }),
		[everyPlace, liveHomes],
	);
	const narrowed = groupsOn(finderFilters).length > 0;
	/** What the list holds: what the conditions leave, or with none set every
	 *  community. Null while that is not known: the homes are not in yet. */
	const listed = useMemo(
		(): Found<FoundEntry>[] | null =>
			liveHomes
				? findByHomes(everyPlace, liveHomes, finderFilters)
				: narrowed
					? null
					: findByHomes(everyPlace, new Map(), NO_FILTERS),
		[everyPlace, liveHomes, finderFilters, narrowed],
	);
	/** What the map draws in place of all it has; null when nothing is set. */
	const found = useMemo(
		() => (narrowed ? (listed ?? []).map((f) => f.place) : null),
		[narrowed, listed],
	);
	const foundIds = useMemo(
		() => found && new Set(found.map((e) => e.id)),
		[found],
	);
	const entryById = useMemo(
		() => new Map(finder.entries.map((e) => [e.id, e])),
		[finder.entries],
	);
	/** Where each stands in the list: the map's row has them in the same order. */
	const placeInList = useMemo(
		() => new Map(finder.entries.map((e, i) => [e.id, i])),
		[finder.entries],
	);
	/** A community on a card: the prices asked there now, and how many of its
	 *  homes fit. One with no film has the card it had. */
	const cardLines = useMemo(
		() => (c: Parameters<typeof communityLines>[0] & { id: string }) => {
			const entry = entryById.get(c.id);
			const lines = communityLines(entry?.card ?? c);
			if (!entry || !liveHomes) return lines;
			const live = liveHomes.get(c.id);
			const asking = askingRange(live?.homes ?? []);
			return {
				name: lines.name,
				where: lines.where,
				...(asking ? { price: rangeShort(asking) } : {}),
				figures: [homesWordsOf(entry, live, finderFilters)],
			};
		},
		[entryById, liveHomes, finderFilters],
	);
	const noteOpen = (places: number, index: number) =>
		trackUsage({
			type: "finder_open",
			places,
			index,
			conditions: groupsOn(finderFilters).flatMap((g) =>
				g === "kinds" || g === "traits" || g === "amenities"
					? finderFilters[g].map((v) => `${g}:${v}`)
					: g,
			),
		});
	/** A tile of the list: the deck of what the list holds, from it. */
	const openFound = (list: readonly FoundEntry[], index: number) => {
		const cards = list.flatMap((e) => (e.level ? [] : [e.card]));
		if (cards.length < list.length || list.length === 1) {
			const paths = list.map((e) =>
				e.level ? e.path : `/community/${e.card.slug}`,
			);
			const path = paths[index];
			if (path) openAmong(paths, path);
			return;
		}
		noteOpen(cards.length, index);
		openCards(cards, index, "search");
	};
	/** A place the search or the map shows: its card, among theirs. */
	const openAmong = (paths: readonly string[], path: string) => {
		noteOpen(paths.length, Math.max(paths.indexOf(path), 0));
		void openPlace(paths, path, "search");
	};

	const [query, setQuery] = useState("");
	/** The box is in use: the page of places is under it, or a search's answer. */
	const [boxOpen, setBoxOpen] = useState(false);
	/** The words as they stand were searched for, not only looked up among the places. */
	const [sought, setSought] = useState(false);
	/** The box has the keyboard. */
	const [focused, setFocused] = useState(false);
	const type = (typed: string) => {
		setQuery(typed);
		setSought(false);
	};
	// ── Past searches (phase744) ──────────────────────────────────────────────
	// Remembered when a search led somewhere — a result opened, or Search
	// pressed on the keyboard (`lib/search/history.ts`).
	const pastSearches = useSearchHistory((s) => s.queries);
	const rememberSearch = useSearchHistory((s) => s.remember);
	const clearPastSearches = useSearchHistory((s) => s.clear);
	// A pasted link is looked up as the home it names (phase1148): it is
	// never searched for by name, and it is not a search to keep.
	const linked = hasLink(query);
	const remember = () => {
		if (!linked) rememberSearch(query);
	};

	/** What the words name among the places that can be chosen. */
	const named = useMemo(
		() => whereNamed(query, whereOffers, finder.entries, liveHomes),
		[query, whereOffers, finder.entries, liveHomes],
	);
	// Words that name no place — an address, a ZIP, a link, a name we do not
	// know — are searched for as they are typed.
	const searching =
		query.trim().length >= MIN_QUERY_LEN &&
		(sought || linked || named.length === 0);
	const searchFor = (words: string) => {
		setQuery(words);
		setSought(true);
		rememberSearch(words);
		Keyboard.dismiss();
	};
	const closeSearch = () => {
		// Closed on what it found: that search was still made (phase1001 —
		// only an opened result or the keyboard's Search kept one, so a buyer
		// who read the list and left had no Recent).
		if (searching && matched > 0) remember();
		type("");
		setBoxOpen(false);
		setFocused(false);
		setPinning(false);
		Keyboard.dismiss();
	};
	// ── Requesting a community (phase625) ─────────────────────────────────────
	/** The candidate chosen for the request, from its row or its pin. */
	const [pick, setPick] = useState<string | null>(null);
	/** "None of these": the map carries the centre pin, the sheet its panel. */
	const [pinning, setPinning] = useState(false);
	/** What was last asked for — a community's id, or the words — so its button reads "Asked ✓". */
	const [requested, setRequested] = useState<string | null>(null);
	// The search endpoint answers TYPED questions only — browsing is the
	// viewport feed (`useMapContent` below), not a hidden query.
	const search = useSearch(searching && !linked ? query : "");
	// A street address typed, or a home's link pasted: which community that
	// house is in (phase977; a link since phase1148).
	const { lookup, looking } = useLookupPreview(query);

	const mapRef = useRef<MapView>(null);

	// ── What a typed search found (phase748, on the map since phase1500) ───────
	// The filmed communities on the phone answer at once, by name or city —
	// and when the server cannot; the server's answer adds cities, schools,
	// and any community the phone does not hold.
	const words = query.trim();
	const hits = search.result;
	/** The server has answered these very words, not the ones before them. */
	const isAnswered = hits !== null && search.answers === words;
	/** The filmed communities, by id — what a map card and a row read figures from. */
	const filmedById = useMemo(
		() => new Map(pool.communities.map((c) => [c.id, c])),
		[pool.communities],
	);
	const localFound = useMemo(
		() =>
			searching ? matchPlaces(finder.entries, query, (e) => e.card.name) : [],
		[searching, finder.entries, query],
	);
	/** What the words were, when no filmed place is what was asked for. */
	const unmet = useMemo(
		() =>
			hits && isAnswered && !looking && !lookup?.address
				? unmetOf(words, hits, localFound.length)
				: null,
		[words, hits, isAnswered, looking, lookup, localFound.length],
	);
	/** The middle of the map before the words were typed: what "near here" is near. */
	const restAt = useRef<Point>({
		lat: METRO_REGION.latitude,
		lng: METRO_REGION.longitude,
	});
	/** What the communities at the foot of the answer are near (phase1506). */
	const nearWhat = useMemo((): {
		at: Point;
		says: string;
		/** `at` is the place itself, so miles from it mean something. */
		measured: boolean;
	} | null => {
		const by = (p: { name: string; lat?: number; lng?: number }) => {
			const at = pointOf(p);
			return at
				? { at, says: `Communities near ${p.name}`, measured: true }
				: null;
		};
		const mapWas = {
			at: restAt.current,
			says: "Communities near where the map was",
			measured: false,
		};
		switch (unmet?.kind) {
			case "known": {
				const near = by(unmet.place);
				// A city's point is one of its communities', not its middle.
				return near ? { ...near, measured: !!unmet.place.communityId } : mapWas;
			}
			case "several": {
				const chosen = unmet.candidates.find((c) => c.id === pick);
				if (!chosen) return null;
				// Several have the name: this one is said with its city.
				const name = [chosen.name, chosen.city].filter(Boolean).join(", ");
				return by({ ...chosen, name });
			}
			case "unknown":
				return mapWas;
			case "close":
				return null;
		}
		// A school, when no place answered with it.
		if (!hits || !isAnswered || looking || lookup?.address) return null;
		const [school] = hits.schools;
		const places =
			localFound.length +
			hits.communities.length +
			hits.cities.length +
			hits.areas.length;
		return school && places === 0 ? by(school) : null;
	}, [unmet, pick, hits, isAnswered, looking, lookup, localFound.length]);
	/** The places the cards are of, in their order — also the deck a card opens
	 *  in: the cities first, then the communities (phase1469). */
	const foundPlaces = useMemo((): FoundPlace[] => {
		if (!searching) return [];
		const community = (
			c: Omit<SearchCommunity, "state"> | SearchCommunity | CommunityCardV3,
			near?: FoundPlace["near"],
		): FoundPlace => ({
			path: `/community/${c.slug}`,
			at: pointOf(c),
			card: {
				kind: "community",
				lines: cardLines(c),
				...(c.heroUrl ? { thumbUrl: c.heroUrl } : {}),
			},
			community: c,
			...(near ? { near } : {}),
		});
		const nearby = nearWhat
			? nearWhat.measured
				? nearbyByMile(pool.communities, nearWhat.at).map((n) =>
						community(n.place, { under: n.under, away: awayWords(n.miles) }),
					)
				: nearestByMiles(pool.communities, nearWhat.at, NEAR_ROWS).map((n) =>
						community(n.place, {}),
					)
			: [];
		const local = new Set(localFound.map((e) => e.id));
		const met = [
			...(hits?.cities ?? []).map((c): FoundPlace => {
				const glance = pool.geoUnits.find(
					(u) => u.id === `city:${c.slug}`,
				)?.glance;
				return {
					path: `/city/${c.slug}`,
					at: pointOf(c),
					card: {
						kind: "area",
						lines: cityLines({
							name: c.name,
							state: c.state,
							...(c.county ? { county: c.county } : {}),
							...(glance ? { glance } : {}),
						}),
						...(c.posterUrl ? { thumbUrl: c.posterUrl } : {}),
					},
				};
			}),
			...(hits?.areas ?? []).map((a): FoundPlace => {
				const path = `/area/${a.slug}`;
				const glance = pool.areas?.find((u) => u.areaSlug === a.slug)?.glance;
				return {
					path,
					at: pointOf(a),
					card: {
						kind: "area",
						lines: {
							...cityLines({ name: a.name, ...(glance ? { glance } : {}) }),
							where: a.state,
						},
						...(a.posterUrl ? { thumbUrl: a.posterUrl } : {}),
					},
					metro: true,
				};
			}),
			...localFound.map((e) => community(e.card)),
			...(hits?.communities ?? [])
				.filter((c) => !local.has(c.id))
				.map((c) => community(c)),
		];
		if (unmet?.kind === "several") {
			const filmed = unmet.candidates.flatMap((c) => {
				const card = filmedById.get(c.id);
				if (card) return [community(card)];
				// A card of its photographs, or of a film newer than the pool.
				return c.slug
					? [community({ ...c, slug: c.slug, city: c.city ?? "" })]
					: [];
			});
			const has = new Set(filmed.map((f) => f.path));
			return [...filmed, ...nearby.filter((f) => !has.has(f.path))];
		}
		if (unmet?.kind === "close") {
			return closestFirst(words, met, (f) => f.card.lines.name);
		}
		return unmet ? nearby : [...met, ...nearby];
	}, [
		searching,
		words,
		hits,
		localFound,
		unmet,
		nearWhat,
		filmedById,
		cardLines,
		pool.communities,
		pool.geoUnits,
		pool.areas,
	]);
	const foundHomes = searching ? (hits?.listings ?? []) : [];
	/** How many answer the words, the places that are only near left out. */
	const matched =
		foundPlaces.filter((f) => !f.near).length +
		(hits?.schools.length ?? 0) +
		foundHomes.length;
	/** The communities with no card that a request may mean: ringed, each with what can be done. */
	const candidates =
		unmet?.kind === "several"
			? unmet.candidates.filter((c) => !filmedById.has(c.id) && !c.slug)
			: [];
	/** The pin is being placed: the map has the page, and a panel under it. */
	const pinMode = pinning && searching;
	/** A house looked up by its address, on the map: it opens what its card does. */
	const addressMark =
		searching && !pinMode && lookup?.address
			? {
					...lookup.address,
					path: `/lookup/result?q=${encodeURIComponent(query)}`,
				}
			: null;
	/** The mark last tapped, or the card last swiped to. */
	const [activeMark, setActiveMark] = useState<string | null>(null);
	/** A mark tapped among a search's: its card comes into view. */
	const [brought, setBrought] = useState<{ path: string } | null>(null);

	// ── Counties ──────────────────────────────────────────────────────────────
	// Their outlines and names, and nothing to tap (phase1083). A failure is
	// deliberately not surfaced: the tab's own job is searching, and it still
	// works — the map is only without its county lines.
	const { areas: areaData } = useAreas();
	/** What the map is currently showing — the whole tab keys off it now:
	 *  the zoom bands, the viewport feed, the school layer, the labels. Only
	 *  `onRegionChangeComplete` writes it, which fires when a gesture ENDS,
	 *  not through the pan, so this is a handful of renders and not a stream
	 *  of them. */
	const [region, settleOn] = useState<MapRegion>(METRO_REGION);
	/** The last touch of the map before the row moved it: while there is none
	 *  after it, the map is where the row took it. Undefined once it was moved
	 *  some other way. */
	const fingerBefore = useRef<{ x: number; y: number } | null | undefined>(
		undefined,
	);
	/** The row being swiped along: it stays as it is while the map goes from one
	 *  of its places to the next (phase1661). Any other move of the map is a new
	 *  view, and a new row. */
	const [keptRow, setKeptRow] = useState<KeptRow | null>(null);
	const setRegion = useCallback((to: MapRegion) => {
		fingerBefore.current = undefined;
		setKeptRow(null);
		settleOn(to);
	}, []);
	const kept =
		keptRow &&
		!searching &&
		keptRow.filters === finderFilters &&
		keptRow.priced === (liveHomes !== null)
			? keptRow
			: null;

	// ── The zoom bands ────────────────────────────────────────────────────────
	/** Past the city band the map has CONTENT — dots, and the viewport feed
	 *  that supplies them. Before it, counties are the subject. */
	const cityBand = region.latitudeDelta <= CITY_DELTA;
	const homesBand = region.latitudeDelta <= HOME_DELTA;
	/** Words (community names, home prices) appear only past a fixed zoom —
	 *  the owner's rule (2026-09-13: "no names until zoom in enough"). The
	 *  street band also brings the schools out. */
	const marksLabelled = region.latitudeDelta <= MARK_LABEL_DELTA;

	/** The browse feed: whatever is inside the visible box, re-asked when a
	 *  pan or zoom settles. Kept (not cleared) while zoomed out — the bands
	 *  hide the marks anyway. */
	const mapContent = useMapContent(region, cityBand && !searching);

	// ── The school layer ──────────────────────────────────────────────────────
	// Icons for the schools themselves (owner,
	// 2026-09-10: "School should be the top one, show school icons on map and
	// their coverage area"). Their COVERAGE AREAS are not drawn: the
	// `attendance_zones` table has never been seeded, and a district outline is
	// a different claim than a zone — see `lib/schools/school-pins.ts`.
	//
	// At STREET zoom (owner, 2026-09-13: schools are core map content, by
	// zoom like everything else), in the NEUTRAL colour — scores without a
	// legend would be a claim with no key, and the lens that carried one is
	// gone (phase411).
	const { schools: schoolData } = useSchools();
	const schoolsOn = marksLabelled;
	const schoolPins = useMemo(
		() => (schoolsOn ? visibleSchools(schoolData.schools, region) : []),
		[schoolsOn, schoolData.schools, region],
	);
	/** Names go on the pins only when they fit. See `shouldLabel`. */
	const schoolsLabelled = shouldLabel(schoolPins.length);

	/** Fly to a city — a SEARCH answer (sheet row tap, `focus` deep link),
	 *  never a map tap. Lands inside the city band, where the viewport feed
	 *  takes over and the communities are simply there. */
	const flyTo = (u: GeoUnit) => {
		const target = {
			latitude: u.centroid.lat,
			longitude: u.centroid.lng,
			latitudeDelta: 0.18,
			longitudeDelta: 0.15,
		};
		mapRef.current?.animateToRegion(target, 500);
		// Same guard as the point deep link below: `onRegionChangeComplete` is
		// not guaranteed after a programmatic animation, and the bands + the
		// viewport fetch key off `region` — write the known destination now.
		setRegion(target);
	};

	/** Fly to a school found by name or ZIP (phase410): street zoom, where the
	 *  school pins are drawn and the communities around it show by name. */
	const flyToSchool = (school: { lat: number; lng: number }) => {
		Keyboard.dismiss();
		const target = {
			latitude: school.lat,
			longitude: school.lng,
			...FOCUS_POINT_DELTA.community,
		};
		mapRef.current?.animateToRegion(target, 500);
		setRegion(target);
	};

	/**
	 * Open a community's explore page from a dot tap — the same destination the
	 * sheet rows push, reachable by TWO event paths on purpose. A dot's tap
	 * arrives either through its own `Marker.onPress` or through the map-level
	 * `onMarkerPress` (whose `identifier` names the community); on iOS both are
	 * driven by the same annotation selection and can BOTH fire for one tap,
	 * so the second arrival inside a beat is dropped rather than pushed as a
	 * second screen. Why two paths at all: the Marker-level callback is the
	 * one that kept silently not arriving for the small custom-view dots
	 * (owner, 2026-09-12 ×2 — "goes back to city view", then "should go to
	 * community explore page"), and the map-level event is delivered
	 * independently of the marker's own JS wiring.
	 */
	/**
	 * One door out of this screen, for every mark and every tap path.
	 *
	 * The window swallows a second arrival because one tap can reach JS on
	 * several wires at once — a marker's own `onPress`, the map-level
	 * `onMarkerPress`, a hit polygon, and the gesture-handler tap all funnel
	 * here, and on iOS more than one of them can fire for the same finger.
	 */
	/**
	 * The MAP's own size in points, measured — not the window's.
	 *
	 * `region.latitudeDelta` is the span of the MAP VIEW, so converting a
	 * coordinate difference into screen points has to divide by the map's
	 * height. `claimTap` divided by the WINDOW height instead, and the map
	 * is shorter than the window by the tab bar (~83pt of 844, an 11%
	 * overestimate of every vertical distance) and by the sheet when a
	 * search is open (down to ~280pt, a 3× overestimate). An 11% error is
	 * invisible in the middle of a mark and decisive at its edge: a tap 33pt
	 * from a community computed as 36.6pt and fell outside the 36pt radius.
	 * Horizontal distances were always right — the map is full width — which
	 * is why the failures looked arbitrary rather than uniform, and why a
	 * row of marks could read as "隔一个可以点一个" (owner, 2026-09-14).
	 */
	const [mapSize, setMapSize] = useState({ w: width, h: height });
	/** The page's own size: a search's map takes a share of it. */
	const [pageSize, setPageSize] = useState({ w: width, h: height });
	const foundMap = {
		w: pageSize.w,
		h: Math.round(pageSize.h * FOUND_MAP_SHARE),
	};
	useEffect(() => {
		if (searching) return;
		restAt.current = { lat: region.latitude, lng: region.longitude };
	}, [searching, region]);

	/** What the map is moved to hold: the places, else the schools, else the homes. */
	const foundPoints = useMemo((): Point[] => {
		if (!searching) return [];
		// One of several chosen: the map goes in to it and what is near it.
		if (unmet?.kind === "several" && nearWhat) {
			const near = foundPlaces.filter((f) => f.near);
			return [nearWhat.at, ...near.flatMap((f) => f.at ?? [])];
		}
		// "Hamilton Mill" has the letters of "milton": it is among the cards,
		// and does not draw the map away from Milton.
		const asked = foundPlaces.filter(
			(f) =>
				beginsWord(f.card.lines.name, words) ||
				beginsWord(f.card.lines.where, words),
		);
		const own = [
			...(lookup?.address ? [lookup.address] : []),
			...(unmet?.kind === "known" ? [unmet.place] : []),
			...(unmet?.kind === "several" ? unmet.candidates : []),
			...(!unmet && asked.length > 0 ? asked : foundPlaces).map(
				(f) => f.at ?? {},
			),
		].flatMap((p) => pointOf(p) ?? []);
		// A school keeps the map: the communities near it are around it.
		if (hits && !unmet && nearWhat) own.unshift(nearWhat.at);
		return heldTogether(
			own.length > 0
				? own
				: [...(hits?.schools ?? []), ...(hits?.listings ?? [])].flatMap(
						(p) => pointOf(p) ?? [],
					),
		);
	}, [searching, words, lookup, unmet, nearWhat, hits, foundPlaces]);

	/** A search's communities as marks: on their own where there is room, else
	 *  a count. None while a pin is being placed. */
	const foundMarks = useMemo(() => {
		const places = foundPlaces.flatMap((f) =>
			f.community && f.at
				? [
						{
							id: f.community.id,
							slug: f.community.slug,
							name: f.community.name,
							...(f.community.heroUrl ? { heroUrl: f.community.heroUrl } : {}),
							...f.at,
						},
					]
				: [],
		);
		return standingApart(
			pinMode ? [] : places,
			region,
			mapSize,
			(p) => `/community/${p.slug}` === activeMark,
		);
	}, [foundPlaces, pinMode, region, mapSize, activeMark]);

	const lastNav = useRef(0);
	const navigateTo = (path: string) => {
		const now = Date.now();
		if (now - lastNav.current < 800) {
			tapLog("dropped as a repeat", path);
			return;
		}
		lastNav.current = now;
		tapLog("open", path);
		// A mark opened off a typed search is that search leading somewhere.
		if (searching) remember();
		// A community opens its film (phase1083), as its tile in the list does:
		// in a deck of the rail's communities, or of what was found, from this
		// one — or on its own, when there is no card for it. A home opens its page.
		if (placeOfPath(path)) openAmong(cardPaths, path);
		else router.push(path);
	};
	/** Where the finger last came down, in the map's own points; a new one each time. */
	const finger = useRef<{ x: number; y: number } | null>(null);
	/** The touch that brought the last card up. */
	const raisedBy = useRef<{ x: number; y: number } | null>(null);
	/**
	 * What a tap on a mark does, on every wire (phase503): it brings the mark's
	 * card up, on the rail or among a search's cards. The one whose card is up
	 * already, ringed, opens, as its card does (phase1587); so does a mark with
	 * no card. `on` is whether the tap was on the mark, not only nearest to it.
	 */
	const pressMark = (path: string, on = true) => {
		// Not in the row being swiped along: its card is in that of this view.
		if (kept && !cardPaths.includes(path)) setKeptRow(null);
		// A place with no film has its card on the rail once it is tapped.
		if (basicPoints.some((p) => p.path === path)) setTappedBasic(path);
		else if (
			!cardPaths.includes(path) &&
			!filmCards.some((c) => c.path === path)
		) {
			navigateTo(path);
			return;
		}
		if (path !== upCard) raisedBy.current = finger.current;
		// One touch comes on several wires: the one that brought the card up
		// does not open it as well.
		else if (on && raisedBy.current !== finger.current) {
			navigateTo(path);
			return;
		}
		tapLog("card up", path);
		setActiveMark(path);
		setBrought({ path });
	};
	const openCommunity = (slug: string) => pressMark(`/community/${slug}`);

	/**
	 * Resolve a tap on the map to the mark nearest it, and OPEN that mark.
	 *
	 * It decides between kinds rather than deferring to them. Until now it
	 * only ever opened communities and *yielded* when a home chip was
	 * closer, on the assumption that the home's own `Marker.onPress` would
	 * take it from there. On the owner's device that assumption is false —
	 * marker presses are exactly what keeps missing — so a community with a
	 * home beside it was permanently dead: the resolver stepped aside and
	 * nothing else ever answered (owner, 2026-09-14: "有些可以点 有些不能,
	 * 比如 Echo Woods"). One resolver, one decision, one navigation.
	 *
	 * Distance is in SCREEN points via the current region's spans, and it is
	 * measured to where each mark is DRAWN, not to its raw coordinate: a
	 * community's photo dot is anchored on its point (see
	 * `COMMUNITY_ANCHOR`), so the two now agree. They did not before, which
	 * is the other half of his report — the dot was drawn ~15pt above the
	 * coordinate this compared against, so a tap that landed high on the
	 * photo fell outside the radius and did nothing, and re-aiming after a
	 * zoom flipped a mark between working and not.
	 */
	const claimTap = (tap: LatLng | undefined, fallbackSlug?: string) => {
		// One tap reaches several wires: after the one that flew in to a green
		// dot, the rest are that same tap, on a map that has moved.
		if (tap && Date.now() - lastPlaceZoom.current < 800) return;
		/** On this mark itself, and no school's dot is nearer. */
		const isOn = (mark: Point) =>
			tap !== undefined &&
			clusterAt(
				[...schoolPins, ...(searching ? (hits?.schools ?? []) : []), mark],
				tap,
				region,
				mapSize,
				OPEN_REACH_PX,
			) === mark;
		if (addressMark && isOn(addressMark)) {
			pressMark(addressMark.path);
			return;
		}
		const films = searching || cityBand ? (shown?.communities ?? []) : [];
		const on = tap && markUnder(tap, films);
		if (on) {
			pressMark(on);
			return;
		}
		const basic = tap && pointAt(openPoints, filmPoints, tap, region, mapSize);
		if (basic) {
			pressMark(basic.path, isOn(basic));
			return;
		}
		if (!tap) {
			// Apple Maps always sends the coordinate; this is the Google-Maps-
			// on-iOS shape, where a polygon press names only its own id. Then
			// the polygon that fired IS the answer.
			if (fallbackSlug) openCommunity(fallbackSlug);
			return;
		}
		const px = (lat: number, lng: number) => {
			const dx =
				(Math.abs(lng - tap.longitude) / region.longitudeDelta) * mapSize.w;
			const dy =
				(Math.abs(lat - tap.latitude) / region.latitudeDelta) * mapSize.h;
			return Math.hypot(dx, dy);
		};
		// Where the tap fell from the nearest community's point, in screen
		// points: right of it and below it. Logged for every tap — it is the
		// measurement of how far the mark is drawn from its point.
		let off: { slug: string; right: number; below: number } | undefined;
		for (const c of films) {
			if (c.lat === undefined || c.lng === undefined) continue;
			const right = Math.round(
				((tap.longitude - c.lng) / region.longitudeDelta) * mapSize.w,
			);
			const below = Math.round(
				((c.lat - tap.latitude) / region.latitudeDelta) * mapSize.h,
			);
			if (!off || Math.hypot(right, below) < Math.hypot(off.right, off.below)) {
				off = { slug: c.slug, right, below };
			}
		}
		tapLog("tap from the nearest point", off);
		let best: { path: string; d: number; at: Point } | undefined;
		const consider = (path: string, at: Point) => {
			const d = px(at.lat, at.lng);
			if (d <= MARK_TAP_RADIUS_PX && (!best || d < best.d)) {
				best = { path, d, at };
			}
		};
		for (const p of placeMarks) consider(p.path, p);
		for (const c of films) {
			const at = pointOf(c);
			if (at) consider(`/community/${c.slug}`, at);
		}
		if (searching || homesBand) {
			for (const l of shown?.listings ?? []) {
				const at = pointOf(l);
				if (at) consider(`/listing/${l.id}`, at);
			}
		}
		// A count beside a photograph: the nearer of the two has the tap.
		const count = clusterAt(counts, tap, region, mapSize);
		if (count && (!best || px(count.lat, count.lng) < best.d)) {
			zoomToPlace(tap);
			return;
		}
		if (!best) {
			// What the nearest mark was, and how far: a tap that opens nothing
			// is either far from every mark or measured against the wrong map.
			let nearest = Number.POSITIVE_INFINITY;
			for (const c of films) {
				if (c.lat === undefined || c.lng === undefined) continue;
				nearest = Math.min(nearest, px(c.lat, c.lng));
			}
			tapLog("no mark in reach", {
				communities: films.length,
				nearestPt: Math.round(nearest),
				radiusPt: MARK_TAP_RADIUS_PX,
				latDelta: region.latitudeDelta,
				map: mapSize,
			});
			return;
		}
		pressMark(best.path, isOn(best.at));
	};
	/**
	 * A press on a mark. Where two frames lie over each other MapKit gives the
	 * tap to either, the one under as readily as the one on top, and reports
	 * that mark's own point as the tap's: a tap on a city's name could bring up
	 * a community beside it (phase1468). So on iPhone the finger decides.
	 */
	const claimPress = (path: string) => {
		if (Platform.OS !== "ios" || !finger.current || !mapRef.current) {
			pressMark(path);
			return;
		}
		mapRef.current
			.coordinateForPoint(finger.current)
			.then((coord) => claimTap(coord))
			.catch(() => pressMark(path));
	};

	const onMapPress = (e: MapPressEvent) => {
		tapLog("wire: map press");
		// With the box open, a tap on the map only puts it away (and its
		// past searches with it) — the map is what the buyer wanted back.
		if (focused) {
			Keyboard.dismiss();
			return;
		}
		claimTap(e.nativeEvent.coordinate);
	};

	/**
	 * Finger-sized in DEGREES — the half-width of a community's invisible hit
	 * polygon, recomputed per zoom so the target stays the same size on the
	 * glass as the map scales. Geographic overlays are the only tap delivery
	 * iOS has never dropped for us (phase284 proved it with the visible
	 * boundary; removing that boundary in phase288 took the taps with it),
	 * and an overlay must be sized in geography.
	 */
	const hitLatDeg = (region.latitudeDelta * MARK_TAP_RADIUS_PX) / mapSize.h;
	const hitLngDeg = (region.longitudeDelta * MARK_TAP_RADIUS_PX) / mapSize.w;

	/** The live places (phase531): one green mark per cluster of filmed
	 *  communities and cities, so a buyer zoomed out to the country sees where
	 *  Percho is and pinches in for the rest. They run all the way down to the
	 *  city band, where the community dots take over — phase531 stopped them
	 *  at the county-name band and left the metro empty between the two (owner,
	 *  2026-12-02: 「突然就都没了 然后再放大 会出现之前的那种社区圆圈」,
	 *  phase534). A lone place is named only past the county names, so the
	 *  metro is not words again. A tap on a mark flies in to it — the one
	 *  exception to "a tap never re-frames the map" (2026-09-13), by the
	 *  owner's word (phase536, `zoomToPlace`). */
	const livePlaces = useMapPlaces();
	/** The filmed cities, each with its card. */
	const cityPlaces = useMemo(
		() =>
			citiesInTurn(
				livePlaces.filter((p) => p.kind === "city"),
				pool,
			).map((p): OpenPlace => {
				// Its figures are on its card in the pool.
				const unit = pool.geoUnits.find((u) => u.citySlug === p.slug);
				const thumbUrl = p.posterUrl ?? unit?.heroUrl;
				return {
					path: `/city/${p.slug}`,
					name: p.name,
					lat: p.lat,
					lng: p.lng,
					look: "city",
					card: {
						kind: "area",
						lines: cityLines({
							name: p.name,
							...(p.state ? { state: p.state } : {}),
							...(p.county ? { county: p.county } : {}),
							...(unit?.glance ? { glance: unit.glance } : {}),
						}),
						...(thumbUrl ? { thumbUrl } : {}),
					},
				};
			}),
		[livePlaces, pool],
	);
	/**
	 * What the row is filled from, in view and past the edges (phase1661; owner,
	 * 2027-01-01: 「底下的列表也不要只放一个…Greater Atlanta」): while the map shows
	 * counts the cities, and closer in, or under the finder's conditions, the
	 * filmed communities those leave.
	 */
	const rowFrom = useMemo((): readonly RowPlace[] => {
		if (searching) return [];
		if (!cityBand && !found) {
			return cityPlaces.map((p) => ({ ...p, whole: () => p }));
		}
		const cards = found
			? found.flatMap((e) => (e.level ? [] : [e.card]))
			: pool.communities;
		return cards.flatMap((c): RowPlace[] => {
			const at = pointOf(c);
			if (!at) return [];
			const path = `/community/${c.slug}`;
			const whole = (): OpenPlace => ({
				path,
				name: c.name,
				...at,
				look: "community",
				card: {
					kind: "community",
					lines: cardLines(c),
					...(c.heroUrl ? { thumbUrl: c.heroUrl } : {}),
				},
			});
			return [{ path, ...at, whole }];
		});
	}, [searching, cityBand, found, cityPlaces, pool.communities, cardLines]);
	const farRow = useMemo(
		() =>
			cityBand
				? []
				: placesInView(rowFrom, region)
						.slice(0, FAR_ROW)
						.map((p) => p.whole()),
		[cityBand, rowFrom, region],
	);
	/** The counts, without the place at `but`, which has a mark of its own. */
	const countsWithout = useCallback(
		(but?: string): PlaceCluster[] => {
			if (searching) return foundMarks.groups;
			if (cityBand) return [];
			// Under the finder's conditions, what they leave.
			if (found) {
				return clusterPlaces(
					found.flatMap((e) => {
						// A city and a metro area have marks of their own (`openPlaces`).
						if (e.level || `/community/${e.card.slug}` === but) return [];
						const at = pointOf(e.card);
						return at ? [{ name: e.card.name, ...at }] : [];
					}),
					region,
					mapSize,
				);
			}
			return countsBeside(
				clusterPlaces(
					livePlaces.filter((p) => `/${p.kind}/${p.slug}` !== but),
					region,
					mapSize,
				),
				(pool.areas ?? []).flatMap((u) => (u.areaSlug ? [u.centroid] : [])),
				region,
				mapSize,
				LOOKS.area.r,
			);
		},
		[
			searching,
			foundMarks,
			cityBand,
			found,
			region,
			mapSize,
			livePlaces,
			pool.areas,
		],
	);
	const placeClusters = useMemo(() => countsWithout(), [countsWithout]);
	/** The counties' names go once the map is about its content. */
	const countiesNamed =
		!homesBand && region.latitudeDelta <= COUNTY_NAME_MAX_DELTA;
	const placesNamed =
		!searching && region.latitudeDelta > COUNTY_NAME_MAX_DELTA;

	/** Whether a place has a film, by its path; all do until the list of them is here. */
	const filmed = useMemo(() => {
		const paths = new Set([
			...livePlaces.map((p) => `/${p.kind}/${p.slug}`),
			...pool.communities.map((c) => `/community/${c.slug}`),
			...(pool.areas ?? []).map((u) => `/area/${u.areaSlug}`),
		]);
		return (path: string) => livePlaces.length === 0 || paths.has(path);
	}, [livePlaces, pool.communities, pool.areas]);
	const lookAt = (level: Level, path: string) => lookOf(level, filmed(path));

	/** The filmed cities, from the city band in, and the filmed metro areas while
	 *  the map shows counts; over a search the cities and areas it found, and
	 *  under the finder's conditions those Where names. */
	const openPlaces = useMemo((): OpenPlace[] => {
		if (searching) {
			return foundPlaces.flatMap((f) =>
				f.at && f.card.kind === "area"
					? [
							{
								...f.at,
								path: f.path,
								name: f.card.lines.name,
								look: lookOf(f.metro ? "area" : "city", filmed(f.path)),
								card: f.card,
							},
						]
					: [],
			);
		}
		if (found) {
			return found.flatMap((e): OpenPlace[] => {
				if (!e.level || !e.point) return [];
				const thumbUrl = e.thumbUrl ?? e.imageUrl;
				return [
					{
						path: e.path,
						name: e.name,
						...e.point,
						look: lookOf(e.level, e.filmed),
						card: {
							kind: e.level === "area" ? "metro" : "area",
							lines: e.lines,
							...(thumbUrl ? { thumbUrl } : {}),
						},
					},
				];
			});
		}
		if (!cityBand) {
			return (pool.areas ?? []).flatMap((u) =>
				u.areaSlug
					? {
							path: `/area/${u.areaSlug}`,
							name: u.name,
							...u.centroid,
							look: "area" as const,
							card: {
								kind: "metro" as const,
								lines: {
									...cityLines({
										name: u.name,
										...(u.glance ? { glance: u.glance } : {}),
									}),
									where: u.state,
								},
								...(u.heroUrl ? { thumbUrl: u.heroUrl } : {}),
							},
						}
					: [],
			);
		}
		return placesInView(cityPlaces, region);
	}, [
		searching,
		foundPlaces,
		filmed,
		found,
		cityBand,
		pool.areas,
		cityPlaces,
		region,
	]);

	/** What lies under the finger: a mark, the larger over the smaller as they
	 *  are drawn, else a name. One written beside its photograph can end nearer
	 *  to another one. */
	const markUnder = (
		tap: LatLng,
		films: readonly { slug: string; lat?: number; lng?: number }[],
	): string | undefined => {
		const place = placeMarks.find((p) =>
			clusterAt([p], tap, region, mapSize, LOOKS[p.look].r),
		);
		if (place) return place.path;
		const photo = clusterAt(
			films.flatMap((c) => {
				const at = pointOf(c);
				return at ? [{ ...at, path: `/community/${c.slug}` }] : [];
			}),
			tap,
			region,
			mapSize,
			LOOKS.community.r,
		);
		if (photo) return photo.path;
		const at = { lat: tap.latitude, lng: tap.longitude };
		const name = nameOver(names, at, region, mapSize, NAME_REACH_PX);
		return name?.startsWith("/") ? name : undefined;
	};

	/** A tap on a live-place mark flies in to it (phase536) — true when one
	 *  was hit, so the tap is not read as anything else. `claimTap`'s window
	 *  keeps it one flight. */
	const lastPlaceZoom = useRef(0);
	const zoomToPlace = (tap: LatLng): boolean => {
		const hit = clusterAt(counts, tap, region, mapSize);
		if (!hit) return false;
		lastPlaceZoom.current = Date.now();
		tapLog("place mark: zoom in", { count: hit.count });
		// A search's count opens up as far as it takes to tell its places apart.
		const target = searching
			? zoomRegionFor(hit, region, 0.02)
			: zoomRegionFor(hit, region);
		mapRef.current?.animateToRegion(target, 600);
		// As `flyTo`: the bands key off `region`, and the completion event
		// is not guaranteed after a programmatic animation.
		setRegion(target);
		return true;
	};

	/** Where, as it was when the map was last moved for the conditions. */
	const heldWhere = useRef("");
	/**
	 * The map on what the conditions leave: called when Filters or the page of
	 * places is put away, a tag or the place is taken off, and as the map comes
	 * up over the list. It moves for a place just chosen, or when nothing that
	 * passes is in view; else it stays where the buyer had it.
	 */
	const holdFound = () => {
		const where = [...finderFilters.where].sort().join();
		const chosen = where !== "" && where !== heldWhere.current;
		heldWhere.current = where;
		const points = (found ?? []).flatMap(
			(e) => (e.level ? e.point : pointOf(e.card)) ?? [],
		);
		if (!chosen && placesInView(points, region).length > 0) return;
		const target = regionHolding(
			heldTogether(points),
			pageSize,
			{
				...FOUND_EDGES,
				top: insets.top + TOP_GAP + topH + 22,
				bottom: SWITCH_FOOT + RAIL_CLEARANCE + VIEW_SWITCH_HEIGHT,
			},
			found?.some((e) => e.level === "area") ? HOLD_AREA : undefined,
		);
		if (!target) return;
		mapRef.current?.animateToRegion(target, 500);
		// As `flyTo`: the completion event is not guaranteed.
		setRegion(target);
	};

	/** Asked for when the conditions changed: the map moves once they are drawn. */
	const [held, setHeld] = useState(0);
	const holdSoon = () => setHeld((n) => n + 1);
	// biome-ignore lint/correctness/useExhaustiveDependencies: on being asked, and again once the homes are in
	useEffect(() => {
		if (held > 0) holdFound();
	}, [held, liveHomes === null]);

	// `?focus=<unitId>` — the You tab's familiarity rows, the Saved tab's area
	// rows and the §5.5 deep link all land here. Handled once per distinct
	// value: the pool refreshing must not re-fly a map the buyer has panned.
	const {
		focus,
		focusLat,
		focusLng,
		focusKind,
		focusId,
		focusName,
		focusPrice,
	} = useLocalSearchParams<{
		focus?: string;
		focusLat?: string;
		focusLng?: string;
		focusKind?: string;
		focusId?: string;
		focusName?: string;
		focusPrice?: string;
	}>();
	/**
	 * The native map's own ready signal, and the gate BOTH deep-link effects
	 * wait behind. This tab mounts lazily — the first Map-button tap is what
	 * mounts it — and the effects run in the same commit the native MapView is
	 * still initialising in, where `animateToRegion` is a silent no-op (owner,
	 * 2026-09-15: "redirects me to the search tab but not zoom in"). The unit
	 * flow only ever escaped this because waiting for the pool delayed it past
	 * initialisation; the point flow needs no data, so it hit the gap every
	 * time. Neither effect marks its param handled until it actually flies,
	 * and both re-run when this flips.
	 */
	const [mapReady, setMapReady] = useState(false);

	// A link here is to a place ON THE MAP — the feed's Map button, a saved
	// area's row — so it brings the map up over the list.
	useEffect(() => {
		if (!focus && !focusLat) return;
		setView("map");
		setBoxOpen(false);
		setQuery("");
	}, [focus, focusLat, setView]);

	const handledFocus = useRef<string | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: flyTo is a new closure every render; the effect is keyed on the three values that decide whether to fly
	useEffect(() => {
		if (!focus || focus === handledFocus.current) return;
		if (!mapReady) return; // animateToRegion would be dropped — retry on ready
		const unit = pool.geoUnits.find((u) => u.id === focus);
		if (!unit) return; // pool still loading — retry on the next pool change
		handledFocus.current = focus;
		flyTo(unit);
	}, [focus, pool.geoUnits, mapReady]);

	// `?focusLat=…&focusLng=…&focusKind=…` — the feed header's Map button on a
	// community or home card. A POINT, not a unit lookup: the card carries its
	// own coordinates, so this needs nothing from the pool and lands even on a
	// mark the viewport feed has not fetched yet — flying there is what fetches
	// it. Same once-per-value rule as `focus` above. The feed sends either this
	// or `focus`, never both.
	const handledPoint = useRef<string | null>(null);
	useEffect(() => {
		if (!focusLat || !focusLng) return;
		const key = `${focusLat},${focusLng}`;
		if (key === handledPoint.current) return;
		if (!mapReady) return; // animateToRegion would be dropped — retry on ready
		const lat = Number(focusLat);
		const lng = Number(focusLng);
		if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
		handledPoint.current = key;
		const target = {
			latitude: lat,
			longitude: lng,
			...FOCUS_POINT_DELTA[
				focusKind === "home"
					? "home"
					: focusKind === "area"
						? "area"
						: "community"
			],
		};
		const t = setTimeout(() => {
			mapRef.current?.animateToRegion(target, FOCUS_FLY_MS);
			// The bands, the labels and the viewport fetch all key off `region`,
			// and only `onRegionChangeComplete` writes it — which iOS does NOT
			// reliably fire after a programmatic animation (owner, 2026-09-15:
			// the marks appeared only once a manual zoom forced the callback).
			// The destination is known right here, so write it: the viewport
			// feed starts fetching DURING the flight and the marks are on the
			// glass at landing, callback or no callback.
			setRegion(target);
		}, FOCUS_FLY_DELAY_MS);
		return () => clearTimeout(t);
	}, [focusLat, focusLng, focusKind, mapReady, setRegion]);

	/** What the marks draw from: a typed question shows what IT found, and
	 *  browsing shows the viewport feed. */
	const mapFeed = useMemo(() => {
		const feed = withKept(
			mapContent.result,
			kept ? pool.communities : [],
			activeMark,
		);
		// The finder's conditions hold on the map as on the list.
		return feed && foundIds
			? {
					...feed,
					communities: feed.communities.filter((c) => foundIds.has(c.id)),
				}
			: feed;
	}, [mapContent.result, foundIds, kept, pool.communities, activeMark]);
	const shown = searching
		? { communities: foundMarks.alone, listings: pinMode ? [] : foundHomes }
		: mapFeed;
	/** The map is up when asked for, and over a typed search's cards (phase1500). */
	const showMap = view === "map" || searching;

	// ── The places with a basic card (phase1566) ──────────────────────────────
	// See the header. None over a typed search, which has its own answers, nor
	// under the finder's conditions, which are only known of the filmed.
	const basicOn = showMap && !searching && !foundIds;
	const basicRead = useMapContent(region, basicOn && homesBand, mapBasicUrl);
	const basicHere = useMemo(
		() => withKept(basicRead.result, kept?.basics ?? [], activeMark),
		[basicRead.result, kept, activeMark],
	);
	/** The one last tapped: its card is on the rail while its point is drawn. */
	const [tappedBasic, setTappedBasic] = useState<string | null>(null);
	/** Where the films' own marks stand: a point keeps clear of them, and a tap between is theirs. */
	const filmPoints = useMemo((): Point[] => {
		const marks = cityBand ? (shown?.communities ?? []) : placeClusters;
		return [...marks.flatMap((m) => pointOf(m) ?? []), ...openPlaces];
	}, [cityBand, shown, placeClusters, openPlaces]);
	const basicPoints = useMemo((): OpenPlace[] => {
		if (!basicOn) return [];
		const level = cityBand ? "city" : "area";
		const places = pointsWithRoom(
			(cityBand ? basicNames.cities : basicNames.areas).flatMap(
				(p): OpenPlace[] => {
					const at = pointOf(p);
					if (!at || placesInView([at], region, 1.1).length === 0) return [];
					return [
						{
							path: `/${level}/${p.slug}`,
							name: p.name,
							...at,
							look: lookOf(level, false),
							card: {
								kind: cityBand ? "area" : "metro",
								lines: cityBand
									? cityLines(p)
									: { ...cityLines(p), where: p.state },
								...(p.posterUrl ? { thumbUrl: p.posterUrl } : {}),
							},
						},
					];
				},
			),
			filmPoints,
			schoolPins,
			region,
			mapSize,
			ROOM_PLACES,
			tappedBasic,
		);
		if (!homesBand) return places;
		const communities = pointsWithRoom(
			(basicHere?.communities ?? []).flatMap((c) => {
				const at = pointOf(c);
				return at
					? {
							path: `/community/${c.slug}`,
							name: c.name,
							...at,
							look: "basicCommunity" as const,
							card: {
								kind: "community" as const,
								lines: communityLines(c),
								...(c.heroUrl ? { thumbUrl: c.heroUrl } : {}),
							},
						}
					: [];
			}),
			[...filmPoints, ...places],
			schoolPins,
			region,
			mapSize,
			marksLabelled ? ROOM_STREET : ROOM_HOMES,
			tappedBasic,
		);
		return [...places, ...communities];
	}, [
		basicOn,
		cityBand,
		homesBand,
		marksLabelled,
		basicNames,
		basicHere,
		filmPoints,
		schoolPins,
		region,
		mapSize,
		tappedBasic,
	]);

	// ── The preview rail ──────────────────────────────────────────────────────
	// The marks in view, as cards, and where they are few the nearest past the
	// edges after them: the map comes to each (phase1661). Until it did, a card
	// for a mark that is off the glass was a card for nothing.
	const filmCards = useMemo((): RowCard[] => {
		if (searching) return [];
		const named = placesInView(openPlaces, region).map(cardOf);
		const goingOn = (row: RowCard[]) => [
			...row,
			...nextAfter(row, rowFrom, region).map((p) => cardOf(p.whole())),
		];
		if (!cityBand) return goingOn([...named, ...farRow.map(cardOf)]);
		const feed = mapFeed;
		if (!feed) return named;
		const inView = (lat?: number, lng?: number) =>
			lat !== undefined &&
			lng !== undefined &&
			Math.abs(lat - region.latitude) <= region.latitudeDelta / 2 &&
			Math.abs(lng - region.longitude) <= region.longitudeDelta / 2;
		// One the list does not hold, newer than it, comes last.
		const inList = (id: string) => placeInList.get(id) ?? placeInList.size;
		// A city whose card is up has its communities after it: the map was
		// brought to it from farther out, or it was tapped.
		const up = named.find((c) => c.path === activeMark);
		return goingOn([
			...(up ? [up] : []),
			...feed.communities
				.filter((c) => inView(c.lat, c.lng))
				.sort((a, b) => inList(a.id) - inList(b.id))
				.map(
					(c): RowCard => ({
						path: `/community/${c.slug}`,
						at: pointOf(c),
						kind: "community",
						// A filmed one is in the pool with its range and figures.
						lines: cardLines(c),
						...(c.heroUrl ? { thumbUrl: c.heroUrl } : {}),
					}),
				),
			...named.filter((c) => c !== up),
			...(homesBand ? feed.listings : [])
				.filter((l) => inView(l.lat, l.lng))
				.map(
					(l): RowCard => ({
						path: `/listing/${l.id}`,
						at: pointOf(l),
						kind: "listing",
						lines: homeLines(l),
						...(l.coverUrl ? { thumbUrl: l.coverUrl } : {}),
						...(l.mlsNumber ? { mlsNumber: l.mlsNumber } : {}),
					}),
				),
		]);
	}, [
		mapFeed,
		searching,
		cityBand,
		homesBand,
		region,
		cardLines,
		openPlaces,
		farRow,
		rowFrom,
		placeInList,
		activeMark,
	]);
	/**
	 * The films' cards, with that of a place with no film before them once its
	 * point is tapped. Where the view has no film at all the row is of the
	 * places it does have, the most homes sold first (phase1566). While it is
	 * being swiped along it is the row it was (phase1661).
	 */
	const railCards = useMemo((): readonly RowCard[] => {
		if (kept) return kept.cards;
		const here = placesInView(basicPoints, region);
		const tapped = here.find((p) => p.path === tappedBasic);
		const noFilm =
			filmCards.length === 0 &&
			placesInView(filmPoints, region).length === 0 &&
			!(cityBand && mapContent.loading);
		if (!noFilm) return [...(tapped ? [cardOf(tapped)] : []), ...filmCards];
		const row = here.slice(0, BASIC_ROW);
		return (tapped && !row.includes(tapped) ? [tapped, ...row] : row).map(
			cardOf,
		);
	}, [
		filmCards,
		filmPoints,
		basicPoints,
		tappedBasic,
		region,
		cityBand,
		mapContent.loading,
		kept,
	]);
	/** Whether a card of the row is of a place in view, and not one past the edges. */
	const isInView = (path: string) => {
		const at = railCards.find((c) => c.path === path)?.at;
		return !!at && placesInView([at], region).length > 0;
	};
	/** What has a card now: the rail's, or a search's. */
	const cardPaths = searching
		? foundPlaces.map((f) => f.path)
		: railCards.map((c) => c.path);
	/** The card that is up: that one while it is still in view, else the
	 *  first — so one mark is always ringed and says which card is whose. Places
	 *  that are only near what was asked for are not picked out. */
	const upCard =
		activeMark !== null &&
		cardPaths.includes(activeMark) &&
		(searching || kept || isInView(activeMark))
			? activeMark
			: searching && foundPlaces.every((f) => f.near)
				? null
				: (cardPaths[0] ?? null);
	/** While the map shows counts, the city or the community whose card is up: it
	 *  is taken out of its count, and has a mark of its own as long as its card is. */
	const standing = useMemo(
		() =>
			cityBand ? undefined : rowFrom.find((p) => p.path === upCard)?.whole(),
		[cityBand, rowFrom, upCard],
	);
	/** The places the map draws as themselves, and the counts beside them. */
	const placeMarks = useMemo(
		() => (standing ? [...openPlaces, standing] : openPlaces),
		[openPlaces, standing],
	);
	const counts = useMemo(
		() =>
			standing
				? countsBeside(
						countsWithout(standing.path),
						[standing],
						region,
						mapSize,
						LOOKS[standing.look].r,
					)
				: placeClusters,
		[standing, countsWithout, placeClusters, region, mapSize],
	);
	/**
	 * The row was swiped to another card: its mark is ringed and the map comes to
	 * it, as close in as it was (phase1661). The row is held, or the places that
	 * come into view would change it under the finger.
	 */
	const swipedTo = (path: string) => {
		setActiveMark(path);
		const at = railCards.find((c) => c.path === path)?.at;
		if (!at) return;
		if (basicPoints.some((p) => p.path === path)) setTappedBasic(path);
		setKeptRow(
			kept ?? {
				cards: railCards,
				basics: basicRead.result?.communities ?? [],
				filters: finderFilters,
				priced: liveHomes !== null,
			},
		);
		fingerBefore.current = finger.current;
		const target = regionCentredOn(at, region, mapSize, {
			top: insets.top + TOP_GAP + topH,
			bottom: SWITCH_FOOT + RAIL_CLEARANCE + VIEW_SWITCH_HEIGHT,
		});
		mapRef.current?.animateToRegion(target, 400);
		settleOn(target);
	};

	/**
	 * The names written on the map, each on the side of its mark there is room
	 * for (phase1573; owner, 2026-12-30: A1 of `/demos/map-names-v1`), by one
	 * rule for every level (phase1577). The filmed areas' and cities' always,
	 * then the filmed communities', the schools', those of places with no film
	 * and last the counties', each where the ones before it leave room. A
	 * community's or a school's at street zoom, and over a typed search at any:
	 * a search shows what it found. By the path of the place, a school's id, a
	 * count's key.
	 */
	const names = useMemo(() => {
		const named = searching || marksLabelled;
		// Named whatever is under them: the places a search asked for, and the
		// filmed cities and areas.
		const asked = searching
			? [
					...(unmet?.kind === "known" ? [{ ...unmet.place, id: "asked" }] : []),
					...(unmet?.kind === "several" ? unmet.candidates : []),
					// A school's name is beside its dot: only the dot is kept clear.
					...(hits?.schools ?? []).map((x) => ({ ...x, name: "" })),
				]
			: [];
		const always = [
			...asked.flatMap((p) => {
				const at = pointOf(p);
				return at ? [{ id: p.id, name: p.name, ...at }] : [];
			}),
			...placeMarks.map((p) => ({ ...p, id: p.path, as: p.look })),
		];
		return namesThatFit(
			[
				...always,
				...counts.map((c) => ({
					id: c.key,
					name: placesNamed ? (c.name ?? "") : "",
					lat: c.lat,
					lng: c.lng,
					as: "count" as const,
				})),
				...(searching || cityBand ? (shown?.communities ?? []) : []).flatMap(
					(c) => {
						const at = pointOf(c);
						const id = `/community/${c.slug}`;
						return at
							? [
									{
										id,
										name: named ? c.name : "",
										...at,
										as: lookOf("community", filmed(id)),
									},
								]
							: [];
					},
				),
				...schoolPins.map((x) => ({
					id: x.id,
					name: schoolsLabelled ? shortSchoolName(x.name) : "",
					lat: x.lat,
					lng: x.lng,
					as: "school" as const,
				})),
				...basicPoints.map((p) => ({
					id: p.path,
					name:
						named || p.look !== "basicCommunity" || p.path === upCard
							? p.name
							: "",
					lat: p.lat,
					lng: p.lng,
					as: p.look,
				})),
				...(countiesNamed ? areaData.shapes : []).map((c) => ({
					id: c.key,
					name: c.name,
					lat: c.centre[1],
					lng: c.centre[0],
					as: "county" as const,
				})),
			],
			region,
			mapSize,
			{ always: always.length, up: upCard },
		);
	}, [
		searching,
		marksLabelled,
		cityBand,
		unmet,
		hits,
		placeMarks,
		counts,
		placesNamed,
		shown,
		filmed,
		schoolPins,
		schoolsLabelled,
		basicPoints,
		countiesNamed,
		areaData.shapes,
		region,
		mapSize,
		upCard,
	]);
	/** A small dot that another's name lies on is not drawn: going in brings it out. */
	const inTheOpen = (p: Point, id: string) =>
		nameOver(names, p, region, mapSize, SMALL_DOT_R, id) === undefined;
	const openPoints = basicPoints.filter((p) => inTheOpen(p, p.path));

	/**
	 * The tap path that does not go through react-native-maps at all.
	 *
	 * Six reports across three days (2026-09-12 ×3, 2026-09-13, 2026-09-14
	 * ×2) say a community will not open by tap, and every fix so far has
	 * used one of the library's own channels — `Marker.onPress`, the
	 * map-level `onMarkerPress`, the bare `onPress`, and finally a
	 * transparent hit polygon. Whatever the reason each of those misses on
	 * his device, the answer is to stop depending on them: react-native-
	 * gesture-handler is already in this app (it wraps the whole router at
	 * `app/_layout.tsx`), it is RN's own touch system rather than MapKit's,
	 * and a Tap gesture yields to pan and pinch by construction — it only
	 * fires when the finger lands and lifts without travelling, which is
	 * exactly the event we want and never the ones the map needs.
	 *
	 * `coordinateForPoint` turns the tap's position in the map's own view
	 * into a coordinate, and from there it is the same `claimTap` every
	 * other path uses, dedupe and home-yield included.
	 */
	// Deliberately NOT memoised: `claimTap` closes over `shown` and `region`,
	// so a memo would have to list them and a missed dep would resolve a tap
	// against an older frame's marks — a silent wrong answer, and this
	// surface has had enough of those. The map re-renders only when a gesture
	// settles or state changes, so rebuilding one gesture object costs
	// nothing worth the risk.
	const tapGesture = Gesture.Tap()
		// On the JS thread: the handler reads React state and calls the
		// router, none of which is worklet-safe.
		.runOnJS(true)
		.maxDuration(400)
		.onEnd((e, success) => {
			tapLog("wire: gesture tap", {
				success,
				x: Math.round(e.x),
				y: Math.round(e.y),
				map: mapRef.current !== null,
			});
			if (focused) {
				Keyboard.dismiss();
				return;
			}
			mapRef.current
				?.coordinateForPoint({ x: e.x, y: e.y })
				.then((coord) => claimTap(coord))
				.catch((err) => tapLog("point to coordinate failed", String(err)));
		});

	// A fresh typed result starts its request flow over.
	// biome-ignore lint/correctness/useExhaustiveDependencies: once per result set
	useEffect(() => {
		setPick(null);
		setPinning(false);
	}, [hits]);

	// ── The map holds what was found (phase1500) ──────────────────────────────
	// Moved once for each answer, not again while the buyer moves it. Back from
	// placing a pin it is moved again: the pin was somewhere else.
	const foundKey = foundPoints.map((p) => `${p.lat},${p.lng}`).join("|");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `foundKey` stands in for `foundPoints`
	useEffect(() => {
		if (!searching || pinMode || !mapReady) return;
		const target = regionHolding(
			foundPoints,
			foundMap,
			{ ...FOUND_EDGES, top: insets.top + BOX_CLEAR },
			foundPlaces.some((f) => f.metro) ? HOLD_AREA : undefined,
		);
		if (!target) return;
		mapRef.current?.animateToRegion(target, 500);
		// As `flyTo`: the completion event is not guaranteed.
		setRegion(target);
	}, [searching, pinMode, mapReady, foundKey, foundMap.h]);

	/** The point under the centre pin: the camera's, the last settled region's
	 *  if the camera cannot be read. */
	const pinAt = async () => {
		const center = await mapRef.current
			?.getCamera()
			.then((cam) => cam.center)
			.catch(() => undefined);
		return {
			lat: center?.latitude ?? region.latitude,
			lng: center?.longitude ?? region.longitude,
		};
	};
	/** Asked for a place we cannot place: the map takes the page, with a pin at its centre. */
	const startPin = () => {
		Keyboard.dismiss();
		setPinning(true);
	};
	const markRequested = (what: string) => {
		setRequested(what);
		setPinning(false);
	};

	/** The page of places is up. */
	const placing = boxOpen && !searching;
	/** How tall the box and the tags under it stand. */
	const [topH, setTopH] = useState(TOP_H);
	const underTop = insets.top + TOP_GAP + topH + TOP_GAP;

	// ── A search's cards (phase1500) ──────────────────────────────────────────
	/** What can be done about the words themselves: a name we could not place. */
	const wordsActions = (
		<TourActions
			query={query}
			onPlacePin={startPin}
			requested={requested === words.toLowerCase()}
			onRequested={() => markRequested(words.toLowerCase())}
		/>
	);
	// Every row says what it is (owner, 2027-01-01: 「另外两张卡片上都有城市和
	// 都会区的这个文字的话，那小区应该也要加上」). One near what was asked for says
	// how far instead: "Communities near …" stands over it.
	const placeItem = (f: FoundPlace): PileItem => {
		const kind = f.metro
			? "Metro area"
			: f.card.kind === "area"
				? "City"
				: "Community";
		return {
			key: f.path,
			path: f.path,
			kind,
			node: (
				<PlaceRow
					{...(f.card.thumbUrl ? { imageUrl: f.card.thumbUrl } : {})}
					lines={f.card.lines}
					kindWord={f.near?.away ?? kind}
					edge={false}
					onPress={() => navigateTo(f.path)}
				/>
			),
		};
	};
	const pileItems = (): PileItem[] => {
		const items: PileItem[] = [];
		const say = (key: string, node: ReactNode) =>
			items.push({ key, bare: true, node });
		// The house the words name, and the community it is in (phase977; owner:
		// 「buyer 搜索房子地址要有支持」).
		if (lookup?.address) {
			const foot = fmlsNumberLabel(lookup.forSale?.mls);
			const image = lookupImage(lookup);
			items.push({
				key: "address",
				kind: "Home",
				node: (
					<PlaceRow
						{...(image ? { imageUrl: image } : {})}
						lines={lookupRowLines(lookup)}
						kindWord="Home"
						edge={false}
						{...(foot ? { foot } : {})}
						onPress={() =>
							navigateTo(`/lookup/result?q=${encodeURIComponent(query)}`)
						}
					/>
				),
			});
		}
		if (linked && !looking && !lookup?.address) {
			say(
				"no-link",
				<Text style={styles.empty}>
					We couldn’t find a home from that link. Try typing its address.
				</Text>,
			);
		}
		if (search.error && localFound.length === 0) {
			say(
				"error",
				<View style={styles.stateBox}>
					<Text style={styles.empty}>Search didn’t load.</Text>
					<Pressable onPress={search.retry} style={styles.retryBtn}>
						<Text style={styles.retryLabel}>Try again</Text>
					</Pressable>
				</View>,
			);
		}
		if (unmet?.kind === "known") {
			const { name, city, state, communityId } = unmet.place;
			const what = communityId ?? words.toLowerCase();
			items.push({
				key: "none",
				node: (
					<NoTourCard
						name={name}
						line={[[city, state].filter(Boolean).join(", "), LINE_NO_TOUR]
							.filter(Boolean)
							.join(" · ")}
					>
						<TourActions
							query={communityId ? query : name}
							name={name}
							{...(communityId ? { where: { communityId } } : { city: true })}
							requested={requested === what}
							onRequested={() => markRequested(what)}
						/>
					</NoTourCard>
				),
			});
		}
		if (unmet?.kind === "unknown") {
			items.push({
				key: "none",
				node: (
					<NoTourCard name={words} line="We don’t know this one yet">
						{wordsActions}
					</NoTourCard>
				),
			});
		}
		// One of several with no film: chosen, its card opens on what can be done.
		for (const c of candidates) {
			items.push({
				key: `may-${c.id}`,
				node: (
					<NoTourCard
						name={c.name}
						line={[c.city, LINE_NO_TOUR].filter(Boolean).join(" · ")}
						onPress={() => setPick(pick === c.id ? null : c.id)}
					>
						{pick === c.id ? (
							<TourActions
								query={query}
								name={c.name}
								where={{ communityId: c.id }}
								requested={requested === c.id}
								onRequested={() => markRequested(c.id)}
							/>
						) : null}
					</NoTourCard>
				),
			});
		}
		// Schools and homes that hold the words come before places that are only near.
		const met = foundPlaces.filter((f) => !f.near);
		items.push(...met.map(placeItem));
		for (const school of pinMode ? [] : (hits?.schools ?? [])) {
			// A school is a point: the map comes up on it.
			items.push({
				key: `s-${school.id}`,
				node: (
					<Pressable
						style={styles.row}
						accessibilityRole="button"
						onPress={() => {
							closeSearch();
							setView("map");
							flyToSchool(school);
						}}
					>
						<View style={[styles.rowThumb, styles.schoolThumb]}>
							<Text style={styles.schoolThumbTxt}>
								{school.level ? (LEVEL_SHORT[school.level] ?? "") : ""}
							</Text>
						</View>
						<View style={styles.rowText}>
							<Text style={styles.rowName} numberOfLines={1}>
								{school.name}
							</Text>
							<Text style={styles.rowSub} numberOfLines={1}>
								{[school.city, school.zip].filter(Boolean).join(" ")}
							</Text>
						</View>
					</Pressable>
				),
			});
		}
		for (const l of foundHomes) {
			const foot = fmlsNumberLabel(l.mlsNumber);
			items.push({
				key: `l-${l.id}`,
				kind: "Home",
				node: (
					<PlaceRow
						{...(l.coverUrl ? { imageUrl: l.coverUrl } : {})}
						lines={homeLines(l)}
						kindWord="Home"
						edge={false}
						{...(foot ? { foot } : {})}
						onPress={() => {
							remember();
							router.push(`/listing/${l.id}`);
						}}
					/>
				),
			});
		}
		if (unmet?.kind === "close" || unmet?.kind === "several") {
			items.push({
				key: "none",
				node: (
					<NoTourCard name={words} line="Not one of these?">
						{wordsActions}
					</NoTourCard>
				),
			});
		}
		// What is only near comes last, under its own words.
		const near = foundPlaces.filter((f) => f.near);
		if (nearWhat && near.length > 0) {
			say("near", <Text style={styles.nearTitle}>{nearWhat.says}</Text>);
			let under: string | undefined;
			for (const f of near) {
				if (f.near?.under && f.near.under !== under) {
					under = f.near.under;
					say(under, <Text style={styles.nearUnder}>{under}</Text>);
				}
				items.push(placeItem(f));
			}
		}
		// IDX rule 13.7(e)i — under any list that shows an FMLS home.
		if (
			lookup?.forSale ||
			foundHomes.some((l) => fmlsNumberLabel(l.mlsNumber))
		) {
			say("fmls", <FmlsDisclosure variant="results" style={styles.fmls} />);
		}
		return items;
	};
	/** Nothing can be said of the words yet. */
	const waiting =
		(looking && matched === 0) ||
		(!linked && !search.error && !isAnswered && matched === 0);
	const pileSays = waiting
		? "Searching…"
		: unmet || matched > 0
			? pileTitle(unmet, words, matched)
			: lookup?.address
				? "Address"
				: null;

	return (
		<View style={styles.screen}>
			{/* Map body */}
			<View
				style={styles.mapWrap}
				onLayout={(e) =>
					setPageSize({
						w: e.nativeEvent.layout.width,
						h: e.nativeEvent.layout.height,
					})
				}
			>
				{/* The map: the page, or its top while a search's cards are under it. */}
				<View
					style={
						searching && !pinMode ? { height: foundMap.h } : styles.mapFill
					}
					onLayout={(e) =>
						setMapSize({
							w: e.nativeEvent.layout.width,
							h: e.nativeEvent.layout.height,
						})
					}
					onTouchStart={(e) => {
						// The map starts at the screen's corner: page points are its own.
						finger.current = {
							x: e.nativeEvent.pageX,
							y: e.nativeEvent.pageY,
						};
					}}
				>
					{/* The tap gesture wraps the MAP, not an overlay on top of it: an
				    overlay would take the touches the map needs for pan and
				    pinch. A Tap recognizer on the same view coexists with them —
				    it fails the moment the finger travels. See `tapGesture`. */}
					<GestureDetector gesture={tapGesture}>
						<MapView
							ref={mapRef}
							style={StyleSheet.absoluteFill}
							mapType="mutedStandard"
							{...androidMap}
							showsPointsOfInterests={false}
							showsCompass={false}
							initialRegion={METRO_REGION}
							onMapReady={() => setMapReady(true)}
							onRegionChangeComplete={(to) => {
								// The row's own moves are known, and one cut short by the next
								// swipe would say a place between the two.
								if (finger.current !== fingerBefore.current) setRegion(to);
							}}
							// Two more wires for a community tap, both funnelled through
							// `openCommunity`'s dedupe: the marker-level event when the dot's
							// own recognizer catches the tap, and the bare map press when
							// only the map's does (see `onMapPress` — on iOS the two can
							// BOTH fire, and small custom markers often catch nothing).
							onMarkerPress={(e) => {
								const id = e.nativeEvent.id;
								tapLog("wire: marker press (map level)", id);
								if (id?.startsWith("community:")) {
									claimPress(`/community/${id.slice("community:".length)}`);
								}
							}}
							onPress={onMapPress}
						>
							{/* County OUTLINES, always — the areas are a boundary, not a pin,
					    and they are the map's structure. Never filled. */}
							{(region.latitudeDelta <= COUNTY_LINE_MAX_DELTA
								? areaData.shapes
								: []
							).map((shape) =>
								shape.rings.map((ring, i) => (
									<Polygon
										// A county's rings are fixed in order and count for the life
										// of the bundled shape file, so the index is a stable key.
										key={`${shape.key}-${i}`}
										coordinates={ring.map(([lng, lat]) => ({
											latitude: lat,
											longitude: lng,
										}))}
										fillColor={withAlpha(colors.ink2, 0)}
										strokeColor={withAlpha(colors.ink2, 0.45)}
										strokeWidth={1}
										// A county takes no tap (phase1083). On iOS that means
										// handing it NO `onPress` at all: `tappable` is a lie there
										// (AIRMapManager's handleMapTap fires every polygon whose
										// ring contains the tap, gated only on
										// `if (polygon.onPress)`) — phase277.3's lesson. The prop
										// is for Android, where it IS honoured. A tap inside an
										// outline falls through to the map's own press and the
										// gesture tap, which is how a green place mark over it
										// still flies in (`claimTap` → `zoomToPlace`).
										tappable={false}
									/>
								)),
							)}
							{/* Schools, under the photo pins on purpose: a home or a
					    community is what the buyer came to tap, and a school is the
					    context around it. react-native-maps hit-tests in the order
					    overlays were added. */}
							{schoolPins
								.filter((pin) => inTheOpen(pin, pin.id))
								.map((pin) => (
									<SchoolMarker
										key={`sch-${pin.id}`}
										pin={pin}
										labelled={names.has(pin.id)}
										onPress={() =>
											claimTap({ latitude: pin.lat, longitude: pin.lng })
										}
									/>
								))}
							{/* County NAMES — geography, not controls, where the rest
					    leaves room. */}
							{areaData.shapes
								.filter((shape) => names.has(shape.key))
								.map((shape) => (
									<Marker
										key={`cn-${shape.key}`}
										coordinate={{
											latitude: shape.centre[1],
											longitude: shape.centre[0],
										}}
										tracksViewChanges={STATIC_MARK_TRACKS}
									>
										<Text style={styles.countyName}>{shape.name}</Text>
									</Marker>
								))}
							{counts.map((p) => (
								<CountMark
									// The count is in the key: a mark that does not track its
									// view would keep a stale one if it changed in place.
									key={`pl-${p.key}-${p.count}`}
									cluster={p}
									side={names.get(p.key)?.side}
								/>
							))}
							{[...openPoints, ...placeMarks].map((p) => (
								<PlaceMark
									key={p.path}
									coordinate={{ latitude: p.lat, longitude: p.lng }}
									name={p.name}
									look={p.look}
									{...(isFilm(p.look) && p.card.thumbUrl
										? { heroUrl: p.card.thumbUrl }
										: {})}
									side={names.get(p.path)?.side}
									active={upCard === p.path}
									onPress={() => claimPress(p.path)}
								/>
							))}
							{/* Places with no film that were asked for, or may have been. */}
							{unmet?.kind === "known" &&
							unmet.place.communityId &&
							unmet.place.lat !== undefined &&
							unmet.place.lng !== undefined ? (
								<PointMark
									key={`none-${unmet.place.communityId}`}
									coordinate={{
										latitude: unmet.place.lat,
										longitude: unmet.place.lng,
									}}
									name={unmet.place.name}
									side={names.get("asked")?.side}
								/>
							) : null}
							{candidates.map((c) =>
								c.lat !== undefined && c.lng !== undefined ? (
									<PointMark
										// Chosen, it is drawn another way: a new mark.
										key={`cand-${c.id}-${c.id === pick}`}
										coordinate={{ latitude: c.lat, longitude: c.lng }}
										name={c.name}
										side={names.get(c.id)?.side}
										solid={c.id === pick}
										onPress={() => setPick(c.id)}
									/>
								) : null,
							)}
							{addressMark ? (
								<PointMark
									key="address"
									coordinate={{
										latitude: addressMark.lat,
										longitude: addressMark.lng,
									}}
									name={addressMark.line}
									solid
									onPress={() => claimPress(addressMark.path)}
								/>
							) : null}
							{searching && !pinMode
								? hits?.schools
										.filter((x) => !schoolPins.some((p) => p.id === x.id))
										.map((x) => (
											<SchoolMarker
												key={`found-${x.id}`}
												pin={{ ...x, level: "high" }}
												labelled={matched === (hits?.schools.length ?? 0)}
												onPress={() =>
													claimTap({ latitude: x.lat, longitude: x.lng })
												}
											/>
										))
								: null}
							{/* THE TAP SURFACE — one invisible, finger-sized square per
					    community, drawn nowhere and pressable everywhere.
					    Empirically this app has exactly one tap delivery that
					    never fails on iOS: `handleMapTap` walks `map.overlays` and
					    fires any polygon whose ring contains the point (see the
					    1.27.2 source reading in phase277.3). The three marker
					    wires — Marker.onPress, map-level onMarkerPress, and the
					    bare map press — all miss small custom views often enough
					    that the owner has reported dead community taps four
					    times; the only build where taps worked was the one with
					    boundary polygons under the dots, and removing those in
					    phase288 took the taps away again with them. So the
					    polygon stays and the PICTURE goes: no fill, no stroke,
					    sized in degrees from the current zoom so it is always
					    ~`MARK_TAP_RADIUS_PX` on the glass. Every path funnels
					    through `claimTap`, so a square overlapping a home still
					    yields to that home. */}
							{searching || cityBand
								? shown?.communities.map((c) =>
										c.lat !== undefined && c.lng !== undefined ? (
											<Polygon
												key={`hit-${c.id}`}
												coordinates={[
													{
														latitude: c.lat - hitLatDeg,
														longitude: c.lng - hitLngDeg,
													},
													{
														latitude: c.lat - hitLatDeg,
														longitude: c.lng + hitLngDeg,
													},
													{
														latitude: c.lat + hitLatDeg,
														longitude: c.lng + hitLngDeg,
													},
													{
														latitude: c.lat + hitLatDeg,
														longitude: c.lng - hitLngDeg,
													},
												]}
												fillColor="rgba(0,0,0,0)"
												strokeColor="rgba(0,0,0,0)"
												strokeWidth={0}
												tappable
												onPress={(e) => {
													tapLog("wire: hit square", c.slug);
													claimTap(e.nativeEvent.coordinate, c.slug);
												}}
											/>
										) : null,
									)
								: null}
							{/* MINI MARKS (owner, 2026-09-13): a community wears its cover
					    photo in a green ring from the city band, and a home IS its
					    amber price chip from the homes band ("Don't show house
					    shape, just the numbers", then "use k, m"). Community names
					    come on past `MARK_LABEL_DELTA`, where there is room. A typed
					    search shows its hits at any zoom: a search must show what it
					    found. */}
							{searching || cityBand
								? shown?.communities.map((c) =>
										c.lat !== undefined && c.lng !== undefined ? (
											<PlaceMark
												key={`c-${c.id}`}
												identifier={`community:${c.slug}`}
												coordinate={{ latitude: c.lat, longitude: c.lng }}
												name={c.name}
												look={lookAt("community", `/community/${c.slug}`)}
												{...(c.heroUrl ? { heroUrl: c.heroUrl } : {})}
												side={names.get(`/community/${c.slug}`)?.side}
												active={upCard === `/community/${c.slug}`}
												onPress={() => {
													tapLog("wire: marker press", c.slug);
													claimPress(`/community/${c.slug}`);
												}}
											/>
										) : null,
									)
								: null}
							{/* The home a card's Map button came from, at its own address.
						    The viewport feed carries no homes while listings are off,
						    and without this the nearest mark was the home's community
						    (owner, 2026-12-02: 「要精准定位到这个房子的地址而不是小区的」). */}
							{focusKind === "home" &&
							focusId &&
							Number.isFinite(Number(focusLat)) &&
							Number.isFinite(Number(focusLng)) &&
							!shown?.listings.some((l) => l.id === focusId) ? (
								<HomePin
									key={`focus-${focusId}`}
									coordinate={{
										latitude: Number(focusLat),
										longitude: Number(focusLng),
									}}
									price={compactPrice(
										focusPrice ? Number(focusPrice) : undefined,
									)}
									name={focusName ?? "Home"}
									active
									onPress={() => navigateTo(`/listing/${focusId}`)}
								/>
							) : null}
							{searching || homesBand
								? shown?.listings.map((l) =>
										l.lat !== undefined && l.lng !== undefined ? (
											<HomePin
												key={`l-${l.id}`}
												coordinate={{ latitude: l.lat, longitude: l.lng }}
												price={compactPrice(l.price)}
												name={l.address}
												// Through the shared door: `claimTap` can now open
												// a listing too, so this marker and the gesture tap
												// would otherwise push the same screen twice.
												active={upCard === `/listing/${l.id}`}
												onPress={() => pressMark(`/listing/${l.id}`)}
											/>
										) : null,
									)
								: null}
						</MapView>
					</GestureDetector>
				</View>

				{/* The request's pin: fixed at the map's centre, the map moves
				    under it. Takes no touch. */}
				{pinMode && (
					<View style={styles.centerPinWrap} pointerEvents="none">
						<View style={styles.centerPin} />
					</View>
				)}

				{/* The list (phase742): the tab's first face. Laid over the map,
				    which stays mounted under it — the switch is then instant and
				    the map keeps where the buyer left it. */}
				{!showMap && (
					<Finder
						found={listed}
						filters={finderFilters}
						counts={liveHomes !== null}
						failed={homesFailed}
						onRetry={loadLiveHomes}
						topInset={underTop - TOP_GAP}
						// The last row clears the Map button floating over it.
						bottomInset={SWITCH_FOOT + VIEW_SWITCH_HEIGHT}
						onOpen={openFound}
					/>
				)}

				{/* A typed search's cards, under the map that draws them. */}
				{searching && !pinMode && (
					<SearchPile
						title={pileSays}
						answer={words}
						items={waiting ? [] : pileItems()}
						up={upCard}
						brought={brought}
					/>
				)}

				{/* The page of places (phase1653), over the list or the map. */}
				{placing && (
					<View style={[styles.places, { paddingTop: underTop }]}>
						<PlacePage
							typed={query}
							rows={named}
							among={among}
							filters={finderFilters}
							onChange={(where) => {
								setFilters({ where });
								type("");
							}}
							onCommunity={(row) => searchFor(row.name)}
							onDone={() => {
								closeSearch();
								holdSoon();
							}}
							bottom={12}
							after={
								words.length >= MIN_QUERY_LEN ? (
									<Pressable
										style={styles.recentRow}
										onPress={() => searchFor(query)}
										accessibilityRole="button"
									>
										<Text style={styles.searchFor} numberOfLines={1}>
											{`Search “${words}”`}
										</Text>
									</Pressable>
								) : null
							}
							under={
								pastSearches.length > 0 ? (
									<>
										<View style={styles.recentHead}>
											<Text style={styles.groupTitle}>Recent</Text>
											<Pressable
												onPress={clearPastSearches}
												hitSlop={10}
												accessibilityRole="button"
												accessibilityLabel="Clear recent searches"
											>
												<Text style={styles.recentClear}>Clear</Text>
											</Pressable>
										</View>
										{pastSearches.map((past) => (
											<Pressable
												key={past}
												onPress={() => searchFor(past)}
												style={styles.recentRow}
												accessibilityRole="button"
												accessibilityLabel={`Search ${past}`}
											>
												<Text style={styles.recentTxt} numberOfLines={1}>
													{past}
												</Text>
											</Pressable>
										))}
									</>
								) : null
							}
						/>
					</View>
				)}

				{/* The top: the box, Filters, and a tag for each thing set; the
				    box alone while it is in use (§4.1 #1). */}
				<View
					style={[styles.top, { top: insets.top + TOP_GAP }]}
					onLayout={(e) => setTopH(e.nativeEvent.layout.height)}
				>
					{boxOpen ? (
						<PlaceField
							typed={query}
							onType={type}
							onBack={closeSearch}
							onSubmit={(typed) => {
								if (typed.trim().length >= MIN_QUERY_LEN) searchFor(typed);
							}}
							onFocus={() => setFocused(true)}
							onBlur={() => setFocused(false)}
							busy={searching && search.loading}
							lifted={searching}
						/>
					) : (
						<FilterBar
							among={among}
							filters={finderFilters}
							onChange={setFilters}
							onPlace={() => setBoxOpen(true)}
							onDone={holdSoon}
							lifted={showMap}
						/>
					)}
					{showMap && !boxOpen && found?.length === 0 && (
						<View style={styles.foundNote}>
							<Text style={styles.foundNoteTxt}>
								{liveHomes
									? "No home for sale fits all of it"
									: homesFailed
										? "The homes for sale didn’t load"
										: "Loading…"}
							</Text>
							{!liveHomes && homesFailed && (
								<Pressable
									onPress={loadLiveHomes}
									hitSlop={12}
									accessibilityRole="button"
								>
									<Text style={styles.foundNoteDo}>Try again</Text>
								</Pressable>
							)}
						</View>
					)}
				</View>

				{/* The marks in view, as cards: tap a mark and its card comes up,
				    tap the card to open it — a filmed community on its film. See
				    "The preview rail" in the header. */}
				{showMap && !placing && railCards.length > 0 && (
					<View style={styles.railFoot}>
						<MapRail
							cards={railCards}
							active={upCard}
							onActive={swipedTo}
							onOpen={navigateTo}
						/>
						{/* IDX rule 13.7(e)i — under any list that shows an FMLS home. */}
						{railCards.some((c) => fmlsNumberLabel(c.mlsNumber)) && (
							<FmlsDisclosure variant="results" style={styles.railFmls} />
						)}
					</View>
				)}

				{/* List ↔ Map (phase745, his pick "B"): one button at the foot,
				    saying where a tap goes. Away while the box is in use. Over
				    the map it stands clear of whatever is at the foot there. */}
				{!boxOpen && (
					<ViewSwitch
						to={showMap ? "list" : "map"}
						{...(found && found.length > 0 ? { count: found.length } : {})}
						bottom={
							!showMap
								? SWITCH_FOOT
								: railCards.length > 0
									? SWITCH_FOOT + RAIL_CLEARANCE
									: SWITCH_FOOT
						}
						onPress={() => {
							setView(showMap ? "list" : "map");
							if (!showMap) holdFound();
						}}
					/>
				)}
			</View>

			{/* A request's pin (phase625): the map is up with a pin at its
			    centre, and this panel under it says where to drop it. The only
			    panel left under the map since phase748. */}
			{pinMode && (
				<View
					style={[
						styles.sheet,
						{
							height: PIN_SHEET_H + insets.bottom,
							paddingBottom: insets.bottom,
						},
					]}
				>
					<RequestPinPanel
						query={query}
						pinAt={pinAt}
						onRequested={() => markRequested(words.toLowerCase())}
						onBack={() => setPinning(false)}
					/>
				</View>
			)}
		</View>
	);
}

/**
 * One school: a dot coloured by how the state scored it, with its name beside
 * it when the names fit.
 *
 * **The dot carried an H / M / E initial until phase275** and the owner read it
 * as noise (2026-09-11: "school show names instead of H, M, E"). He was right
 * in a way worth writing down: the letter was a code that needed a legend to
 * decode, sitting on a map that had no legend at all, encoding the one fact a
 * buyer could already infer from the zoom. The name is the thing he was
 * looking for and it needs no key.
 *
 * Names appear only when `shouldLabel` says the count fits — past two dozen
 * they stack on each other and the layer becomes less legible than the dots
 * alone, so the dot is the fallback rather than the default.
 *
 * Unlike `PhotoMarker` this takes a title and description, because a school is
 * the only pin on this map with nothing to open — there is no school page in
 * the product. A tap has to answer in place, so it draws the platform callout
 * with the full name and the score. The label is the short name; the callout
 * is the whole one.
 *
 * `tracksViewChanges={false}` is load-bearing, not a micro-optimisation. A
 * react-native-maps marker with a custom child re-rasterises that child on
 * every frame by default; at a hundred pins that is the difference between a
 * map that pans and one that does not. The content is fixed at mount.
 * (`STATIC_MARK_TRACKS` is that `false` on iOS; Android's marks are drawn
 * another way and need it `true` — `components/map/android.ts`.)
 *
 * A school with no published score is deliberately grey rather than dropped or
 * given a middling colour. GA suppresses cells with too few tested students,
 * and a new school has no scores at all; both are "we don't know", which is a
 * different thing from "average".
 */
/**
 * The pin's geometry, in one place because the ANCHOR is derived from it.
 *
 * A labelled pin is a row — dot, gap, name — and react-native-maps places a
 * custom marker by a fraction of the child's own size. So the fraction that
 * puts the DOT on the school's coordinate depends on how wide the whole row
 * is, and if the row is sized by its text then every pin gets a different
 * offset: a short name would sit a few points east of its school and a long
 * one a few points west. Small, silent, and wrong in a different direction per
 * pin, which is the worst kind.
 *
 * So the label area is a FIXED width and the anchor is computed from it. The
 * name's own background only wraps the glyphs, so a short name still looks
 * short — the fixed width is layout, not decoration.
 */
const SCHOOL_DOT = 12;
const SCHOOL_GAP = 4;
const SCHOOL_LABEL_W = 96;
const SCHOOL_LINE = 14;
const SCHOOL_LABEL_H = SCHOOL_LINE * NAME_LINES;
const SCHOOL_ROW_W = SCHOOL_DOT + SCHOOL_GAP + SCHOOL_LABEL_W;
const SCHOOL_ANCHOR_LABELLED = { x: SCHOOL_DOT / 2 / SCHOOL_ROW_W, y: 0.5 };
const SCHOOL_ANCHOR_BARE = { x: 0.5, y: 0.5 };

function SchoolMarker({
	pin,
	ramp,
	labelled,
	onPress,
}: {
	pin: SchoolPin;
	/** Absent at plain street zoom: no ramp, no claim — every dot wears the
	 *  neutral colour, and only the Schools lens paints the scores. */
	ramp?: readonly [string, string, string, string, string];
	labelled: boolean;
	/** A school has no page, so this is not navigation — it hands the tap
	 *  back to the map's resolver. See the note on the Marker below. */
	onPress: () => void;
}) {
	const step = ramp ? proficiencyStep(pin.proficiencyPct) : undefined;
	const fill = step === undefined ? colors.ink3 : (ramp?.[step] ?? colors.ink3);
	return (
		<Marker
			coordinate={{ latitude: pin.lat, longitude: pin.lng }}
			title={pin.name}
			description={schoolNote(pin)}
			// Anchored on the DOT, not on the middle of the row: the dot is what
			// sits at the school's coordinate, and the name hangs off it.
			anchor={labelled ? SCHOOL_ANCHOR_LABELLED : SCHOOL_ANCHOR_BARE}
			tracksViewChanges={STATIC_MARK_TRACKS}
			// A school row is 112pt wide (dot + gap + a FIXED 96pt label slot)
			// and there can be 120 of them — at street zoom they blanket the
			// map in annotation views, and an annotation view swallows the
			// touch. That is the shape of "缩率状态很多可以点, zoomin后基本点
			// 不了" (owner, 2026-09-14): community taps stopped working at
			// exactly the band where schools appear. A school cannot navigate
			// anywhere, so instead of eating the tap it hands it back to
			// `claimTap` at its own coordinate — near enough to the finger to
			// resolve the same community the buyer was aiming at.
			onPress={onPress}
		>
			{/* Not collapsable, and on an iPhone the dot's size alone: Apple Maps
			    sizes a mark by its first view that draws, and a dot set down the
			    middle of two lines was drawn that much below its school (as the
			    photographs were, phase1468). Android draws the whole box. */}
			<View
				collapsable={false}
				style={
					labelled && Platform.OS === "android"
						? styles.schoolRow
						: styles.schoolWrap
				}
			>
				<View style={[styles.schoolDot, { backgroundColor: fill }]} />
				{labelled ? (
					<View style={styles.schoolLabelBox} pointerEvents="none">
						<Text style={styles.schoolName} numberOfLines={NAME_LINES}>
							{shortSchoolName(pin.name)}
						</Text>
					</View>
				) : null}
			</View>
		</Marker>
	);
}

/** A home IS its price — an amber chip of digits, at every zoom the homes
 *  band shows. The house glyph is gone (owner, 2026-09-13: "Don't show
 *  house shape, just the numbers"); a priceless row wears a dash so it
 *  still exists and still opens. */
function HomePin({
	coordinate,
	price,
	name,
	active,
	onPress,
}: {
	coordinate: LatLng;
	price?: string;
	name: string;
	/** Its card is the one up on the rail. */
	active: boolean;
	onPress: () => void;
}) {
	return (
		<Marker coordinate={coordinate} zIndex={active ? 2 : 1} onPress={onPress}>
			<View style={markStyles.markWrap} accessibilityLabel={name}>
				<Text
					style={[styles.homePriceSolo, active && styles.homePriceOn]}
					numberOfLines={1}
				>
					{price ?? "—"}
				</Text>
			</View>
		</Marker>
	);
}

/** The sheet while the request's pin is being placed: head, panel, no list. */
const PIN_SHEET_H = 250;

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	centerPinWrap: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		alignItems: "center",
		justifyContent: "center",
	},
	centerPin: {
		width: 22,
		height: 22,
		borderRadius: 11,
		backgroundColor: colors.cta,
		borderWidth: 3,
		borderColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.35,
		shadowRadius: 3,
		shadowOffset: { width: 0, height: 1 },
		elevation: 3,
	},
	// ── School pins ───────────────────────────────────────────────────────────
	// A dot and its name. The dot is small on purpose — it sits UNDER the photo
	// pins in importance and there can be dozens — and the name carries the
	// meaning the H/M/E initial never did.
	schoolWrap: { width: SCHOOL_DOT, height: SCHOOL_DOT },
	// Fixed, so the anchor fraction above is exact for every pin.
	schoolRow: {
		width: SCHOOL_ROW_W,
		height: SCHOOL_LABEL_H,
		justifyContent: "center",
	},
	schoolLabelBox: {
		position: "absolute",
		top: Platform.OS === "android" ? 0 : (SCHOOL_DOT - SCHOOL_LABEL_H) / 2,
		left: SCHOOL_DOT + SCHOOL_GAP,
		width: SCHOOL_LABEL_W,
		height: SCHOOL_LABEL_H,
		alignItems: "flex-start",
		justifyContent: "center",
	},
	schoolDot: {
		width: SCHOOL_DOT,
		height: SCHOOL_DOT,
		borderRadius: SCHOOL_DOT / 2,
		borderWidth: 1.5,
		borderColor: colors.surface,
	},
	// Halo, not a wash — the same treatment the community names took in
	// phase287, and changed with them rather than after them: the two layers
	// are drawn at the SAME zoom, so one boxed and one haloed would just be
	// the next complaint.
	schoolName: {
		...textStyles.caption,
		lineHeight: SCHOOL_LINE,
		letterSpacing: 0,
		textTransform: "none",
		color: colors.ink2,
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	// The price IS the home's mark — a standalone chip in the home amber,
	// no icon (owner, 2026-09-13). Padded a step past the word chips so it
	// is a tap target, not just a label.
	homePriceSolo: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		color: colors.surface,
		backgroundColor: colors.accent,
		borderRadius: 6,
		paddingHorizontal: 6,
		paddingVertical: 3,
		overflow: "hidden",
	},
	homePriceOn: { backgroundColor: kindLine.Home },
	// ── Geography labels: the counties' names, never controls ─────────────────
	countyName: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		letterSpacing: 1.2,
		textTransform: "uppercase",
		color: withAlpha(colors.ink, 0.55),
	},
	mapWrap: { flex: 1, backgroundColor: colors.surface2 },
	mapFill: { flex: 1 },
	top: { position: "absolute", left: 0, right: 0 },
	foundNote: {
		flexDirection: "row",
		gap: 10,
		alignSelf: "center",
		marginTop: 8,
		backgroundColor: colors.glass,
		borderRadius: 14,
		paddingHorizontal: 12,
		paddingVertical: 6,
	},
	foundNoteTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink },
	foundNoteDo: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.accent,
	},
	sheet: {
		backgroundColor: colors.surface,
		borderTopLeftRadius: radii.sheet,
		borderTopRightRadius: radii.sheet,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: -2 },
		elevation: 12,
	},
	schoolThumb: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	schoolThumbTxt: { ...textStyles.caption, color: colors.ink2 },
	/** The page of places: white from the top of the screen down. */
	places: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	recentHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingTop: 18,
		paddingBottom: 2,
	},
	recentClear: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
	recentRow: {
		minHeight: 48,
		justifyContent: "center",
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	recentTxt: { ...textStyles.body, color: colors.ink },
	searchFor: { ...textStyles.headline, fontSize: 16, color: colors.accent },
	groupTitle: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
	},
	stateBox: { alignItems: "center", gap: 8, paddingBottom: 12 },
	empty: {
		...textStyles.body,
		color: colors.ink2,
		padding: 20,
		textAlign: "center",
	},
	retryBtn: {
		backgroundColor: colors.cta,
		borderRadius: radii.pill,
		paddingHorizontal: 18,
		paddingVertical: 8,
	},
	retryLabel: { ...textStyles.caption, color: "#FFFFFF" },
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 11,
	},
	/** A school's square: the size and corner of `PlaceRow`'s photograph. */
	rowThumb: {
		width: 60,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	rowText: { flex: 1, gap: 2 },
	rowName: { ...textStyles.headline, color: colors.ink },
	rowSub: { ...textStyles.footnote, color: colors.ink2 },
	nearTitle: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink2,
		paddingHorizontal: 6,
		paddingTop: 14,
	},
	nearUnder: {
		...textStyles.footnote,
		color: colors.ink3,
		paddingHorizontal: 6,
	},
	fmls: { paddingHorizontal: 16, paddingTop: 16 },

	// ── The preview rail's place, along the foot of the map ───────────────────
	railFoot: { position: "absolute", left: 0, right: 0, bottom: 16 },
	railFmls: {
		marginTop: 8,
		marginHorizontal: 16,
		padding: 8,
		borderRadius: radii.tile,
		backgroundColor: colors.glass,
	},
});
