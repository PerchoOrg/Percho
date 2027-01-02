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
 * Three controls, all his ask:
 *   · FILTER — Everything / Homes / Communities / Cities. Deliberately a
 *     popover, not the segment chips deleted in phase187: those
 *     were a permanent bar that ate a row and forced you into one segment,
 *     this costs nothing until opened and defaults to Everything. It sits
 *     beside Compare, right of the title, the same button (phase1091; owner,
 *     2026-12-21: 「saved页面 compare和filter能放在一排一致吗」, and of the two
 *     ways drawn on `/demos/search-saved-v1`, 「saved听你的」 — both in the
 *     title's row). From phase927 it had a row of its own under the title
 *     (「右上角只留一个compare 另外一个filtering感觉可以移到下面」), a taller
 *     button than Compare; he was told this takes that back. The kind alone
 *     since phase1600 (owner, 2026-12-31: 「收藏里的filtering去掉在哪里的选项
 *     太多了」): the cities were a second list under it, one row each.
 *   · SORT (phase1600; 「同时能不能增加一个排序的功能」) — as saved, by price
 *     either way, or by city, which puts a city's saves together
 *     (`lib/saved/sort.ts`). The same button and the same popover.
 *   · SIZE (phase1624; owner, 2026-12-31: 「要用那种横屏那种 一行只有一个卡片
 *     的那种形式」) — Search's own button and Search's own choice, kept once
 *     for both (`state/finder.ts`): two across, or one wide photograph a row.
 *   · COMPARE (the button read "Select" until phase387; owner: "不要用select
 *     要说compare" — it names what the mode is for) — turns cards (and area headers) into checkboxes, up to
 *     five (three metro areas). The FIRST pick sets the kind and the rest dim:
 *     communities, cities and metro areas (phase1553) are each compared among
 *     themselves (`lib/saved/pick.ts`). A home is dimmed from the start, as
 *     homes are not compared (phase1681), and so is a saved city with no page
 *     of its own: cities are compared by their pages, and the
 *     county table that took the rest went with the county page in phase1083.
 *
 * Removal is the heart on each tile (phase1083; owner, 2026-12-20: 「全部按照
 * 推荐的做」, on `/demos/app-subtraction-v1`). From phase272 it lived in the
 * Compare mode — pick, then a red "Remove" in the bar — which hid the one
 * thing a shortlist is pruned with two taps down, and the You tab's "places
 * you liked" list was the other place to do it. The heart is the card's own
 * (`state/verdict.ts`): off, the place leaves Saved and its like is undone.
 * The tile stays where it is, faded, until the tab is left, so a mistaken
 * tap is put back with a second one (`lib/saved/lifted.ts`).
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
 * ways to lay the same shortlist out, switched under the title and
 * remembered: Towns (the shelves), Grid (photographs) and List
 * (rows). Towns became the Filter's "Where" in phase961 (owner: 「city可以放
 * 到filter里」), and Sort's "City" in phase1600.
 * Grid and List are flat — a saved area is a tile of its own — and write a
 * save in the same words (phase961, 「saved list 和grid保持文字一致格式」). A fourth, Map, was taken out in phase502:
 * its map-over-a-rail-of-cards is the Search map's own preview now
 * (`components/search/MapRail.tsx`, phase503). List was taken out in
 * phase1083 (owner, 2026-12-20: 「好」 — it said the grid's words again beside
 * a smaller photograph): the shortlist is the grid. The row under the
 * title, which held the Filter alone after that, went in phase1091.
 *
 * Rows come from `state/saved-rows.ts` (phase465): what each save resolved to
 * is kept on the device and fetched as soon as the saved list is known, so the
 * tab opens drawn; a kept row is fetched again each launch.
 */
import {
	COMMUNITY_COMPARE_MAX,
	COMMUNITY_COMPARE_MIN,
} from "@percho/shared/community-compare";
import type { Area } from "@percho/shared/lenses";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { Text } from "../../components/Text";
import { RedlineIcon } from "../../components/cards/redline/RedlineChrome";
import { PhoneSaves } from "../../components/saved/PhoneSaves";
import { SavedGrid } from "../../components/saved/SavedViews";
import { TileSizeButton } from "../../components/search/TileSizeButton";
import { useAreas } from "../../hooks/use-areas";
import { askPlaceCard, useFeedPool } from "../../hooks/use-feed-pool";
import { useHomesOn } from "../../hooks/use-test-homes";
import { coverCardUrl } from "../../lib/api/base";
import { areasByKey } from "../../lib/areas/areas-dto";
import { countyKeyForPoint } from "../../lib/areas/locate";
import { useBackKey } from "../../lib/back-key";
import type { GeoUnit } from "../../lib/feed/geo-unit";
import { isMetroArea, unitHref, unitInPool } from "../../lib/feed/metro-area";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { cityLines } from "../../lib/place/lines";
import { openPlace } from "../../lib/place/open-card";
import { type Lifted, lift, withLifted } from "../../lib/saved/lifted";
import {
	BOUNDS,
	PICK_KINDS,
	compareRoute,
	pickKindOf,
} from "../../lib/saved/pick";
import { areaUnitId } from "../../lib/saved/rows";
import {
	type SavedTile,
	type ShelfEntry,
	buildShelves,
	buildTiles,
} from "../../lib/saved/shelves";
import { SORTS, type SavedSort, sortSaves } from "../../lib/saved/sort";
import { useAuthStore } from "../../state/auth";
import { useFinderStore } from "../../state/finder";
import { useFunnelStore } from "../../state/funnel";
import { usePhonePicks } from "../../state/phone-picks";
import { useSavedStore } from "../../state/saved";
import {
	type SavedRow,
	keepArea,
	refreshSavedRows,
	useSavedRowsStore,
} from "../../state/saved-rows";
import { clearLike, toggleLike } from "../../state/verdict";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The saved places already asked the server for. */
const askedFor = new Set<string>();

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

/** What the title's row keeps from its buttons: its edges, the gap, a title still read. */
const BESIDE_BTNS = 20 + 64 + 8 + 20;

export default function SavedTab() {
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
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
	/**
	 * The saves whose heart came off on this visit, as they were drawn
	 * (`lib/saved/lifted.ts`): their tiles stay until the tab is left.
	 */
	const [lifted, setLifted] = useState<readonly Lifted<ShelfEntry>[]>([]);
	useFocusEffect(useCallback(() => () => setLifted([]), []));
	// The last heart taken off leaves its tile on the page, not the empty state.
	const emptyShown =
		hydrated &&
		((items.length === 0 && lifted.length === 0) ||
			(authHydrated && !signedIn));

	// Liked on an agent's list with no account (phase1643): on this phone until
	// there is one, and until that one has them. `heartsOff`: taken off on this
	// visit, their tiles there until the tab is left.
	const phoneLists = usePhonePicks((s) => s.lists);
	const [heartsOff, setHeartsOff] = useState<ReadonlySet<string>>(new Set());
	useFocusEffect(useCallback(() => () => setHeartsOff(new Set()), []));
	const phoneSaves = phoneLists.filter((l) =>
		l.places.some((p) => p.liked || heartsOff.has(p.id)),
	);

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
	const [sort, setSort] = useState<SavedSort>("saved");
	const tileSize = useFinderStore((s) => s.tiles);
	const setTileSize = useFinderStore((s) => s.setTiles);
	/** Which button's popover is open. */
	const [pop, setPop] = useState<"filter" | "sort" | null>(null);
	useBackKey(pop !== null, () => setPop(null));
	/** Where the title's row ends on screen — a popover opens under it. */
	const [popTop, setPopTop] = useState(0);
	const [selecting, setSelecting] = useState(false);
	const [picked, setPicked] = useState<string[]>([]);

	/**
	 * The saved cities and metro areas with no film (phase1554): the pool does
	 * not hold them, so each is asked for once, and kept after that as any
	 * other is.
	 */
	const [asked, setAsked] = useState<Readonly<Record<string, GeoUnit>>>({});
	const unitOf = useCallback(
		(unitId: string) => unitInPool(pool, unitId) ?? asked[unitId],
		[pool, asked],
	);
	useEffect(() => {
		if (pool.geoUnits.length === 0) return;
		for (const item of items) {
			if (item.kind !== "area" || keptAreas[item.id]) continue;
			const id = areaUnitId(item.id);
			const [kind, slug] = id.split(":");
			if (!slug || (kind !== "city" && kind !== "area")) continue;
			if (unitInPool(pool, id) || askedFor.has(id)) continue;
			askedFor.add(id);
			void askPlaceCard({ kind, slug }).then((card) => {
				if (card?.kind !== "area") {
					// Not said: asked again when the tab next has reason to.
					askedFor.delete(id);
					return;
				}
				setAsked((had) => ({ ...had, [id]: card.unit }));
			});
		}
	}, [items, keptAreas, pool]);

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
			const geo = unitOf(unitId);
			// A metro area is in no one county: its name and its state.
			if (geo && isMetroArea(geo)) return `${geo.name}, ${geo.state}`;
			const place = geo?.glance?.place;
			if (place) return [place.lead, place.rest].filter(Boolean).join(" · ");
			const county = countyOf(unitId)?.name;
			const city = geo ? `${geo.name}, ${geo.state}` : undefined;
			const line = [city, county && `${county} County`].filter(Boolean);
			return line.length > 0 ? line.join(" · ") : undefined;
		},
		[unitOf, countyOf],
	);

	// The rows are fetched as soon as the saved list is known; opening the tab
	// only refreshes the ones that have gone old.
	useEffect(refreshSavedRows, []);

	/** Every save, flattened to what the shelf builder needs. */
	const savedEntries = useMemo((): ShelfEntry[] => {
		return items.map((item): ShelfEntry => {
			if (item.kind === "area") {
				const unit = areaUnitId(item.id);
				// A city's unit, or a metro area's (phase1461).
				const geo = unitOf(unit);
				const placeLine = placeLineFor(unit);
				// The pool has not answered yet: what this area was last time.
				const kept = keptAreas[item.id];
				if (!geo && kept) return kept;
				const href = unitHref(geo);
				if (geo && isMetroArea(geo)) {
					// Its tile is a city's, over its state alone.
					return {
						id: item.id,
						kind: "area",
						place: geo.name,
						center: geo.centroid,
						lines: {
							...cityLines({
								name: geo.name,
								...(geo.glance ? { glance: geo.glance } : {}),
							}),
							where: geo.state,
						},
						...(placeLine ? { placeLine } : {}),
						...(geo.heroUrl ? { thumbUrl: geo.heroUrl } : {}),
						...(href ? { href } : {}),
					};
				}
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
					// The flat views draw an area as a tile: its photo, its page.
					...(geo?.heroUrl ? { thumbUrl: geo.heroUrl } : {}),
					...(href ? { href } : {}),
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
	}, [items, rows, keptAreas, unitOf, countyOf, placeLineFor]);

	useEffect(() => {
		for (const e of savedEntries) {
			if (e.kind === "area" && e.place) keepArea(e);
		}
	}, [savedEntries]);

	/** What the tab draws: the saves, and those just lifted where they stood. */
	const entries = useMemo(
		() => withLifted(savedEntries, lifted),
		[savedEntries, lifted],
	);
	/** The lifted saves whose heart is still off. */
	const unsaved = useMemo(() => {
		const saved = new Set(allItems.map((i) => i.id));
		return new Set(
			lifted.map((l) => l.entry.id).filter((id) => !saved.has(id)),
		);
	}, [lifted, allItems]);

	const shownEntries = useMemo(
		() =>
			sortSaves(
				entries.filter((e) => filter === "all" || e.kind === filter),
				sort,
			),
		[entries, filter, sort],
	);
	const { shelves, unplaced } = useMemo(
		() => buildShelves(shownEntries),
		[shownEntries],
	);
	/** The same saves, flat — what the grid and the list draw. */
	const tiles = useMemo(() => buildTiles(shownEntries), [shownEntries]);

	/** The saves picked, in the order they were picked. */
	const picks = useMemo(
		() => picked.flatMap((id) => entries.find((e) => e.id === id) ?? []),
		[picked, entries],
	);
	/** The kind the first pick locked us into, if anything is picked. */
	const lockedKind = picks[0] ? pickKindOf(picks[0]) : null;
	/**
	 * The saves a tap cannot pick: a home, a city with no page of its own, and,
	 * once one is picked, every save of another kind.
	 */
	const unpickable = useMemo(
		() =>
			new Set(
				entries
					.filter((e) => {
						const kind = pickKindOf(e);
						return !kind || (lockedKind !== null && kind !== lockedKind);
					})
					.map((e) => e.id),
			),
		[entries, lockedKind],
	);

	const closeSelect = () => {
		setSelecting(false);
		setPicked([]);
	};

	const togglePick = (tile: SavedTile) => {
		const kind = pickKindOf(tile);
		if (!kind || unpickable.has(tile.id)) return;
		setPicked((p) => {
			if (p.includes(tile.id)) return p.filter((x) => x !== tile.id);
			return p.length < BOUNDS[kind].max ? [...p, tile.id] : p;
		});
	};

	const canCompare =
		lockedKind !== null && picks.length >= BOUNDS[lockedKind].min;

	/**
	 * How many towns the current picks span.
	 *
	 * Grouping by place made the tab legible and, owner: "Allow cross city
	 * comparison", also made it look like a fence — the only visible compare
	 * affordance was each shelf's own. Nothing ever stopped a cross-town pick;
	 * it just was not said. So the bar says it, before you pick and after.
	 */
	const pickedTowns = useMemo(() => {
		const towns = picks
			.map((e) => e.place)
			.filter((p): p is string => p !== undefined);
		return new Set(towns).size;
	}, [picks]);

	const openCompare = () => {
		if (!lockedKind || !canCompare) return;
		router.push(compareRoute(lockedKind, picks) as never);
		closeSelect();
	};

	/**
	 * A tile: a pick while selecting; otherwise a home's page, or a place's
	 * card in a deck of the places on the tab (phase1469).
	 */
	const pressTile = (t: SavedTile) => {
		if (selecting) return togglePick(t);
		if (t.href && t.kind === "listing") return router.push(t.href as never);
		if (t.href) {
			void openPlace(
				tiles.flatMap((x) => x.href ?? []),
				t.href,
				"saved",
			);
			return;
		}
		// An area with no page of its own opens on the Search map, as its shelf
		// header does.
		if (t.kind === "area") {
			router.navigate({
				pathname: "/(tabs)/search",
				params: { focus: areaUnitId(t.id) },
			});
		}
	};
	/**
	 * A tile's heart — the card's own (`state/verdict.ts`). Off: the place
	 * leaves Saved, its like is undone, and the tile is held where it stands.
	 * On again, for a tile held with its heart off: saved and liked as before.
	 */
	const pressHeart = (t: SavedTile) => {
		if (unsaved.has(t.id)) {
			toggleLike({
				id: t.id,
				kind: t.kind,
				title: t.lines.name,
				subtitle: t.lines.where,
				...(t.thumbUrl ? { thumbUrl: t.thumbUrl } : {}),
				...(t.kind === "area" ? { geoUnitId: areaUnitId(t.id) } : {}),
			});
			return;
		}
		setLifted((held) => lift(held, entries, t.id));
		clearLike(t.id, t.kind);
	};
	const flat = {
		size: tileSize,
		tiles,
		selecting,
		picked,
		unsaved,
		unpickable,
		onPress: pressTile,
		onHeart: pressHeart,
	};
	const fmlsShown = tiles.some((t) => t.mlsNumber);

	if (emptyShown && phoneSaves.length > 0) {
		return (
			<View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
				<View style={styles.hdr}>
					<Text style={styles.title}>Saved</Text>
				</View>
				<PhoneSaves
					lists={phoneSaves}
					off={heartsOff}
					onOff={(id) => setHeartsOff((had) => new Set(had).add(id))}
					signedIn={signedIn}
				/>
			</View>
		);
	}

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
									resizeMethod="resize"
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
	// total instead would offer the mode to a buyer holding one city and one
	// neighbourhood, where the kind-lock makes every second tap illegal — a
	// mode you can enter but cannot finish. A home, and a city with no page, is
	// no half of a pair, for the same reason. Nor is the mode offered while
	// homes alone are on screen.
	const canSelect =
		filter !== "listing" &&
		PICK_KINDS.some(
			(k) =>
				savedEntries.filter((e) => pickKindOf(e) === k).length >= BOUNDS[k].min,
		);
	const headButton = (
		opens: "filter" | "sort",
		word: string,
		on: boolean,
		label: string,
	) => (
		<Pressable
			style={[
				styles.iconBtn,
				opens === "filter" && styles.filterBtn,
				on && styles.iconBtnOn,
			]}
			onPress={() => setPop(pop === opens ? null : opens)}
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ expanded: pop === opens }}
		>
			<Text style={[styles.iconTxt, on && styles.iconTxtOn]} numberOfLines={1}>
				{word}
			</Text>
		</Pressable>
	);
	const popRow = (
		key: string,
		label: string,
		on: boolean,
		choose: () => void,
		count?: number,
	) => (
		<Pressable
			key={key}
			style={styles.popRow}
			onPress={() => {
				choose();
				setPop(null);
			}}
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
		>
			<Text style={[styles.popTxt, on && styles.popTxtOn]}>{label}</Text>
			<Text style={on ? styles.popTxtOn : styles.popCount}>
				{on ? "✓" : count}
			</Text>
		</Pressable>
	);
	const bounds = lockedKind ? BOUNDS[lockedKind] : null;
	// Cities are not "across cities", nor are metro areas.
	const inTowns = lockedKind === "community";

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
			<View
				style={[styles.hdr, styles.hdrOverGrid]}
				onLayout={(e) =>
					setPopTop(e.nativeEvent.layout.y + e.nativeEvent.layout.height)
				}
			>
				{/* Smaller where the word is long and the buttons beside it too
				    ("Guardado · Filtro · Comparar"). */}
				<Text
					style={[styles.title, styles.titleByBtns]}
					numberOfLines={1}
					adjustsFontSizeToFit
				>
					Saved
				</Text>
				<View style={[styles.hdrBtns, { maxWidth: width - BESIDE_BTNS }]}>
					{/* What the shortlist shows, and in what order. Words, not glyphs:
					    a word is its own label. Filter says what it is narrowed to; the
					    order can be read off the tiles, and three buttons beside the
					    title have no room for its words. */}
					{headButton(
						"filter",
						filter === "all" ? "Filter" : FILTER_LABEL[filter],
						filter !== "all",
						"Filter saved items",
					)}
					{headButton("sort", "Sort", sort !== "saved", "Sort saved items")}
					{(canSelect || selecting) && (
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
					<TileSizeButton
						tiles={tileSize}
						style={styles.sizeBtn}
						onPress={() => setTileSize(tileSize === "small" ? "big" : "small")}
					/>
				</View>
			</View>

			<ScrollView
				style={styles.list}
				contentContainerStyle={{
					paddingBottom: insets.bottom + (selecting ? 108 : 24),
				}}
			>
				<SavedGrid {...flat} />

				{/* Only once nothing is still in flight — on a cold open every row
				    is loading and every shelf is empty, and saying "nothing saved"
				    over a column of spinners would be a lie that corrects itself. */}
				{shelves.length === 0 && unplaced.length === 0 && (
					<Text style={styles.note}>
						{`Nothing saved under ${FILTER_LABEL[filter].toLowerCase()} yet.`}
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
								onRetry={refreshSavedRows}
								onRemove={() => toggle(e.id, e.kind)}
							/>
						))}
					</View>
				)}

				{/* IDX rule 13.7(e)i — under any list that shows an FMLS home. */}
				{fmlsShown && <FmlsDisclosure variant="results" style={styles.fmls} />}
			</ScrollView>

			{pop && (
				<>
					<Pressable
						style={styles.backdrop}
						onPress={() => setPop(null)}
						accessibilityRole="button"
						accessibilityLabel="Close"
					/>
					<View style={[styles.pop, { top: popTop + 6 }]}>
						{pop === "filter"
							? FILTERS.map((f) =>
									popRow(
										f,
										FILTER_LABEL[f],
										filter === f,
										() => setFilter(f),
										f === "all"
											? items.length
											: items.filter((i) => i.kind === f).length,
									),
								)
							: SORTS.map((o) =>
									popRow(o.value, o.label, sort === o.value, () =>
										setSort(o.value),
									),
								)}
					</View>
				</>
			)}

			{selecting && (
				<View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
					<View style={styles.barTxt}>
						<Text style={styles.barCount}>
							{picked.length === 0
								? `Pick ${COMMUNITY_COMPARE_MIN}–${COMMUNITY_COMPARE_MAX}`
								: `${picked.length} of ${bounds?.max ?? COMMUNITY_COMPARE_MAX} selected`}
						</Text>
						<Text style={styles.barSub} numberOfLines={2}>
							{bounds
								? `Comparing ${bounds.noun}${inTowns && pickedTowns > 1 ? ` across ${pickedTowns} cities` : ""}`
								: "Tap what you’re torn between — different cities are fine"}
						</Text>
					</View>
					<Pressable
						style={[styles.barBtn, !canCompare && styles.barBtnOff]}
						disabled={!canCompare}
						onPress={openCompare}
						accessibilityRole="button"
					>
						<Text style={styles.barBtnTxt}>Compare</Text>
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
	/** The title gives way first, then Filter: a button's word is read whole. */
	titleByBtns: { flexShrink: 1 },
	/** The gap the Filter's own row left over the grid. */
	hdrOverGrid: { marginBottom: 14 },
	hdrBtns: {
		flexDirection: "row",
		gap: 6,
		paddingBottom: 3,
		marginLeft: 8,
	},
	iconBtn: {
		minHeight: 34,
		justifyContent: "center",
		paddingHorizontal: 9,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.surface,
	},
	/** Search's disc, drawn as the buttons beside it. */
	sizeBtn: {
		marginRight: 0,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.border,
	},
	/** "Communities" is long: it gives way, not Sort and Compare. */
	filterBtn: { flexShrink: 1 },
	iconBtnOn: { backgroundColor: colors.cta, borderColor: colors.cta },
	iconTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	iconTxtOn: { color: colors.surface },
	list: { flex: 1 },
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
		padding: 6,
		shadowColor: "#000",
		shadowOpacity: 0.16,
		shadowRadius: 20,
		shadowOffset: { width: 0, height: 10 },
		elevation: 8,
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
