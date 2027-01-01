/**
 * `/around/<id-or-slug>` — the full-screen map behind a community card's
 * closing page (phase663). The card's map is a still picture because the deck
 * pages sideways; here the map pans and zooms, and zooming in brings up
 * Apple's own streets and places under ours (owner 2026-12-04:
 * 「zoomin之后还基本的apple map信息和其他没有选择的poi」).
 *
 * The whole screen is the map (phase678: 「点击地点跳转到地图不是列表」). A place
 * tapped on the card arrives as `?place=`: the map opens on it and the
 * community, and its card stands at the foot. Tapping another photo on the map
 * picks that one. phase1341 opened a place over the card's page instead; seen
 * whole, it was taken back (owner 2026-12-27, of `/demos/last-page-v6`: 「点击
 * highlight里的地方 要直接跳转地图上相对community的位置和底部的一句话介绍 点击框框再
 * 出communities near and google direction」).
 *
 * `?card=` is the feed card it was tapped on: what that card has read is drawn
 * at once (`state/around.ts`); a link without it reads the server.
 *
 * A city's map too (phase714): `?scope=city` reads the city's places and its
 * limits; the switch at the top right turns to the metro round it (phase717),
 * and the map opens on `?level=`, or on the city when a place was tapped.
 *
 * The card at the foot opens (phase1338): the communities near the place come
 * up in it, and the map moves to the place with their prices round it. A tap
 * on the map, or a pull down, folds it.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import type MapView from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../components/Text";
import { AroundMap, LevelSwitch } from "../../components/community/AroundPage";
import { PlaceSheet } from "../../components/community/PlaceSheet";
import { BackDisc } from "../../components/page-bar/PageBar";
import { useCommunityAround } from "../../hooks/use-community-around";
import {
	type AroundLevel,
	frameBetween,
	mapPlaces,
	regionFrame,
} from "../../lib/community/around";
import { PAGE_BAR_ROW, PAGE_BAR_TOP_GAP } from "../../lib/page-bar";
import { openPlace } from "../../lib/place/open-card";
import { useAroundStore } from "../../state/around";
import { colors, fonts } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The title under the bar's row. */
const TITLE_H = 40;
/** The shut card at the foot, with a sentence of two lines, and what is under it. */
const CARD_H = 180;
const CARD_GAP = 16;
/** How many of the communities the map makes room for; the rest are in the row. */
const FRAMED = 4;
const MOVE_MS = 350;

export default function AroundScreen() {
	const { slug, place, card, scope, level } = useLocalSearchParams<{
		slug: string;
		place?: string;
		card?: string;
		scope?: string;
		level?: string;
	}>();
	const insets = useSafeAreaInsets();
	const left = useAroundStore((s) => (card ? s.read[card] : undefined));
	const asked = useCommunityAround(
		slug ?? "",
		!!slug && !left,
		scope === "city" ? "city" : "community",
	);
	const around = left ?? asked;
	const [selected, setSelected] = useState<string | null>(place ?? null);
	const places = around ? mapPlaces(around) : [];
	// A city's map: the view asked for; a tapped place is in the city.
	const [at, setAt] = useState<AroundLevel>(
		!place && level === "region" ? "region" : "city",
	);
	const twoViews = !!around && regionFrame(around) !== null;
	// The Region view draws no places, so it has none picked.
	const picked =
		twoViews && at === "region"
			? null
			: (places.find((p) => p.id === selected) ?? null);
	/** Where the map opens: the place tapped on the card, once. */
	const [opening] = useState(place ?? null);
	const openOn = places.find((p) => p.id === opening) ?? null;

	const { width, height } = useWindowDimensions();
	const map = useRef<MapView>(null);
	const [open, setOpen] = useState(false);
	/** The open card's height, once it is laid out; 0 while it is shut. */
	const [openH, setOpenH] = useState(0);
	const near = open ? picked?.near : undefined;
	const top = insets.top + PAGE_BAR_TOP_GAP + PAGE_BAR_ROW + TITLE_H;
	/**
	 * The community and one place together, in what shows of the map between the
	 * title and the shut card. On the place alone it was a dot and "0.7 mi" with
	 * nothing to measure from (owner, phase698: 「是单独的一个点 不够直观 下面的距离
	 * 数据是相对community的」).
	 */
	const beside = (p: { lat: number; lng: number }) => {
		const { lat, lng } = around?.community ?? {};
		return frameBetween(
			lat !== undefined && lng !== undefined ? [{ lat, lng }, p] : [p],
			{
				width,
				height,
				top,
				bottom: height - insets.bottom - CARD_GAP - CARD_H,
			},
		);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: moved once, when the card has opened
	useEffect(() => {
		if (openH === 0 || !picked) return;
		const view = frameBetween(
			[picked, ...(picked.near ?? []).slice(0, FRAMED)],
			{ width, height, top, bottom: height - openH },
		);
		if (view) map.current?.animateToRegion(view, MOVE_MS);
	}, [openH]);
	const fold = () => {
		if (!open || !picked) return;
		setOpen(false);
		setOpenH(0);
		const view = beside(picked);
		if (view) map.current?.animateToRegion(view, MOVE_MS);
	};
	const toCommunity = (to: string) =>
		void openPlace(
			(picked?.near ?? []).map((n) => `/community/${n.slug}`),
			`/community/${to}`,
			"feed",
		);

	return (
		<View style={styles.screen}>
			{around ? (
				<AroundMap
					around={around}
					selected={selected}
					onSelect={setSelected}
					// The Region view is not on a place.
					focus={
						openOn && !(twoViews && at === "region") ? beside(openOn) : null
					}
					level={at}
					mapRef={map}
					{...(near ? { near, onNear: toCommunity, onPress: fold } : {})}
				/>
			) : (
				<Text style={styles.loading}>Loading…</Text>
			)}
			{/* The map is the page: the bar stays glass over it, with the page
			    bar's disc and its title under it (phase915). */}
			<View
				style={[styles.top, { paddingTop: insets.top + PAGE_BAR_TOP_GAP }]}
				pointerEvents="box-none"
			>
				<View style={styles.row} pointerEvents="box-none">
					<BackDisc onPress={() => router.back()} />
				</View>
				<Text style={styles.title} numberOfLines={1} accessibilityRole="header">
					{around ? `Around ${around.community.name}` : "Around"}
				</Text>
			</View>
			{around && twoViews && !open && (
				<View style={[styles.levels, { top: insets.top + PAGE_BAR_TOP_GAP }]}>
					<LevelSwitch level={at} onPick={setAt} />
				</View>
			)}
			{picked && around && (
				<PlaceSheet
					place={picked}
					from={around.scope === "city" ? null : around.community.name}
					open={open}
					onOpen={() => setOpen(true)}
					onClose={fold}
					onOpenHeight={setOpenH}
					onCommunity={toCommunity}
					bottomInset={insets.bottom}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: colors.surface2,
		justifyContent: "center",
	},
	loading: {
		fontFamily: fonts.ui,
		fontSize: 15,
		color: colors.ink2,
		textAlign: "center",
	},
	top: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		paddingHorizontal: 16,
		paddingBottom: 10,
		backgroundColor: colors.glass,
	},
	row: { height: PAGE_BAR_ROW, flexDirection: "row", alignItems: "center" },
	/** The tab roots' heading, 20 in from the screen's edge. */
	title: { ...textStyles.title1, color: colors.ink, paddingHorizontal: 4 },
	/** On the bar's row, at its right end. */
	levels: {
		position: "absolute",
		right: 16,
		height: PAGE_BAR_ROW,
		justifyContent: "center",
	},
});
