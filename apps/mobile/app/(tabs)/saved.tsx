import {
	COMMUNITY_COMPARE_MAX,
	COMMUNITY_COMPARE_MIN,
} from "@percho/shared/community-compare";
/**
 * Saved tab (spec-v3 05 §5.2) — the shortlist, grouped by place.
 *
 * ── Shape, as of phase272 ───────────────────────────────────────────────────
 * Owner picked Option B off the four-layout mockup (`/demos/saved-layout-v1/`).
 * A section per town, each a swipeable rail; a saved AREA is not a card but
 * the section's own header. Why that grouping beats the flat list, and why the
 * area becomes a header, is argued once in `lib/saved/shelves.ts` — read it
 * there rather than here.
 *
 * Two controls, both his ask:
 *   · FILTER — Everything / Homes / Communities / Cities. Deliberately an
 *     icon and a popover, not the segment chips deleted in phase187: those
 *     were a permanent bar that ate a row and forced you into one segment,
 *     this costs nothing until opened and defaults to Everything. It sits at
 *     the end of the view switch, not in the top right (phase927, owner:
 *     「右上角只留一个compare 另外一个filtering感觉可以移到下面」).
 *   · COMPARE (the button read "Select" until phase387; owner: "不要用select
 *     要说compare" — it names what the mode is for) — turns cards (and area headers) into checkboxes, up to
 *     COMPARE_MAX. The FIRST pick sets the kind and the rest dim: homes,
 *     neighbourhoods and areas have three different compare tables and there
 *     is no such thing as comparing a house against a county.
 *
 * Removal lives in Select mode too. It used to be a "Remove" link repeated on
 * every row — the most destructive action given the most permanent real
 * estate. A shortlist has exactly two verbs, compare and prune, and Select is
 * where both now happen.
 *
 * ── What §5.2 wants and still CAN'T ship ────────────────────────────────────
 *   · Must-haves — Explore-side feature saving does not exist anywhere (no
 *     save affordance, no `saved_features` table on the wire).
 *   · price-change / DOM / delisted badges — the schema has no price history
 *     and no listing date; a 404 from the detail endpoint is the one honest
 *     "gone" signal and renders as such, at the foot.
 *
 * ── Views, as of phase386 ───────────────────────────────────────────────────
 * Owner: "saved 重新设计一下 支持多种视图". The shelves above were one of three
 * ways to lay the same shortlist out, switched under the title and remembered
 * (`state/saved-view.ts`): Towns (the shelves), Grid (photographs) and List
 * (rows). Towns became the Filter's "Where" in phase961 (owner: 「city可以放
 * 到filter里」): pick a city and Grid or List shows only what is saved there.
 * Grid and List are flat — a saved area is a tile of its own — and write a
 * save in the same words (phase961, 「saved list 和grid保持文字一致格式」). A fourth, Map, was taken out in phase502:
 * its map-over-a-rail-of-cards is the Search map's own preview now
 * (`components/search/MapRail.tsx`, phase503).
 *
 * Rows come from `state/saved-rows.ts` (phase465): what each save resolved to
 * is kept on the device and fetched as soon as the saved list is known, so the
 * tab opens drawn; a kept row is fetched again each launch.
 */
import type { Area } from "@percho/shared/lenses";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { RedlineIcon } from "../../components/cards/redline/RedlineChrome";
import { SavedGrid, SavedList } from "../../components/saved/SavedViews";
import { useAreas } from "../../hooks/use-areas";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { useHomesOn } from "../../hooks/use-test-homes";
import { coverCardUrl } from "../../lib/api/base";
import { areasByKey } from "../../lib/areas/areas-dto";
import {
	AREA_COMPARE_MAX,
	AREA_COMPARE_MIN,
} from "../../lib/areas/compare-areas";
import { countyKeyForPoint } from "../../lib/areas/locate";
import {
	CITY_COMPARE_MAX,
	CITY_COMPARE_MIN,
	citySlugsOf,
} from "../../lib/city/compare-visuals";
import { COMPARE_MAX, COMPARE_MIN } from "../../lib/listing/compare";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { cityLines } from "../../lib/place/lines";
import { areaUnitId } from "../../lib/saved/rows";
import {
	type SavedTile,
	type ShelfEntry,
	buildShelves,
	buildTiles,
} from "../../lib/saved/shelves";
import { useAuthStore } from "../../state/auth";
import { useFunnelStore } from "../../state/funnel";
import { useSavedStore } from "../../state/saved";
import {
	type SavedRow,
	keepArea,
	loadSavedRow,
	refreshSavedRows,
	useSavedRowsStore,
} from "../../state/saved-rows";
import {
	SAVED_VIEWS,
	SAVED_VIEW_LABEL,
	useSavedViewStore,
} from "../../state/saved-view";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Which kinds the filter can narrow to. `all` is the default and the norm. */
type Filter = "all" | "listing" | "community" | "area";

const FILTER_LABEL: Record<Filter, string> = {
	all: "Everything",
	listing: "Homes",
	community: "Communities",
	area: "Cities",
};

/** The filter's rows. Without homes there is no Homes row. */
const FILTERS_WITH_HOMES: readonly Filter[] = [
	"all",
	"listing",
	"community",
	"area",
];
const FILTERS_NO_HOMES: readonly Filter[] = ["all", "community", "area"];

/** Per-kind compare bounds, so the action bar can speak in the right units. */
const BOUNDS = {
	listing: { min: COMPARE_MIN, max: COMPARE_MAX, noun: "homes" },
	community: {
		min: COMMUNITY_COMPARE_MIN,
		max: COMMUNITY_COMPARE_MAX,
		noun: "communities",
	},
	area: { min: AREA_COMPARE_MIN, max: AREA_COMPARE_MAX, noun: "cities" },
} as const;

/** The empty state's three covers: left and right behind, the third in front. */
const FAN = [
	{ left: 8, top: 26, transform: [{ rotate: "-8deg" }] },
	{ left: 150, top: 24, transform: [{ rotate: "7deg" }] },
	{
		left: 77,
		top: 8,
		width: 136,
		height: 182,
		transform: [{ rotate: "-1deg" }],
	},
] as const;

export default function SavedTab() {
	const insets = useSafeAreaInsets();
	const allItems = useSavedStore((s) => s.items);
	// The communities-only build (`lib/listings-in-app.ts`) shows no homes. A
	// home saved by an earlier build stays on the account; it is only not
	// shown, so it comes back with the build that shows homes again. A home
	// tester's account sees homes, so it sees the ones it saved (phase546;
	// owner: 「saved home 在saved里没显示」).
	const showHomes = useHomesOn() === true || LISTINGS_IN_APP;
	const FILTERS = showHomes ? FILTERS_WITH_HOMES : FILTERS_NO_HOMES;
	const items = useMemo(
		() => (showHomes ? allItems : allItems.filter((i) => i.kind !== "listing")),
		[allItems, showHomes],
	);
	const hydrated = useSavedStore((s) => s.hydrated);
	const toggle = useSavedStore((s) => s.toggle);
	const signedIn = useAuthStore((s) => s.session !== null);
	const authHydrated = useAuthStore((s) => s.hydrated);
	const emptyShown =
		hydrated && (items.length === 0 || (authHydrated && !signedIn));

	// Area rows resolve from the pool (a bookmarked CITY card's unit is pool
	// data, not a detail endpoint) — same source the Search tab reads. The
	// empty state reads it too, for the covers it fans above its words.
	const stage = useFunnelStore((s) => s.stage);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: emptyShown || items.some((i) => i.kind === "area"),
	});
	const covers = pool.communities
		.map((c) => c.heroUrl)
		.filter(Boolean)
		.slice(0, 3)
		.map(coverCardUrl);

	// What each save resolved to, kept across launches (`state/saved-rows.ts`).
	const rows = useSavedRowsStore((s) => s.rows);
	const keptAreas = useSavedRowsStore((s) => s.areas);
	const [filter, setFilter] = useState<Filter>("all");
	/**
	 * The one city the shortlist is narrowed to, or null (phase961, owner:
	 * 「city可以放到filter里」 — it was a view of its own, a shelf per city).
	 */
	const [town, setTown] = useState<string | null>(null);
	const view = useSavedViewStore((s) => s.view);
	const setView = useSavedViewStore((s) => s.setView);
	const [popOpen, setPopOpen] = useState(false);
	/** Where the view row ends on screen — the filter's popover opens under it. */
	const [popTop, setPopTop] = useState(0);
	const [selecting, setSelecting] = useState(false);
	const [picked, setPicked] = useState<string[]>([]);

	// Lens metrics for the saved AREAS. A saved area is a city; the numbers are
	// per county, so each city is placed by its centroid — see `locate.ts` for
	// what that resolution is and is not good enough for.
	const { areas: areaData } = useAreas();
	const metricsByCounty = useMemo(
		() => areasByKey(areaData.areas),
		[areaData.areas],
	);
	const countyOf = useCallback(
		(unitId: string): Area | undefined => {
			const unit = pool.geoUnits.find((u) => u.id === unitId);
			if (!unit) return undefined;
			const key = countyKeyForPoint(
				unit.centroid.lat,
				unit.centroid.lng,
				areaData.shapes,
			);
			return key ? metricsByCounty.get(key) : undefined;
		},
		[pool.geoUnits, areaData.shapes, metricsByCounty],
	);

	/**
	 * "Suwanee, GA · Gwinnett County" — the line above the city's feed card
	 * (phase404.24, owner: 「和卡保持一致 不要显示生活成本」). A city with no
	 * film has no card line; it is said the same way from the unit and the
	 * county its centre falls in.
	 */
	const placeLineFor = useCallback(
		(unitId: string): string | undefined => {
			const geo = pool.geoUnits.find((u) => u.id === unitId);
			const place = geo?.glance?.place;
			if (place) return [place.lead, place.rest].filter(Boolean).join(" · ");
			const county = countyOf(unitId)?.name;
			const city = geo ? `${geo.name}, ${geo.state}` : undefined;
			const line = [city, county && `${county} County`].filter(Boolean);
			return line.length > 0 ? line.join(" · ") : undefined;
		},
		[pool.geoUnits, countyOf],
	);

	// The rows are fetched as soon as the saved list is known; opening the tab
	// only refreshes the ones that have gone old.
	useEffect(refreshSavedRows, []);

	/** Every save, flattened to what the shelf builder needs. */
	const entries = useMemo((): ShelfEntry[] => {
		return items.map((item): ShelfEntry => {
			if (item.kind === "area") {
				const unit = areaUnitId(item.id);
				const geo = pool.geoUnits.find((u) => u.id === unit);
				const key = countyOf(unit)?.key;
				const placeLine = placeLineFor(unit);
				// The pool has not answered yet: what this area was last time.
				const kept = keptAreas[item.id];
				if (!geo && kept) return kept;
				const county = geo?.glance?.place.rest ?? countyOf(unit)?.name;
				return {
					id: item.id,
					kind: "area",
					...(geo ? { place: geo.name, center: geo.centroid } : {}),
					...(geo
						? {
								lines: cityLines({
									name: geo.name,
									state: geo.state,
									...(county ? { county } : {}),
									...(geo.glance ? { glance: geo.glance } : {}),
								}),
							}
						: {}),
					...(placeLine ? { placeLine } : {}),
					...(key ? { areaKey: key } : {}),
					// The flat views draw an area as a tile: its photo, its page.
					...(geo?.heroUrl ? { thumbUrl: geo.heroUrl } : {}),
					...(geo?.citySlug ? { href: `/city/${geo.citySlug}` } : {}),
				};
			}
			const r = rows[item.id];
			if (r?.status !== "ready") return { id: item.id, kind: item.kind };
			return {
				id: item.id,
				kind: item.kind,
				place: r.place,
				title: r.title,
				sub: r.sub,
				...(r.thumbUrl ? { thumbUrl: r.thumbUrl } : {}),
				href: r.href,
				...(r.mlsNumber ? { mlsNumber: r.mlsNumber } : {}),
				...(r.lines ? { lines: r.lines } : {}),
				...(r.center ? { center: r.center } : {}),
			};
		});
	}, [items, rows, keptAreas, pool.geoUnits, countyOf, placeLineFor]);

	useEffect(() => {
		for (const e of entries) {
			if (e.kind === "area" && e.place) keepArea(e);
		}
	}, [entries]);

	/** The cities the saves are in, with how many — the filter's second list. */
	const towns = useMemo(() => {
		const n = new Map<string, number>();
		for (const e of entries) {
			if (e.place) n.set(e.place, (n.get(e.place) ?? 0) + 1);
		}
		return [...n];
	}, [entries]);
	// The city's last save removed: back to every city.
	const shownTown = town && towns.some(([t]) => t === town) ? town : null;

	const shownEntries = useMemo(
		() =>
			entries.filter(
				(e) =>
					(filter === "all" || e.kind === filter) &&
					(shownTown === null || e.place === shownTown),
			),
		[entries, filter, shownTown],
	);
	/** What the Filter button says: "Filter", or what it is narrowed to. */
	const filterWords =
		[filter === "all" ? null : FILTER_LABEL[filter], shownTown]
			.filter(Boolean)
			.join(" · ") || null;
	const { shelves, unplaced } = useMemo(
		() => buildShelves(shownEntries),
		[shownEntries],
	);
	/** The same saves, flat — what the grid and the list draw. */
	const tiles = useMemo(() => buildTiles(shownEntries), [shownEntries]);

	/** The kind the first pick locked us into, if anything is picked. */
	const lockedKind = useMemo((): keyof typeof BOUNDS | null => {
		const first = picked[0];
		if (!first) return null;
		const e = entries.find((x) => x.id === first);
		return e ? e.kind : null;
	}, [picked, entries]);

	const closeSelect = () => {
		setSelecting(false);
		setPicked([]);
	};

	const togglePick = (id: string, kind: ShelfEntry["kind"]) => {
		if (lockedKind && lockedKind !== kind) return;
		setPicked((p) => {
			if (p.includes(id)) return p.filter((x) => x !== id);
			return p.length < BOUNDS[kind].max ? [...p, id] : p;
		});
	};

	/**
	 * The distinct county keys behind the picked areas.
	 *
	 * Two saved cities can sit in ONE county — Marietta and Smyrna are both
	 * Cobb — and a table comparing a county against itself is not a
	 * comparison. So the area route de-duplicates, and the bar refuses to
	 * open on fewer than two distinct keys rather than drawing twin columns.
	 */
	const pickedAreaKeys = useMemo(() => {
		if (lockedKind !== "area") return [];
		const keys = picked
			.map((id) => entries.find((e) => e.id === id)?.areaKey)
			.filter((k): k is string => k !== undefined);
		return [...new Set(keys)];
	}, [picked, entries, lockedKind]);

	/**
	 * The picked areas as city pages, when every one has a page (phase402):
	 * those open the city comparison, which compares the cities themselves —
	 * so two in one county are fine. `null` sends the pick to the county table.
	 */
	const pickedCitySlugs = useMemo(
		() =>
			lockedKind === "area"
				? citySlugsOf(
						picked.map((id) => entries.find((e) => e.id === id)?.href),
					)
				: null,
		[picked, entries, lockedKind],
	);

	const canCompare =
		lockedKind !== null &&
		(lockedKind === "area"
			? pickedCitySlugs
				? pickedCitySlugs.length >= CITY_COMPARE_MIN
				: pickedAreaKeys.length >= AREA_COMPARE_MIN
			: picked.length >= BOUNDS[lockedKind].min);

	/**
	 * How many towns the current picks span.
	 *
	 * Grouping by place made the tab legible and, owner: "Allow cross city
	 * comparison", also made it look like a fence — the only visible compare
	 * affordance was each shelf's own. Nothing ever stopped a cross-town pick;
	 * it just was not said. So the bar says it, before you pick and after.
	 */
	const pickedTowns = useMemo(() => {
		const towns = picked
			.map((id) => entries.find((e) => e.id === id)?.place)
			.filter((p): p is string => p !== undefined);
		return new Set(towns).size;
	}, [picked, entries]);

	const openCompare = () => {
		if (!lockedKind || !canCompare) return;
		if (lockedKind === "listing") {
			router.push({ pathname: "/compare", params: { ids: picked.join(",") } });
		} else if (lockedKind === "community") {
			router.push({
				pathname: "/compare-communities",
				params: { ids: picked.join(",") },
			});
		} else if (pickedCitySlugs) {
			router.push({
				pathname: "/compare-cities",
				params: { slugs: pickedCitySlugs.slice(0, CITY_COMPARE_MAX).join(",") },
			});
		} else {
			router.push({
				pathname: "/compare-areas",
				params: { keys: pickedAreaKeys.slice(0, AREA_COMPARE_MAX).join(",") },
			});
		}
		closeSelect();
	};

	/** A tile in a flat view: a pick while selecting, otherwise its page. */
	const pressTile = (t: SavedTile) => {
		if (selecting) return togglePick(t.id, t.kind);
		if (t.href) return router.push(t.href as never);
		// An area with no page of its own opens on the Search map, as its shelf
		// header does.
		if (t.kind === "area") {
			router.navigate({
				pathname: "/(tabs)/search",
				params: { focus: areaUnitId(t.id) },
			});
		}
	};
	const flat = { tiles, selecting, picked, lockedKind, onPress: pressTile };
	const fmlsShown = tiles.some((t) => t.mlsNumber);

	const removePicked = () => {
		for (const id of picked) {
			const e = entries.find((x) => x.id === id);
			if (e) toggle(id, e.kind);
		}
		closeSelect();
	};

	if (emptyShown) {
		// §5.5's Saved empty state — always a way back to the main loop. Signed
		// out it doubles as the sign-in prompt: saves live on the account now,
		// and signed out this tab shows nothing else — not even area entries
		// an older build kept on the device, so compare needs an account too.
		// Laid out as `/demos/saved-signin-v1` B (phase996; owner: 「有点丑」,
		// then 「b」): the page keeps its title; three community covers from the
		// feed, fanned, show what this tab will hold; one line, one full-width
		// button. Until the feed has three covers, a heart on a disc stands in.
		// No "Back to feed" — the Feed tab is right below.
		return (
			<View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
				<View style={styles.hdr}>
					<Text style={styles.title}>Saved</Text>
				</View>
				<View style={styles.empty}>
					{covers.length === 3 ? (
						<View style={styles.fan}>
							{covers.map((uri, i) => (
								<Image
									key={uri}
									source={{ uri }}
									style={[styles.fanCard, FAN[i]]}
									resizeMode="cover"
								/>
							))}
							<View style={styles.fanHeart}>
								<RedlineIcon
									name="heart"
									size={24}
									color={colors.accent}
									weight="fill"
									// The fill font's heart overflows its box and is
									// clipped; drawn at the outline's size it is whole.
									matchOutline
								/>
							</View>
						</View>
					) : (
						<View style={styles.emptyDisc}>
							<RedlineIcon
								name="heart"
								size={34}
								color={colors.accent}
								weight="fill"
								matchOutline
							/>
						</View>
					)}
					<Text style={styles.emptyTitle}>
						{signedIn ? "Nothing saved yet" : "Keep what you like"}
					</Text>
					<Text style={styles.emptySub}>
						{signedIn
							? "Tap the heart on a film and it lands here."
							: "Sign in, and every place you heart is saved here."}
					</Text>
					<Pressable
						style={[styles.emptyBtn, signedIn && styles.emptyBtnGhost]}
						onPress={() =>
							signedIn ? router.navigate("/(tabs)/feed") : router.push("/auth")
						}
						accessibilityRole="button"
					>
						<Text
							style={[styles.emptyBtnTxt, signedIn && styles.emptyBtnTxtGhost]}
						>
							{signedIn ? "Browse the feed" : "Sign in"}
						</Text>
					</Pressable>
				</View>
			</View>
		);
	}

	// Selecting is only offered once some ONE kind has a pair. Gating on the
	// total instead would offer the mode to a buyer holding one home and one
	// neighbourhood, where the kind-lock makes every second tap illegal — a
	// mode you can enter but cannot finish.
	const canSelect = (["listing", "community", "area"] as const).some(
		(k) => items.filter((i) => i.kind === k).length >= COMPARE_MIN,
	);
	const bounds = lockedKind ? BOUNDS[lockedKind] : null;

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
			<View style={styles.hdr}>
				<Text style={styles.title}>Saved</Text>
				<View style={styles.hdrBtns}>
					{canSelect && (
						<Pressable
							style={[styles.iconBtn, selecting && styles.iconBtnOn]}
							onPress={() => (selecting ? closeSelect() : setSelecting(true))}
							accessibilityRole="button"
						>
							<Text style={[styles.iconTxt, selecting && styles.iconTxtOn]}>
								{selecting ? "Done" : "Compare"}
							</Text>
						</Pressable>
					)}
				</View>
			</View>

			{/* How the shortlist is laid out, and what it shows. Words, not
			    glyphs: four small icons would have to be learned, and a word is
			    its own label. */}
			<View
				style={styles.viewRow}
				onLayout={(e) =>
					setPopTop(e.nativeEvent.layout.y + e.nativeEvent.layout.height)
				}
			>
				<View style={styles.views} accessibilityRole="tablist">
					{SAVED_VIEWS.map((v) => (
						<Pressable
							key={v}
							style={[styles.viewBtn, view === v && styles.viewBtnOn]}
							onPress={() => setView(v)}
							accessibilityRole="tab"
							accessibilityState={{ selected: view === v }}
						>
							<Text style={[styles.viewTxt, view === v && styles.viewTxtOn]}>
								{SAVED_VIEW_LABEL[v]}
							</Text>
						</Pressable>
					))}
				</View>
				<Pressable
					style={[
						styles.iconBtn,
						styles.filterBtn,
						!!filterWords && styles.iconBtnOn,
					]}
					onPress={() => setPopOpen((o) => !o)}
					accessibilityRole="button"
					accessibilityLabel="Filter saved items"
					accessibilityState={{ expanded: popOpen }}
				>
					<Text
						style={[styles.iconTxt, !!filterWords && styles.iconTxtOn]}
						numberOfLines={1}
					>
						{filterWords ?? "Filter"}
					</Text>
				</Pressable>
			</View>

			<ScrollView
				style={styles.list}
				contentContainerStyle={{
					paddingBottom: insets.bottom + (selecting ? 108 : 24),
				}}
			>
				{view === "grid" && <SavedGrid {...flat} />}
				{view === "list" && tiles.length > 0 && <SavedList {...flat} />}

				{/* Only once nothing is still in flight — on a cold open every row
				    is loading and every shelf is empty, and saying "nothing saved"
				    over a column of spinners would be a lie that corrects itself. */}
				{shelves.length === 0 && unplaced.length === 0 && (
					<Text style={styles.note}>
						{shownTown
							? `Nothing saved in ${shownTown}${filter === "all" ? "" : ` under ${FILTER_LABEL[filter].toLowerCase()}`} yet.`
							: `Nothing saved under ${FILTER_LABEL[filter].toLowerCase()} yet.`}
					</Text>
				)}

				{/* Saves we can't shelve: still in flight, gone from the market, or
				    a failed fetch. They keep their own retry/remove affordances —
				    a row with no place cannot be grouped, and silently dropping it
				    would lose the buyer's save. */}
				{unplaced.length > 0 && (
					<View style={styles.loose}>
						{unplaced.map((e) => (
							<LooseRow
								key={e.id}
								row={rows[e.id] ?? { status: "loading" }}
								onRetry={() => {
									const item = items.find((i) => i.id === e.id);
									if (item) void loadSavedRow(item);
								}}
								onRemove={() => toggle(e.id, e.kind)}
							/>
						))}
					</View>
				)}

				{/* IDX rule 13.7(e)i — under any list that shows an FMLS home. */}
				{fmlsShown && <FmlsDisclosure variant="results" style={styles.fmls} />}
			</ScrollView>

			{popOpen && (
				<>
					<Pressable
						style={styles.backdrop}
						onPress={() => setPopOpen(false)}
						accessibilityRole="button"
						accessibilityLabel="Close filter"
					/>
					<ScrollView
						style={[styles.pop, { top: popTop + 6 }]}
						contentContainerStyle={styles.popIn}
					>
						{FILTERS.map((f) => {
							const n =
								f === "all"
									? items.length
									: items.filter((i) => i.kind === f).length;
							// Everything is everything: it lets go of the city too.
							const on = filter === f && (f !== "all" || shownTown === null);
							return (
								<Pressable
									key={f}
									style={styles.popRow}
									onPress={() => {
										setFilter(f);
										if (f === "all") setTown(null);
										setPopOpen(false);
									}}
									accessibilityRole="button"
									accessibilityState={{ selected: on }}
								>
									<Text style={[styles.popTxt, on && styles.popTxtOn]}>
										{FILTER_LABEL[f]}
									</Text>
									<Text style={on ? styles.popTxtOn : styles.popCount}>
										{on ? "✓" : n}
									</Text>
								</Pressable>
							);
						})}
						{/* The cities, where the saves are in more than one. A tap
						    narrows to that city; a second tap lets go. */}
						{towns.length > 1 && (
							<>
								<Text style={styles.popHead}>Where</Text>
								{towns.map(([t, n]) => {
									const on = shownTown === t;
									return (
										<Pressable
											key={t}
											style={styles.popRow}
											onPress={() => {
												setTown(on ? null : t);
												setPopOpen(false);
											}}
											accessibilityRole="button"
											accessibilityState={{ selected: on }}
										>
											<Text
												style={[styles.popTxt, on && styles.popTxtOn]}
												numberOfLines={1}
											>
												{t}
											</Text>
											<Text style={on ? styles.popTxtOn : styles.popCount}>
												{on ? "✓" : n}
											</Text>
										</Pressable>
									);
								})}
							</>
						)}
					</ScrollView>
				</>
			)}

			{selecting && (
				<View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
					<View style={styles.barTxt}>
						<Text style={styles.barCount}>
							{picked.length === 0
								? `Pick ${bounds?.min ?? COMPARE_MIN}–${bounds?.max ?? COMPARE_MAX}`
								: `${picked.length} of ${bounds?.max ?? COMPARE_MAX} selected`}
						</Text>
						<Text style={styles.barSub} numberOfLines={2}>
							{lockedKind === "area" &&
							!pickedCitySlugs &&
							picked.length >= 2 &&
							pickedAreaKeys.length < 2
								? "Those are in the same county — pick one in another."
								: bounds
									? `Comparing ${bounds.noun}${pickedTowns > 1 ? ` across ${pickedTowns} cities` : ""}`
									: "Tap what you’re torn between — different cities are fine"}
						</Text>
					</View>
					{picked.length > 0 && (
						<Pressable
							onPress={removePicked}
							hitSlop={8}
							accessibilityRole="button"
						>
							<Text style={styles.barRemove}>Remove</Text>
						</Pressable>
					)}
					<Pressable
						style={[styles.barBtn, !canCompare && styles.barBtnOff]}
						disabled={!canCompare}
						onPress={openCompare}
						accessibilityRole="button"
					>
						<Text style={styles.barBtnTxt}>Get the take</Text>
					</Pressable>
				</View>
			)}
		</View>
	);
}

/** A save with no shelf — loading, gone, or a failed fetch. */
function LooseRow({
	row,
	onRetry,
	onRemove,
}: {
	row: SavedRow;
	onRetry: () => void;
	onRemove: () => void;
}) {
	// A resolved row always has a place (`placeOf` guarantees one), so it is on
	// a shelf and has no business here.
	if (row.status === "ready") return null;
	if (row.status === "loading") {
		return (
			<View style={[styles.looseRow, styles.looseCenter]}>
				<ActivityIndicator color={colors.ink2} />
			</View>
		);
	}
	return (
		<View style={styles.looseRow}>
			<Text style={styles.looseTxt}>
				{row.status === "gone"
					? "No longer on the market"
					: "Couldn’t load this one"}
			</Text>
			{row.status === "error" && (
				<Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
					<Text style={styles.rowAction}>Retry</Text>
				</Pressable>
			)}
			<Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button">
				<Text style={styles.rowAction}>Remove</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fmls: { paddingHorizontal: 20, paddingTop: 16 },
	hdr: {
		flexDirection: "row",
		alignItems: "flex-end",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		marginBottom: 10,
	},
	title: { ...textStyles.title1, color: colors.ink },
	hdrBtns: { flexDirection: "row", gap: 6, paddingBottom: 3 },
	iconBtn: {
		minHeight: 34,
		justifyContent: "center",
		paddingHorizontal: 12,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.surface,
	},
	filterBtn: { minHeight: 38, maxWidth: 180 },
	iconBtnOn: { backgroundColor: colors.cta, borderColor: colors.cta },
	iconTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	iconTxtOn: { color: colors.surface },
	list: { flex: 1 },
	viewRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		marginHorizontal: 20,
		marginBottom: 14,
	},
	views: {
		flex: 1,
		flexDirection: "row",
		padding: 3,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	viewBtn: {
		flex: 1,
		minHeight: 32,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 9,
	},
	viewBtnOn: { backgroundColor: colors.surface },
	viewTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	viewTxtOn: { color: colors.ink },

	loose: { paddingHorizontal: 20, gap: 8, marginTop: 4 },
	looseRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		padding: 12,
	},
	looseCenter: { justifyContent: "center", minHeight: 64 },
	looseTxt: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	rowAction: { ...textStyles.footnote, color: colors.accent },
	note: {
		...textStyles.note,
		color: colors.ink2,
		paddingHorizontal: 20,
		paddingTop: 12,
	},

	backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
	pop: {
		position: "absolute",
		right: 16,
		backgroundColor: colors.surface,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: 16,
		width: 216,
		maxHeight: 440,
		shadowColor: "#000",
		shadowOpacity: 0.16,
		shadowRadius: 20,
		shadowOffset: { width: 0, height: 10 },
		elevation: 8,
	},
	popIn: { padding: 6 },
	popHead: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink3,
		paddingHorizontal: 10,
		paddingTop: 10,
		paddingBottom: 2,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		marginTop: 4,
	},
	popRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 10,
		minHeight: 42,
		borderRadius: 10,
	},
	popTxt: { ...textStyles.body, color: colors.ink },
	popTxtOn: { ...textStyles.body, fontWeight: "600", color: colors.accent },
	popCount: { ...textStyles.footnote, color: colors.ink3 },

	bar: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 20,
		paddingTop: 12,
		backgroundColor: colors.glass,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	barTxt: { flex: 1 },
	barCount: { ...textStyles.headline, color: colors.ink },
	barSub: { ...textStyles.footnote, color: colors.ink2 },
	barRemove: { ...textStyles.footnote, fontWeight: "600", color: colors.neg },
	barBtn: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 12,
	},
	barBtnOff: { opacity: 0.35 },
	barBtnTxt: { ...textStyles.headline, color: colors.surface },

	empty: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		paddingBottom: 48,
	},
	emptyDisc: {
		width: 80,
		height: 80,
		borderRadius: 40,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 22,
	},
	fan: { width: 290, height: 230, marginBottom: 18 },
	fanCard: {
		position: "absolute",
		width: 132,
		height: 176,
		borderRadius: 14,
		borderWidth: 3,
		borderColor: colors.surface,
		backgroundColor: colors.surface2,
	},
	fanHeart: {
		position: "absolute",
		left: 172,
		top: 160,
		width: 46,
		height: 46,
		borderRadius: 23,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
		shadowColor: "#000",
		shadowOpacity: 0.18,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 4 },
		elevation: 4,
	},
	emptyTitle: { ...textStyles.title2, color: colors.ink, textAlign: "center" },
	emptySub: {
		...textStyles.body,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 8,
		marginBottom: 28,
		maxWidth: 280,
	},
	emptyBtn: {
		alignSelf: "stretch",
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.cta,
	},
	emptyBtnGhost: { backgroundColor: colors.surface },
	emptyBtnTxt: { ...textStyles.headline, color: colors.surface },
	emptyBtnTxtGhost: { color: colors.accent },
});
