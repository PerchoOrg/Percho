import { groupsOn } from "@percho/shared/finder";
import { fmlsNumberLabel } from "@percho/shared/fmls";
/**
 * Search tab (spec-v3 `04-search.md`) — the finder's list, with the map
 * behind a switch.
 *
 * ── It opens on a list, found by conditions (phase742) ──────────────────────
 * Owner, 2026-12-06: 「主feed现在需要一个一个滑动看community 太多了用户滑几个不
 * 感兴趣就走了 我们需要加一些filtering」; of four ways drawn, 2026-12-07: 「用
 * 版本四」 — the feed untouched, this tab the place to find — and 「可以」 to
 * "Search 一进来是格子、地图退到右上角", told it overturns three rules below.
 *
 *   · the tab's first face is `components/search/Finder.tsx`: Where · Budget ·
 *     Home · More, a row of kinds, and the filmed communities that pass, two
 *     across. A tile opens the film in a deck of that result (`/place`,
 *     kind `list`).
 *   · List ↔ Map is one button floating at the foot (phase745,
 *     `ViewSwitch`). Map is everything below this section, unchanged,
 *     drawing only what the conditions leave.
 *   · a link to a point (the feed's Map button) brings the map up.
 *   · a typed search answers in a plain page under the box (phase748; owner,
 *     2026-12-07: 「搜索页面现在还是老的版本 有好几层 你看如何精简」): the
 *     filmed communities on the phone first, by name or city, then what the
 *     server adds. It used to bring the map up with a sheet over it — handle,
 *     title, its own ✕, three heights — and fit the map to the answers.
 *     With nothing typed the page holds the past searches.
 *   · the list is laid OVER the map, which stays mounted — the switch is
 *     instant and the map keeps where it was left.
 *
 * Superseded, and kept below as the record of how the map got its shape:
 * "No filter UI anywhere" (the conditions are the finder's), "No lens chips"
 * (the kinds are a row of words over the LIST, not a recolouring of the map)
 * and "the sheet is for typed search" (phase748 took the sheet away: the
 * answers are a page, and the only panel left under the map is a request's
 * pin's).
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
 *   metro  (Δlat > 0.30)  county lines + names. County tap →
 *                         info pill (no re-frame). Nothing else drawn.
 *   city   (≤ 0.30)       + city name labels, community photo dots. Content comes
 *                         from `/api/mobile/map` — the viewport query,
 *                         re-asked when a pan/zoom settles (`useMapContent`).
 *   homes  (≤ 0.12)       + the homes, each AS its price chip — no icon
 *                         (owner: "Don't show house shape, just the
 *                         numbers").
 *   street (≤ 0.06)       + community names and schools — the schools in a
 *                         neutral colour unless the Schools lens is on.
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
 * County and city are geography, not controls: their names are labels, a
 * city tap does nothing, a county tap only at metro zoom and only a pill.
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
 *   · a county or a city puts a PILL on the map instead: back, the name, and
 *     for a county its one figure and the way into `/area/[key]`. It is sized
 *     to its own text, so the map runs under and around it.
 *   · the county cost breakdown and the lens ranking live on `/area/[key]`.
 *   · the legend is CONDITIONAL (phase275). phase265 removed a permanent ramp
 *     with "PER MONTH ON A $500K HOME" over it, and that removal was right
 *     about the permanence and wrong about the key: with no legend at all the
 *     fills became decoration, which is what the owner eventually said out
 *     loud (2026-09-11: "I don't know the lens color meaning here, it is not
 *     very useful"). It now appears only while a lens is on — i.e. only in the
 *     moment the buyer asked the question — sits directly under the chip that
 *     turned it on, and is two short rows rather than a block.
 *
 * A CITY has no page behind its pill, and that is not an oversight: there is
 * no city record in this product, only communities grouped by a `city` string.
 * Its communities are on the map, which is the answer.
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
 * it brings its card up, and the CARD opens the page. Swiping the rail rings
 * the mark each card belongs to. It is not the sheet the notes above are
 * about — it is one card high, and the map stays the subject. A typed search
 * keeps its sheet and its direct taps.
 *
 * ── No lens chips (phase411) ────────────────────────────────────────────────
 * From phase196 a chip row under the search pill recoloured the map by one
 * dimension; by 2026-11-23 it offered Schools only, and the owner took that
 * off too (2026-11-27: 「去掉school filtering 在搜索tab里」). School pins still
 * come out at street zoom, in their neutral colour. The lenses themselves stay
 * in `@percho/shared/lenses` — the county page, saved areas and area compare
 * still use them.
 *
 * ── A request says which community (phase625) ───────────────────────────────
 * Under an empty search the server's candidates — communities whose name is
 * close to the words — are pinned on the map and listed in the sheet
 * (`EmptySearchActions`). "None of these" turns the sheet into a short panel
 * and puts a fixed pin at the map's centre: the buyer moves the map under it
 * and the point goes with the request. The pin is an overlay, not a marker —
 * no tap is involved, and this map's taps are not to be relied on.
 */
import type { Area } from "@percho/shared/lenses";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Keyboard,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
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
import {
	EmptySearchActions,
	RequestPinPanel,
} from "../../components/search/EmptySearchActions";
import { Finder, type FinderEntry } from "../../components/search/Finder";
import { MapRail, type MapRailCard } from "../../components/search/MapRail";
import {
	SearchTutorial,
	type SearchTutorialBoxes,
} from "../../components/search/SearchTutorial";
import {
	VIEW_SWITCH_HEIGHT,
	ViewSwitch,
} from "../../components/search/ViewSwitch";
import { useAreas } from "../../hooks/use-areas";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { useFinderAnswer } from "../../hooks/use-finder-answer";
import { useLookupPreview } from "../../hooks/use-lookup-preview";
import { useMapContent } from "../../hooks/use-map-content";
import { useMapPlaces } from "../../hooks/use-map-places";
import { useSchools } from "../../hooks/use-schools";
import { MIN_QUERY_LEN, useSearch } from "../../hooks/use-search";
import { areasByKey } from "../../lib/areas/areas-dto";
import { savedCitiesByCounty, savedCityNote } from "../../lib/areas/locate";
import { samplerEnabled } from "../../lib/feed/dev-sampler";
import type { GeoUnit } from "../../lib/feed/geo-unit";
import { primeList } from "../../lib/feed/place-deck";
import {
	communityFeatures,
	scoreContext,
	scorePlace,
} from "../../lib/feed/place-score";
import { lookupImage, lookupRowLines } from "../../lib/lookup/result";
import { cityLines, communityLines, homeLines } from "../../lib/place/lines";
import { areaUnitId } from "../../lib/saved/rows";
import {
	type MapRegion,
	type SchoolPin,
	proficiencyStep,
	schoolNote,
	shortSchoolName,
	shouldLabel,
	visibleSchools,
} from "../../lib/schools/school-pins";
import { showRequestActions } from "../../lib/search/empty-actions";
import { foundAmong } from "../../lib/search/finder-answer";
import {
	clusterAt,
	clusterPlaces,
	zoomRegionFor,
} from "../../lib/search/map-places";
import { matchPlaces } from "../../lib/search/typed";
import { trackUsage } from "../../lib/usage/track";
import { useFeedSession } from "../../state/feed-session";
import { useFinderStore } from "../../state/finder";
import { useFunnelStore } from "../../state/funnel";
import { usePriorityStore } from "../../state/priorities";
import { useSavedStore } from "../../state/saved";
import { useSearchHistory } from "../../state/search-history";
import { useTutorialStore } from "../../state/tutorial";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** How close (screen points) a tap must land to a mark for `claimTap` to
 *  open it. Generous on purpose: it has to cover the whole 26pt photo dot
 *  AND the name under it, because a buyer aims at the name as readily as
 *  at the picture. Two marks this close to each other are separated by
 *  nearest-wins, not by the radius.
 *
 *  64 since phase418; it was 36. The owner's taps, logged on his phone
 *  (2026-11-28, `tapLog`): of ten aimed at a mark, six measured 42–48pt from
 *  the community's point and two 56–60 — every one arrived, and every one
 *  was turned away by the radius. So the mark is being drawn, or the tap
 *  measured, about 46pt from where this file thinks the mark is, and which
 *  way is not yet known (the log now says). Until the drawing is put right
 *  the reach covers the gap; the hit squares below are sized by this too. */
const MARK_TAP_RADIUS_PX = 64;
/**
 * Under the open box before any search is kept (phase1001; owner: 「点击搜索没出
 * 提示？」): one of each kind the box answers, each found on production
 * 2026-12-12. An address answers too, through the lookup (phase977).
 */
const SEARCH_EXAMPLES = [
	{ kind: "City", query: "Suwanee" },
	{ kind: "Community", query: "Medlock Bridge" },
	{ kind: "School", query: "Lambert High School" },
	{ kind: "ZIP", query: "30024" },
] as const;

/** The zoom bands (see the header). Each is a `latitudeDelta` ceiling:
 *  CITY turns the viewport feed and the community dots on, HOME adds the
 *  house marks, and `MARK_LABEL_DELTA` — kept from phase277.9, and aligned
 *  with the school layer's finest `levelsForZoom` step — puts the words on
 *  and the schools out. */
const CITY_DELTA = 0.3;
const HOME_DELTA = 0.12;
const MARK_LABEL_DELTA = 0.06;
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
/** Over the map: clear of the preview rail (a card is 82 high), and of the county pill. */
const RAIL_CLEARANCE = 94;
const PILL_CLEARANCE = 60;

/** A school row's badge, from `k12_schools.level`. */
const LEVEL_SHORT: Record<string, string> = {
	elementary: "Elem",
	middle: "Middle",
	high: "High",
};
const FOCUS_FLY_MS = 900;

/** The metro at rest — the map's opening frame, and where "back" returns to. */
const METRO_REGION = {
	latitude: 33.749,
	longitude: -84.388,
	latitudeDelta: 0.55,
	longitudeDelta: 0.45,
};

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

/** `#rrggbb` + alpha → the `#rrggbbaa` react-native-maps accepts. */
function withAlpha(hex: string, alpha: number): string {
	const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
		.toString(16)
		.padStart(2, "0");
	return `${hex}${a}`;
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
	// The tab opens on a list of the filmed communities, found by conditions;
	// the map is behind the switch in the search box. See the header.
	const view = useFinderStore((s) => s.view);
	const setView = useFinderStore((s) => s.setView);
	const finderFilters = useFinderStore((s) => s.filters);
	const finderKind = useFinderStore((s) => s.kind);
	const priorities = usePriorityStore((s) => s.weights);
	const finder = useMemo(() => {
		const ctx = scoreContext(signals, pool, priorities);
		const scored = pool.communities.map((card) => {
			const features = communityFeatures(card);
			const entry: FinderEntry = {
				id: card.id,
				city: card.city,
				features,
				...(card.priceRange ? { priceRange: card.priceRange } : {}),
				card,
			};
			return { entry, score: scorePlace(features, ctx).total };
		});
		// Best match first once the buyer has said or liked anything; the
		// pool's own order until then (a stable sort keeps it among equals).
		const ordered = scored.some((x) => x.score !== 0);
		return {
			entries: (ordered
				? [...scored].sort((a, b) => b.score - a.score)
				: scored
			).map((x) => x.entry),
			ordered,
		};
	}, [signals, pool, priorities]);
	/** The communities the conditions leave — what the map draws too; null when nothing is set. */
	// Asked of the server at the stage the pool was (`use-feed-pool.ts`), so
	// both speak of the same communities.
	const answered = useFinderAnswer(
		finderFilters,
		finderKind,
		samplerEnabled() ? 4 : stage,
	);
	const foundIds = useMemo(
		() =>
			groupsOn(finderFilters).length > 0 || finderKind !== "all"
				? new Set(
						foundAmong(finder.entries, finderFilters, finderKind, answered).map(
							(e) => e.id,
						),
					)
				: null,
		[finder.entries, finderFilters, finderKind, answered],
	);
	const openFound = (cards: readonly FinderEntry["card"][], index: number) => {
		primeList(
			cards.map((c) => c.id),
			index,
		);
		trackUsage({
			type: "finder_open",
			places: cards.length,
			index,
			conditions: groupsOn(finderFilters),
			kind: finderKind,
		});
		router.push({
			pathname: "/place",
			params: {
				kind: "list",
				id: "finder",
				name: `${cards.length} ${cards.length === 1 ? "place" : "places"}`,
			},
		});
	};

	const [query, setQuery] = useState("");
	/** The box has the keyboard: with nothing typed, the past searches show. */
	const [focused, setFocused] = useState(false);
	// ── Past searches (phase744) ──────────────────────────────────────────────
	// Remembered when a search led somewhere — a result opened, or Search
	// pressed on the keyboard (`lib/search/history.ts`).
	const pastSearches = useSearchHistory((s) => s.queries);
	const rememberSearch = useSearchHistory((s) => s.remember);
	const clearPastSearches = useSearchHistory((s) => s.clear);
	const remember = () => rememberSearch(query);

	const searching = query.trim().length >= MIN_QUERY_LEN;
	const closeSearch = () => {
		// Closed on what it found: that search was still made (phase1001 —
		// only an opened result or the keyboard's Search kept one, so a buyer
		// who read the list and left had no Recent).
		if (searching && hitCount > 0) remember();
		setQuery("");
		setPinning(false);
		Keyboard.dismiss();
	};
	// ── Requesting a community (phase625) ─────────────────────────────────────
	/** The candidate chosen for the request, from its row or its pin. */
	const [pick, setPick] = useState<string | null>(null);
	/** "None of these": the map carries the centre pin, the sheet its panel. */
	const [pinning, setPinning] = useState(false);
	/** The words last requested, so their button reads "Requested ✓". */
	const [requested, setRequested] = useState<string | null>(null);
	// The search endpoint answers TYPED questions only — browsing is the
	// viewport feed (`useMapContent` below), not a hidden query.
	const search = useSearch(searching ? query : "");
	// A street address typed: which community that house is in (phase977).
	const lookup = useLookupPreview(query);

	const mapRef = useRef<MapView>(null);

	// ── Counties ──────────────────────────────────────────────────────────────
	// A failure is deliberately not surfaced: the tab's own job is searching,
	// and it still works. The county pill simply never opens.
	const { areas: areaData } = useAreas();
	const [openArea, setOpenArea] = useState<string | null>(null);
	/** What the map is currently showing — the whole tab keys off it now:
	 *  the zoom bands, the viewport feed, the school layer, the labels. Only
	 *  `onRegionChangeComplete` writes it, which fires when a gesture ENDS,
	 *  not through the pan, so this is a handful of renders and not a stream
	 *  of them. */
	const [region, setRegion] = useState<MapRegion>(METRO_REGION);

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
	const mapContent = useMapContent(region, cityBand);

	const metricsByKey = useMemo(
		() => areasByKey(areaData.areas),
		[areaData.areas],
	);
	// Which of the buyer's saved CITIES sit in each county. The map ranks
	// counties and a buyer saves cities, so a county is never marked "saved" —
	// the row names the city instead. On 29 otherwise identical outlines this
	// is the only thing that says where they already stand.
	const savedItems = useSavedStore((s) => s.items);
	const savedByCounty = useMemo(
		() =>
			savedCitiesByCounty(
				savedItems
					.filter((i) => i.kind === "area")
					.map((i) => areaUnitId(i.id)),
				pool.geoUnits,
				areaData.shapes,
			),
		[savedItems, pool.geoUnits, areaData.shapes],
	);
	const savedNoteFor = (key: string) => savedCityNote(savedByCounty.get(key));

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

	const openedArea: Area | undefined = openArea
		? metricsByKey.get(openArea)
		: undefined;

	/** A county tap opens its pill and NOTHING moves — the owner's rule
	 *  (2026-09-13): a tap must never re-frame the map. The pill is kept by
	 *  his explicit "保留"; the way deeper is the buyer's own pinch. */
	const selectArea = (key: string) => {
		setOpenArea(key);
	};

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
		router.push(path);
	};
	/**
	 * What a tap on a mark does, on every wire (phase503): browsing, it brings
	 * the mark's card up on the rail — the card is what opens the page. A typed
	 * search has the sheet where the rail would be, so there a mark opens as it
	 * always did; so does a mark the rail holds no card for.
	 */
	const pressMark = (path: string) => {
		if (searching || !railCards.some((c) => c.path === path)) {
			navigateTo(path);
			return;
		}
		tapLog("card up", path);
		setActiveMark(path);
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
		if (tap && zoomToPlace(tap)) return;
		if (!shown || !(searching || cityBand)) {
			tapLog("ignored", { marks: !!shown, searching, cityBand });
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
		for (const c of shown.communities) {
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
		let best: { path: string; d: number } | undefined;
		const consider = (path: string, d: number, within: number) => {
			if (d <= within && (!best || d < best.d)) best = { path, d };
		};
		for (const c of shown.communities) {
			if (c.lat === undefined || c.lng === undefined) continue;
			consider(`/community/${c.slug}`, px(c.lat, c.lng), MARK_TAP_RADIUS_PX);
		}
		if (searching || homesBand) {
			for (const l of shown.listings) {
				if (l.lat === undefined || l.lng === undefined) continue;
				consider(`/listing/${l.id}`, px(l.lat, l.lng), MARK_TAP_RADIUS_PX);
			}
		}
		if (!best) {
			// What the nearest mark was, and how far: a tap that opens nothing
			// is either far from every mark or measured against the wrong map.
			let nearest = Number.POSITIVE_INFINITY;
			for (const c of shown.communities) {
				if (c.lat === undefined || c.lng === undefined) continue;
				nearest = Math.min(nearest, px(c.lat, c.lng));
			}
			tapLog("no mark in reach", {
				communities: shown.communities.length,
				nearestPt: Math.round(nearest),
				radiusPt: MARK_TAP_RADIUS_PX,
				latDelta: region.latitudeDelta,
				map: mapSize,
			});
			return;
		}
		pressMark(best.path);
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
	const placeClusters = useMemo(
		() =>
			!searching && !cityBand ? clusterPlaces(livePlaces, region, mapSize) : [],
		[searching, cityBand, region, mapSize, livePlaces],
	);
	const placesNamed = region.latitudeDelta > COUNTY_NAME_MAX_DELTA;

	/** A tap on a live-place mark flies in to it (phase536) — true when one
	 *  was hit, so the county under it does not also open its pill. One tap
	 *  reaches several wires; the window keeps it one flight. */
	const lastPlaceZoom = useRef(0);
	const zoomToPlace = (tap: LatLng): boolean => {
		if (Date.now() - lastPlaceZoom.current < 800) return true;
		const hit = clusterAt(placeClusters, tap, region, mapSize);
		if (!hit) return false;
		lastPlaceZoom.current = Date.now();
		tapLog("place mark: zoom in", { count: hit.count });
		const target = zoomRegionFor(hit, region);
		mapRef.current?.animateToRegion(target, 600);
		// As `flyTo`: the bands key off `region`, and the completion event
		// is not guaranteed after a programmatic animation.
		setRegion(target);
		return true;
	};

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
		if (focus || focusLat) setView("map");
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
			// A film's place is one spot, as a home is.
			...FOCUS_POINT_DELTA[
				focusKind === "home" || focusKind === "place" ? "home" : "community"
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
	}, [focusLat, focusLng, focusKind, mapReady]);

	/** City NAME LABELS, not pins: in-view cities, drawn in the city band and
	 *  put away at street zoom where the marks' own words take over. A city
	 *  is geography here — the label takes no tap. */
	const cityLabels = useMemo(() => {
		if (!cityBand || marksLabelled) return [];
		const latPad = (region.latitudeDelta / 2) * 1.1;
		const lngPad = (region.longitudeDelta / 2) * 1.1;
		return pool.geoUnits.filter(
			(u) =>
				Math.abs(u.centroid.lat - region.latitude) <= latPad &&
				Math.abs(u.centroid.lng - region.longitude) <= lngPad,
		);
	}, [cityBand, marksLabelled, region, pool.geoUnits]);

	const hits = search.result;

	/** What the marks draw from: a typed question shows what IT found, and
	 *  browsing shows the viewport feed. */
	const mapFeed = useMemo(() => {
		const feed = mapContent.result;
		// The finder's conditions hold on the map as on the list.
		return feed && foundIds
			? {
					...feed,
					communities: feed.communities.filter((c) => foundIds.has(c.id)),
				}
			: feed;
	}, [mapContent.result, foundIds]);
	const shown = pinning ? hits : mapFeed;
	/**
	 * The map is up when asked for — or for a request's pin, which is placed
	 * on it. A typed search answers in a list of its own (phase748) and no
	 * longer brings the map up.
	 */
	const showMap = view === "map" || pinning;

	/** The filmed communities, by id — what a map card and a row read figures from. */
	const filmedById = useMemo(
		() => new Map(pool.communities.map((c) => [c.id, c])),
		[pool.communities],
	);

	// ── The preview rail ──────────────────────────────────────────────────────
	// The marks in view, as cards. The viewport feed reads 20% past each edge;
	// a card for a mark that is off the glass would be a card for nothing.
	const railCards = useMemo((): MapRailCard[] => {
		const feed = mapFeed;
		if (searching || !cityBand || !feed) return [];
		const inView = (lat?: number, lng?: number) =>
			lat !== undefined &&
			lng !== undefined &&
			Math.abs(lat - region.latitude) <= region.latitudeDelta / 2 &&
			Math.abs(lng - region.longitude) <= region.longitudeDelta / 2;
		return [
			...feed.communities
				.filter((c) => inView(c.lat, c.lng))
				.map(
					(c): MapRailCard => ({
						path: `/community/${c.slug}`,
						kind: "community",
						// A filmed one is in the pool with its range and figures.
						lines: communityLines(filmedById.get(c.id) ?? c),
						...(c.heroUrl ? { thumbUrl: c.heroUrl } : {}),
					}),
				),
			...(homesBand ? feed.listings : [])
				.filter((l) => inView(l.lat, l.lng))
				.map(
					(l): MapRailCard => ({
						path: `/listing/${l.id}`,
						kind: "listing",
						lines: homeLines(l),
						...(l.coverUrl ? { thumbUrl: l.coverUrl } : {}),
						...(l.mlsNumber ? { mlsNumber: l.mlsNumber } : {}),
					}),
				),
		];
	}, [mapFeed, searching, cityBand, homesBand, region, filmedById]);
	/** The mark last tapped, or the card last swiped to. */
	const [activeMark, setActiveMark] = useState<string | null>(null);
	/** The card that is up: that one while it is still in view, else the
	 *  first — so one mark is always ringed and says which card is whose. */
	const upCard = railCards.some((c) => c.path === activeMark)
		? activeMark
		: (railCards[0]?.path ?? null);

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

	// A fresh typed result starts its request flow over. (Until phase748 it
	// also opened the sheet and fitted the map to everything it found; the
	// results are a list now, and the map stays where the buyer left it.)
	// biome-ignore lint/correctness/useExhaustiveDependencies: once per result set
	useEffect(() => {
		setPick(null);
		setPinning(false);
	}, [hits]);

	/** The communities a request may mean — pinned, and listed in the sheet. */
	const candidates =
		searching && hits && showRequestActions(hits) ? hits.candidates : [];
	const pinMode = pinning && searching && !!hits && showRequestActions(hits);
	const pickCandidate = (id: string | null) => {
		setPick(id);
		const c = candidates.find((x) => x.id === id);
		if (c?.lat === undefined || c.lng === undefined) return;
		mapRef.current?.animateToRegion(
			{
				latitude: c.lat,
				longitude: c.lng,
				latitudeDelta: 0.06,
				longitudeDelta: 0.05,
			},
			500,
		);
	};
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
	/** "None of these": the map comes up with the centre pin, framed on the candidates. */
	const startPin = () => {
		Keyboard.dismiss();
		setPinning(true);
		const coords = candidates.flatMap((c) =>
			c.lat !== undefined && c.lng !== undefined
				? [{ latitude: c.lat, longitude: c.lng }]
				: [],
		);
		if (coords.length > 1) {
			mapRef.current?.fitToCoordinates(coords, {
				edgePadding: { top: 160, right: 40, bottom: 80, left: 40 },
				animated: true,
			});
		} else if (coords[0]) {
			mapRef.current?.animateToRegion(
				{ ...coords[0], latitudeDelta: 0.06, longitudeDelta: 0.05 },
				500,
			);
		}
	};
	const markRequested = () => {
		setRequested(query.trim().toLowerCase());
		setPinning(false);
	};

	// ── What a typed search found (phase748) ───────────────────────────────────
	// The filmed communities on the phone answer at once, by name or city —
	// and when the server cannot; the server's answer adds cities, schools,
	// and any community the phone does not hold.
	const localFound = useMemo(
		() =>
			searching ? matchPlaces(finder.entries, query, (e) => e.card.name) : [],
		[searching, finder.entries, query],
	);
	const localIds = new Set(localFound.map((e) => e.id));
	const serverOnly = (hits?.communities ?? []).filter(
		(c) => !localIds.has(c.id),
	);
	const hitCount =
		localFound.length +
		serverOnly.length +
		(hits
			? hits.cities.length + hits.schools.length + hits.listings.length
			: 0);
	/** The results page: the box in use — words typed, or the box open with
	 *  past searches or, with none yet, what it can search (phase1001). */
	const showResults = !pinMode && (query.length > 0 || focused);

	/**
	 * The tab's first-visit walk-through (phase758): over the list, once its
	 * controls are on the page and measured, and only while nothing else is up.
	 */
	const tabFocused = useIsFocused();
	const guideHydrated = useTutorialStore((s) => s.hydrated);
	const guideDone = useTutorialStore((s) => s.searchDone);
	const finishGuide = useTutorialStore((s) => s.finishSearch);
	const [guide, setGuide] = useState<SearchTutorialBoxes>({});
	const noteGuide = (
		target: keyof SearchTutorialBoxes,
		box: NonNullable<SearchTutorialBoxes[keyof SearchTutorialBoxes]>,
	) => setGuide((g) => ({ ...g, [target]: box }));
	const showGuide =
		tabFocused &&
		guideHydrated &&
		!guideDone &&
		!showMap &&
		!showResults &&
		!focused &&
		!pinMode &&
		!!guide.slots &&
		!!guide.kinds &&
		!!guide.tile &&
		!!guide.box &&
		!!guide.switch;

	return (
		<View style={styles.screen}>
			{/* Map body */}
			<View
				style={styles.mapWrap}
				onLayout={(e) =>
					setMapSize({
						w: e.nativeEvent.layout.width,
						h: e.nativeEvent.layout.height,
					})
				}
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
						showsPointsOfInterests={false}
						showsCompass={false}
						initialRegion={METRO_REGION}
						onMapReady={() => setMapReady(true)}
						onRegionChangeComplete={setRegion}
						// Two more wires for a community tap, both funnelled through
						// `openCommunity`'s dedupe: the marker-level event when the dot's
						// own recognizer catches the tap, and the bare map press when
						// only the map's does (see `onMapPress` — on iOS the two can
						// BOTH fire, and small custom markers often catch nothing).
						onMarkerPress={(e) => {
							const id = e.nativeEvent.id;
							tapLog("wire: marker press (map level)", id);
							if (id?.startsWith("community:")) {
								openCommunity(id.slice("community:".length));
							}
						}}
						onPress={onMapPress}
					>
						{/* County OUTLINES, always — the areas are a boundary, not a pin,
					    and they are the map's structure whether or not a lens is on.
					    Never filled: see "Lenses" in the header. */}
						{(region.latitudeDelta <= COUNTY_LINE_MAX_DELTA
							? areaData.shapes
							: []
						).map((shape) => {
							const open = openArea === shape.key;
							return shape.rings.map((ring, i) => (
								<Polygon
									// A county's rings are fixed in order and count for the life
									// of the bundled shape file, so the index is a stable key.
									key={`${shape.key}-${i}`}
									coordinates={ring.map(([lng, lat]) => ({
										latitude: lat,
										longitude: lng,
									}))}
									fillColor={withAlpha(colors.ink2, 0)}
									strokeColor={open ? colors.ink : withAlpha(colors.ink2, 0.45)}
									strokeWidth={open ? 2.5 : 1}
									// A county takes taps ONLY at metro zoom with no search up —
									// past the city band the marks own the surface. On iOS
									// "not tappable" means handing it NO `onPress` at all:
									// `tappable` is a lie there (AIRMapManager's handleMapTap
									// fires every polygon whose ring contains the tap, gated
									// only on `if (polygon.onPress)`) — phase277.3's lesson.
									// The prop stays for Android, where it IS honoured.
									tappable={!searching && !cityBand}
									onPress={
										!searching && !cityBand
											? (e) => {
													const at = e.nativeEvent.coordinate;
													if (at && zoomToPlace(at)) return;
													selectArea(shape.key);
												}
											: undefined
									}
								/>
							));
						})}
						{/* Schools, under the photo pins on purpose: a home or a
					    community is what the buyer came to tap, and a school is the
					    context around it. react-native-maps hit-tests in the order
					    overlays were added. */}
						{schoolPins.map((pin) => (
							<SchoolMarker
								key={`sch-${pin.id}`}
								pin={pin}
								labelled={schoolsLabelled}
								onPress={() =>
									claimTap({ latitude: pin.lat, longitude: pin.lng })
								}
							/>
						))}
						{/* County and city NAMES — geography, not controls. The county
					    names retire once the houses band starts (the map is about
					    its content by then) and the city labels once the marks put
					    their own words on. */}
						{!homesBand && region.latitudeDelta <= COUNTY_NAME_MAX_DELTA
							? areaData.shapes.map((shape) => (
									<Marker
										key={`cn-${shape.key}`}
										coordinate={{
											latitude: shape.centre[1],
											longitude: shape.centre[0],
										}}
										tracksViewChanges={false}
									>
										<Text style={styles.countyName}>{shape.name}</Text>
									</Marker>
								))
							: null}
						{placeClusters.map((p) => (
							<Marker
								// Count and naming are in the key: `tracksViewChanges={false}`
								// would keep a stale drawing if either changed in place.
								key={`pl-${p.key}-${p.count}-${placesNamed}`}
								coordinate={{ latitude: p.lat, longitude: p.lng }}
								tracksViewChanges={false}
							>
								<View style={styles.placeMark}>
									<View style={styles.placeDot}>
										<Text style={styles.placeCount}>{p.count}</Text>
									</View>
									{p.name && placesNamed ? (
										<Text style={styles.placeName} numberOfLines={1}>
											{p.name}
										</Text>
									) : null}
								</View>
							</Marker>
						))}
						{cityLabels.map((u) => (
							<Marker
								key={`cl-${u.id}`}
								coordinate={{
									latitude: u.centroid.lat,
									longitude: u.centroid.lng,
								}}
								tracksViewChanges={false}
							>
								<Text style={styles.cityLabel}>{u.name}</Text>
							</Marker>
						))}
						{candidates.map((c) =>
							c.lat !== undefined && c.lng !== undefined ? (
								<CandidatePin
									key={`cand-${c.id}`}
									coordinate={{ latitude: c.lat, longitude: c.lng }}
									name={c.name}
									picked={c.id === pick}
									onPress={() => {
										if (!c.slug) pickCandidate(c.id);
									}}
								/>
							) : null,
						)}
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
					    come on past `MARK_LABEL_DELTA`. A typed search shows its
					    hits at any zoom: a search must show what it found. */}
						{searching || cityBand
							? shown?.communities.map((c) =>
									c.lat !== undefined && c.lng !== undefined ? (
										<CommunityMark
											key={`c-${c.id}`}
											identifier={`community:${c.slug}`}
											coordinate={{ latitude: c.lat, longitude: c.lng }}
											name={c.name}
											{...(c.heroUrl ? { heroUrl: c.heroUrl } : {})}
											labelled={marksLabelled}
											active={upCard === `/community/${c.slug}`}
											onPress={() => {
												tapLog("wire: marker press", c.slug);
												openCommunity(c.slug);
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
						{/* The place a film card's label came from (phase596) — a park,
						    a school, a café. The map draws no such places of its own,
						    so without this it would land on bare streets. */}
						{focusKind === "place" &&
						focusName &&
						Number.isFinite(Number(focusLat)) &&
						Number.isFinite(Number(focusLng)) ? (
							<PlacePin
								key={`place-${focusLat},${focusLng}`}
								coordinate={{
									latitude: Number(focusLat),
									longitude: Number(focusLng),
								}}
								name={focusName}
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
						entries={finder.entries}
						answered={answered}
						ordered={finder.ordered}
						topInset={insets.top + 62}
						// The last row clears the Map button floating over it.
						bottomInset={SWITCH_FOOT + VIEW_SWITCH_HEIGHT}
						onOpen={openFound}
						onGuideLayout={noteGuide}
					/>
				)}

				{/* Search pill (floats above map, §4.1 #1) */}
				<View
					style={[styles.searchPill, { top: insets.top + 8 }]}
					onLayout={(e) => noteGuide("box", e.nativeEvent.layout)}
				>
					<TextInput
						value={query}
						onChangeText={setQuery}
						// What the box searches (phase999; owner on 2026-12-12 found
						// "I want to know about…" 「太宽泛」). An address searches too,
						// but written in it clips once the × shows.
						placeholder="City, community, school or ZIP"
						placeholderTextColor={colors.ink3}
						style={styles.searchInput}
						autoCorrect={false}
						autoCapitalize="words"
						returnKeyType="search"
						onSubmitEditing={remember}
						onFocus={() => setFocused(true)}
						onBlur={() => setFocused(false)}
					/>
					{search.loading && (
						<ActivityIndicator size="small" color={colors.ink2} />
					)}
					{/* Also while the box is open and empty: otherwise the card
					    under it had no way out (owner, 2026-12-03). */}
					{(query.length > 0 || focused) && (
						<Pressable
							onPress={closeSearch}
							hitSlop={12}
							accessibilityRole="button"
							accessibilityLabel="Clear search"
						>
							<Text style={styles.searchClear}>×</Text>
						</Pressable>
					)}
				</View>

				{/* On the map with conditions set: the list's slots are out of
				    sight, so the map says it is drawing some of the places, and
				    the way back to where that is changed. */}
				{showMap && !showResults && !pinMode && foundIds && (
					<Pressable
						style={[styles.foundNote, { top: insets.top + 62 }]}
						onPress={() => setView("list")}
						accessibilityRole="button"
					>
						<Text style={styles.foundNoteTxt}>
							{foundIds.size} of {finder.entries.length} places match
							<Text style={styles.foundNoteLink}>{"  Change"}</Text>
						</Text>
					</Pressable>
				)}

				{/* A typed search's answers, as a page under the box (phase748).
				    Until then the words brought the map up with a sheet over it —
				    its own handle, title and ✕, three heights — over the finder;
				    the owner: 「搜索页面现在还是老的版本 有好几层 你看如何精简」.
				    Now: the box, and under it one plain list. Nothing typed: the
				    past searches (phase744 — they replaced "You can look up"). */}
				{showResults && (
					<ScrollView
						style={[styles.results, { top: insets.top + 60 }]}
						contentContainerStyle={{
							paddingHorizontal: 8,
							paddingBottom: insets.bottom + 24,
						}}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
					>
						{query.length === 0 && pastSearches.length === 0 ? (
							<>
								<Text style={styles.groupTitle}>You can search</Text>
								{SEARCH_EXAMPLES.map((ex) => (
									<Pressable
										key={ex.kind}
										onPress={() => setQuery(ex.query)}
										style={styles.exampleRow}
										accessibilityRole="button"
										accessibilityLabel={`Search ${ex.query}`}
									>
										<Text style={styles.exampleKind}>{ex.kind}</Text>
										<Text style={styles.recentTxt} numberOfLines={1}>
											{ex.query}
										</Text>
									</Pressable>
								))}
								<View style={styles.exampleRow}>
									<Text style={styles.exampleKind}>Address</Text>
									<View style={styles.exampleText}>
										<Text style={[styles.recentTxt, { color: colors.ink2 }]}>
											A home’s street address
										</Text>
										<Text style={styles.exampleNote}>
											Shows the community it’s in
										</Text>
									</View>
								</View>
							</>
						) : query.length === 0 ? (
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
										onPress={() => setQuery(past)}
										style={styles.recentRow}
										accessibilityRole="button"
										accessibilityLabel={`Search ${past}`}
									>
										<Text style={styles.recentTxt} numberOfLines={1}>
											{past}
										</Text>
									</Pressable>
								))}
								<Text style={styles.groupTitle}>You can search</Text>
								<Text style={styles.exampleLine}>
									{SEARCH_EXAMPLES.map((ex, i) => (
										<Text key={ex.kind}>
											{i > 0 ? " · " : ""}
											<Text
												style={styles.exampleLink}
												onPress={() => setQuery(ex.query)}
												accessibilityRole="button"
											>
												{ex.query}
											</Text>
										</Text>
									))}
									{" · or a home’s address"}
								</Text>
							</>
						) : (
							<>
								{/* The house the words name, and the community it is in
								    (phase977; owner: 「buyer 搜索房子地址要有支持」). */}
								{lookup?.address ? (
									<>
										<Text style={styles.groupTitle}>Address</Text>
										<PlaceRow
											style={styles.placeRow}
											{...(lookupImage(lookup)
												? { imageUrl: lookupImage(lookup) }
												: {})}
											lines={lookupRowLines(lookup)}
											{...(fmlsNumberLabel(lookup.forSale?.mls)
												? { foot: fmlsNumberLabel(lookup.forSale?.mls) }
												: {})}
											onPress={() => {
												remember();
												router.push({
													pathname: "/lookup/result",
													params: { q: query, from: "search" },
												});
											}}
										/>
										{/* IDX rule 13.7(e)i — under a list that shows an FMLS home. */}
										{lookup.forSale ? (
											<FmlsDisclosure variant="results" style={styles.fmls} />
										) : null}
									</>
								) : null}
								{search.error && localFound.length === 0 && (
									<View style={styles.stateBox}>
										<Text style={styles.empty}>Search didn’t load.</Text>
										<Pressable onPress={search.retry} style={styles.retryBtn}>
											<Text style={styles.retryLabel}>Try again</Text>
										</Pressable>
									</View>
								)}
								{searching &&
									!search.error &&
									!hits &&
									localFound.length === 0 && (
										<Text style={styles.empty}>Searching…</Text>
									)}
								{hits && hitCount === 0 && !lookup?.address && (
									<Text style={styles.empty}>
										{`Nothing matches "${query.trim()}" yet.`}
									</Text>
								)}

								{/* Cities first: a city's page is the widest answer to a
								    name (phase409 — cities could not be found at all). */}
								{hits && hits.cities.length > 0 && (
									<Text style={styles.groupTitle}>Cities</Text>
								)}
								{hits?.cities.map((c, i) => {
									const glance = pool.geoUnits.find(
										(u) => u.id === `city:${c.slug}`,
									)?.glance;
									return (
										<PlaceRow
											key={`city-${c.slug}`}
											style={styles.placeRow}
											rule={i > 0}
											{...(c.posterUrl ? { imageUrl: c.posterUrl } : {})}
											lines={cityLines({
												name: c.name,
												state: c.state,
												...(c.county ? { county: c.county } : {}),
												...(glance ? { glance } : {}),
											})}
											onPress={() => {
												remember();
												router.push(`/city/${c.slug}`);
											}}
										/>
									);
								})}

								{(localFound.length > 0 || serverOnly.length > 0) && (
									<Text style={styles.groupTitle}>Communities</Text>
								)}
								{/* A filmed one opens its film, in a deck of what was
								    found — as a tile in the list does (「片子」). */}
								{localFound.map((e, i) => (
									<PlaceRow
										key={`c-${e.id}`}
										style={styles.placeRow}
										rule={i > 0}
										imageUrl={e.card.heroUrl}
										lines={communityLines(e.card)}
										onPress={() => {
											remember();
											openFound(
												localFound.map((x) => x.card),
												i,
											);
										}}
									/>
								))}
								{serverOnly.map((c, i) => (
									<PlaceRow
										key={`c-${c.id}`}
										style={styles.placeRow}
										rule={localFound.length + i > 0}
										{...(c.heroUrl ? { imageUrl: c.heroUrl } : {})}
										lines={communityLines(c)}
										onPress={() => {
											remember();
											router.push(`/community/${c.slug}`);
										}}
									/>
								))}

								{hits && hits.schools.length > 0 && (
									<Text style={styles.groupTitle}>Schools</Text>
								)}
								{/* A school is a point: the map comes up on it. */}
								{hits?.schools.map((school) => (
									<Pressable
										key={`s-${school.id}`}
										style={styles.row}
										onPress={() => {
											remember();
											setQuery("");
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
								))}

								{hits && hits.listings.length > 0 && (
									<Text style={styles.groupTitle}>Homes</Text>
								)}
								{hits?.listings.map((l, i) => {
									const foot = fmlsNumberLabel(l.mlsNumber);
									return (
										<PlaceRow
											key={`l-${l.id}`}
											style={styles.placeRow}
											rule={i > 0}
											{...(l.coverUrl ? { imageUrl: l.coverUrl } : {})}
											lines={homeLines(l)}
											{...(foot ? { foot } : {})}
											onPress={() => {
												remember();
												router.push(`/listing/${l.id}`);
											}}
										/>
									);
								})}

								{hits &&
									localFound.length === 0 &&
									!lookup?.address &&
									showRequestActions(hits) && (
										<EmptySearchActions
											query={query}
											placeKind={hits.placeKind}
											placeName={hits.placeName}
											placeCommunityId={hits.placeCommunityId}
											candidates={hits.candidates}
											picked={pick}
											onPick={pickCandidate}
											onPlacePin={startPin}
											requested={requested === query.trim().toLowerCase()}
											onRequested={markRequested}
										/>
									)}

								{/* IDX rule 13.7(e)i — under any list that shows an FMLS home. */}
								{hits?.listings.some((l) => fmlsNumberLabel(l.mlsNumber)) && (
									<FmlsDisclosure variant="results" style={styles.fmls} />
								)}
							</>
						)}
					</ScrollView>
				)}

				{/* The marks in view, as cards: tap a mark and its card comes up,
				    tap the card to open it. See "The preview rail" in the header. */}
				{showMap && railCards.length > 0 && (
					<View style={styles.railFoot}>
						<MapRail
							cards={railCards}
							active={upCard}
							onActive={setActiveMark}
							onOpen={navigateTo}
						/>
						{/* IDX rule 13.7(e)i — under any list that shows an FMLS home. */}
						{railCards.some((c) => fmlsNumberLabel(c.mlsNumber)) && (
							<FmlsDisclosure variant="results" style={styles.railFmls} />
						)}
					</View>
				)}

				{/* The county pill — kept by owner decision (2026-09-13, "保留").
				    A metro-zoom county tap opens it; it never moves the map. Its
				    body opens `/area/[key]`; the ‹ just puts it away. */}
				{showMap && !searching && openedArea && railCards.length === 0 && (
					<View style={[styles.contextBar, { bottom: insets.bottom + 16 }]}>
						<View style={styles.contextPill}>
							<Pressable onPress={() => setOpenArea(null)} hitSlop={12}>
								<Text style={styles.contextBack}>‹</Text>
							</Pressable>
							{openedArea ? (
								<Pressable
									style={styles.contextBody}
									onPress={() => router.push(`/area/${openedArea.key}`)}
								>
									<View style={styles.contextText}>
										<Text style={styles.contextName} numberOfLines={1}>
											{openedArea.name} County
										</Text>
										{/* Words, not numerals, and the only thing on 29
										    identical outlines that says where the buyer already
										    stands. */}
										{savedNoteFor(openedArea.key) ? (
											<Text style={styles.contextSaved} numberOfLines={1}>
												{savedNoteFor(openedArea.key)}
											</Text>
										) : null}
									</View>
									<Text style={styles.contextChevron}>›</Text>
								</Pressable>
							) : null}
						</View>
					</View>
				)}

				{/* List ↔ Map (phase745, his pick "B"): one button at the foot,
				    saying where a tap goes. Away while the box is in use — the
				    keyboard, or a typed search's sheet, has the foot then. Over
				    the map it stands clear of whatever is at the foot there. */}
				{!showResults && !focused && !pinMode && (
					<ViewSwitch
						to={showMap ? "list" : "map"}
						bottom={
							!showMap
								? SWITCH_FOOT
								: railCards.length > 0
									? SWITCH_FOOT + RAIL_CLEARANCE
									: openedArea
										? insets.bottom + SWITCH_FOOT + PILL_CLEARANCE
										: SWITCH_FOOT
						}
						onPress={() => setView(showMap ? "list" : "map")}
						onButtonLayout={(box) => noteGuide("switch", box)}
					/>
				)}

				{showGuide && <SearchTutorial boxes={guide} onDone={finishGuide} />}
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
						onRequested={markRequested}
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
			tracksViewChanges={false}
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
			<View style={labelled ? styles.schoolRow : styles.schoolWrap}>
				<View style={[styles.schoolDot, { backgroundColor: fill }]} />
				{labelled ? (
					<View style={styles.schoolLabelBox}>
						<Text style={styles.schoolName} numberOfLines={1}>
							{shortSchoolName(pin.name)}
						</Text>
					</View>
				) : null}
			</View>
		</Marker>
	);
}

/**
 * The community mark's geometry, in one place because the ANCHOR is derived
 * from it — the same discipline `SchoolMarker` keeps, and for the same
 * reason: react-native-maps places a custom marker by a FRACTION of the
 * child's own size, so the fraction that puts the dot on the coordinate has
 * to be computed from the column's real height rather than guessed.
 */
const COMMUNITY_PAD = 36;
const COMMUNITY_LABEL_H = 30;
const COMMUNITY_LABEL_GAP = -1;
const COMMUNITY_COL_H = COMMUNITY_PAD + COMMUNITY_LABEL_GAP + COMMUNITY_LABEL_H;
const COMMUNITY_ANCHOR = { x: 0.5, y: COMMUNITY_PAD / 2 / COMMUNITY_COL_H };

/** A community is its own FACE — the cover photo in a green ring (owner,
 *  2026-09-13: "Use hero pic for communities, same circle size or little
 *  bit bigger"). The content gate (phase277.5) means every community the
 *  map draws has a cover; the initial is the fallback for a row from an
 *  older wire, not a common face. */
function CommunityMark({
	coordinate,
	identifier,
	name,
	heroUrl,
	labelled,
	active,
	onPress,
}: {
	coordinate: LatLng;
	identifier: string;
	name: string;
	heroUrl?: string;
	labelled: boolean;
	/** Its card is the one up on the rail. */
	active: boolean;
	onPress: () => void;
}) {
	return (
		// `anchor` puts the DOT on the community's point. Without it the
		// whole column — pad plus the reserved label slot — is centred on the
		// coordinate, which drew the photo ~15pt north of the place it names
		// and, worse, 15pt away from what `claimTap` measures against: a tap
		// landing high on the photo fell outside the radius and did nothing
		// (owner, 2026-09-14). phase277.1 blamed `anchor` for lost taps and
		// removed it; that was the wrong culprit, and taps no longer come
		// through this marker anyway — the gesture handler owns them now.
		// Default view tracking stays: it is what lets the photo appear once
		// it loads.
		<Marker
			coordinate={coordinate}
			identifier={identifier}
			anchor={COMMUNITY_ANCHOR}
			// The mark whose card is up is drawn over its neighbours.
			zIndex={active ? 2 : 1}
			onPress={onPress}
		>
			<View style={styles.markWrap} accessibilityLabel={name}>
				{/* The pad is the real tap target — transparent, finger-sized. */}
				<View style={styles.markPad}>
					<View style={[styles.communityDot, active && styles.communityDotOn]}>
						{heroUrl ? (
							<Image source={{ uri: heroUrl }} style={styles.communityPhoto} />
						) : (
							<Text style={styles.communityInitial}>
								{name.trim().charAt(0).toUpperCase()}
							</Text>
						)}
					</View>
				</View>
				{/* The label slot is ALWAYS in the layout so the mark sits at the
				    same offset whether or not its words are shown — they come and
				    go with zoom, and the marks must not hop when they do. */}
				<View style={styles.markLabelBox}>
					{labelled ? (
						// Two lines, not one: "Medlock Bridge Village" is a real
						// community name and no single line at a sane map width
						// holds it. Wrapping beats both truncation and a wider box.
						<Text style={styles.communityName} numberOfLines={2}>
							{name}
						</Text>
					) : null}
				</View>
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
			<View style={styles.markWrap} accessibilityLabel={name}>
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

/**
 * A film place's geometry — the dot, then room for its name. The anchor is
 * derived from it for the reason `COMMUNITY_ANCHOR` is: it puts the DOT on
 * the place whatever the name's box is reserved at.
 */
const PLACE_DOT = 16;
const PLACE_LABEL_GAP = 2;
/** Three lines of `communityName`: the longest place in a live film is 46
 *  characters, and a name is never cut (owner, 2026-12-03: 「名字在地图里总被
 *  cut」 — it was two lines in a box too short for them). */
const PLACE_LABEL_H = 42;
const PLACE_LABEL_W = 168;
const PLACE_COL_H = PLACE_DOT + PLACE_LABEL_GAP + PLACE_LABEL_H;
const PLACE_ANCHOR = { x: 0.5, y: PLACE_DOT / 2 / PLACE_COL_H };

/**
 * A place out of a film: a dark dot with its name under it, in the type the
 * community names on this map wear (phase597; owner: 「和地图其他字不太一样」).
 * Not a control — it has no page.
 */
function PlacePin({ coordinate, name }: { coordinate: LatLng; name: string }) {
	return (
		<Marker
			coordinate={coordinate}
			anchor={PLACE_ANCHOR}
			zIndex={3}
			tappable={false}
		>
			<View style={styles.markWrap} accessibilityLabel={name}>
				<View style={styles.placePinDot} />
				<View style={styles.placePinLabelBox}>
					<Text style={styles.communityName} numberOfLines={3}>
						{name}
					</Text>
				</View>
			</View>
		</Marker>
	);
}

/** The sheet while the request's pin is being placed: head, panel, no list. */
const PIN_SHEET_H = 250;

/**
 * A community the request may mean (phase625): `PlacePin`'s dot and name,
 * green and larger once chosen. Its row in the sheet is the sure way to
 * choose it — a tap here is a second one, when the map delivers it.
 */
function CandidatePin({
	coordinate,
	name,
	picked,
	onPress,
}: {
	coordinate: LatLng;
	name: string;
	picked: boolean;
	onPress: () => void;
}) {
	return (
		<Marker
			coordinate={coordinate}
			anchor={PLACE_ANCHOR}
			zIndex={picked ? 5 : 4}
			onPress={onPress}
		>
			<View style={styles.markWrap} accessibilityLabel={name}>
				<View style={[styles.placePinDot, picked && styles.candidateDotOn]} />
				<View style={styles.placePinLabelBox}>
					<Text style={styles.communityName} numberOfLines={3}>
						{name}
					</Text>
				</View>
			</View>
		</Marker>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	candidateDotOn: { backgroundColor: colors.cta },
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
	},
	// ── School pins ───────────────────────────────────────────────────────────
	// A dot and its name. The dot is small on purpose — it sits UNDER the photo
	// pins in importance and there can be dozens — and the name carries the
	// meaning the H/M/E initial never did.
	schoolWrap: { flexDirection: "row", alignItems: "center" },
	// Fixed width, so the anchor fraction above is exact for every pin.
	schoolRow: {
		flexDirection: "row",
		alignItems: "center",
		width: SCHOOL_ROW_W,
		gap: SCHOOL_GAP,
	},
	schoolLabelBox: { width: SCHOOL_LABEL_W, alignItems: "flex-start" },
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
		fontSize: 12,
		fontWeight: "600",
		color: colors.ink2,
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	// ── Mini marks: community photo dots & home price chips ───────────────────
	// The owner's pick after seeing tiles and teardrops on the phone
	// (2026-09-13): small solid marks in the layer colours, words only past
	// `MARK_LABEL_DELTA`. Shared anatomy — pad, mark, reserved label slot.
	markWrap: { alignItems: "center" },
	// Finger-sized and transparent — the tap target around a small mark.
	markPad: {
		width: COMMUNITY_PAD,
		height: COMMUNITY_PAD,
		alignItems: "center",
		justifyContent: "center",
	},
	// Reserved whether or not the words are drawn — see note in the marker.
	// TWO lines' worth, reserved whether one is used or none: the marker has
	// no `anchor`, so iOS centres this whole column on the coordinate and a
	// label box that grew with its text would put each mark a different
	// distance from its own point — the silent per-pin error the school
	// pins' header warns about. Narrow on purpose: a name wraps rather than
	// widening into its neighbours, and wrapping is what ended the
	// truncation (owner, 2026-09-14: "a lot of truncated").
	markLabelBox: {
		height: COMMUNITY_LABEL_H,
		width: 108,
		alignItems: "center",
		marginTop: COMMUNITY_LABEL_GAP,
	},
	// The cover photo in a green ring, a step up from the 18px solid dot it
	// replaced (owner asked for "same size or little bit bigger"). The ring
	// is what still says "community" at a glance when the photos differ.
	communityDot: {
		width: 26,
		height: 26,
		borderRadius: 13,
		backgroundColor: colors.surface2,
		borderWidth: 2,
		borderColor: colors.pos,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
		shadowColor: "#000",
		shadowOpacity: 0.25,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	// Same size as the rest — the anchor above is computed from it — in the ink
	// the rail's active card is outlined in.
	communityDotOn: { borderWidth: 3, borderColor: colors.ink },
	communityPhoto: { width: "100%", height: "100%" },
	communityInitial: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		color: colors.pos,
	},
	// No box — the cartographer's answer, and the one the city labels on this
	// same map already use: ink type carrying a white halo, so the basemap
	// runs under the letters instead of behind a row of white tiles (owner,
	// 2026-09-14: "have white background doesn't look good"). Smaller than
	// the boxed version it replaces, because a halo needs no padding to stay
	// legible and the smaller face fits more of a name per line.
	communityName: {
		...textStyles.caption,
		fontSize: 12,
		lineHeight: 14,
		fontWeight: "700",
		textAlign: "center",
		color: colors.ink,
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
	homePriceOn: { backgroundColor: colors.ink },
	// ── A film's place (phase596) ─────────────────────────────────────────────
	placePinLabelBox: {
		width: PLACE_LABEL_W,
		height: PLACE_LABEL_H,
		marginTop: PLACE_LABEL_GAP,
		alignItems: "center",
	},
	placePinDot: {
		width: PLACE_DOT,
		height: PLACE_DOT,
		borderRadius: PLACE_DOT / 2,
		backgroundColor: colors.ink,
		borderWidth: 2.5,
		borderColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.3,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	// ── Geography labels: county and city names, never controls ───────────────
	countyName: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		letterSpacing: 1.2,
		textTransform: "uppercase",
		color: withAlpha(colors.ink, 0.55),
	},
	placeMark: { alignItems: "center" },
	placeDot: {
		minWidth: 28,
		height: 28,
		paddingHorizontal: 7,
		borderRadius: 14,
		backgroundColor: colors.accent,
		borderWidth: 2,
		borderColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	placeCount: {
		...textStyles.caption,
		fontSize: 13,
		fontWeight: "700",
		color: colors.surface,
	},
	placeName: {
		...textStyles.caption,
		marginTop: 2,
		maxWidth: 140,
		fontWeight: "700",
		color: colors.accent,
		textShadowColor: withAlpha(colors.surface, 0.9),
		textShadowRadius: 2,
	},
	cityLabel: {
		...textStyles.caption,
		fontSize: 12.5,
		fontWeight: "700",
		color: withAlpha(colors.ink, 0.78),
		textShadowColor: withAlpha(colors.surface, 0.8),
		textShadowRadius: 2,
	},
	mapWrap: { flex: 1, backgroundColor: colors.surface2 },
	searchPill: {
		position: "absolute",
		left: 16,
		right: 16,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		backgroundColor: colors.glass,
		borderRadius: radii.pill,
		paddingHorizontal: 16,
		paddingVertical: 10,
		shadowColor: "#000",
		shadowOpacity: 0.08,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 2 },
	},
	searchInput: { flex: 1, ...textStyles.body, color: colors.ink },
	foundNote: {
		position: "absolute",
		alignSelf: "center",
		backgroundColor: colors.glass,
		borderRadius: 14,
		paddingHorizontal: 12,
		paddingVertical: 6,
	},
	foundNoteTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink },
	foundNoteLink: { fontWeight: "600", color: colors.accent },
	searchClear: { ...textStyles.title2, color: colors.ink2 },
	sheet: {
		backgroundColor: colors.surface,
		borderTopLeftRadius: radii.sheet,
		borderTopRightRadius: radii.sheet,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: -2 },
	},
	schoolThumb: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	schoolThumbTxt: { ...textStyles.caption, color: colors.ink2 },
	/** A typed search's answers (phase748): a white page from the box down. */
	results: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		backgroundColor: colors.surface,
	},
	recentHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingRight: 8,
	},
	recentClear: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
	recentRow: {
		minHeight: 48,
		justifyContent: "center",
		paddingHorizontal: 8,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	recentTxt: { ...textStyles.body, color: colors.ink },
	exampleRow: {
		minHeight: 48,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 8,
	},
	exampleKind: { ...textStyles.footnote, color: colors.ink3, width: 96 },
	exampleText: { flex: 1 },
	exampleNote: { ...textStyles.footnote, color: colors.ink3 },
	exampleLine: {
		...textStyles.footnote,
		fontSize: 15,
		lineHeight: 22,
		color: colors.ink2,
		paddingHorizontal: 8,
		paddingTop: 4,
	},
	exampleLink: { fontWeight: "600", color: colors.ink },
	/** "Cities", "Communities" — sentence case since phase958, not tracked caps. */
	groupTitle: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink3,
		paddingHorizontal: 8,
		paddingTop: 14,
		paddingBottom: 2,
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
		paddingVertical: 10,
		paddingHorizontal: 8,
		borderRadius: radii.tile,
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
	placeRow: { marginHorizontal: 8 },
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

	// ── Context pill (floats ON the map) ──────────────────────────────────────
	contextBar: { position: "absolute", left: 0, right: 0, alignItems: "center" },
	contextPill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		maxWidth: "92%",
		backgroundColor: colors.glass,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingLeft: 12,
		paddingRight: 14,
		paddingVertical: 9,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 2 },
	},
	contextBody: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		flexShrink: 1,
	},
	contextBack: { ...textStyles.title2, color: colors.accent, marginTop: -3 },
	contextText: { flexShrink: 1 },
	contextName: { ...textStyles.headline, color: colors.ink },
	contextSaved: { ...textStyles.caption, color: colors.accent, marginTop: 1 },
	contextChevron: { ...textStyles.headline, color: colors.accent },
});
