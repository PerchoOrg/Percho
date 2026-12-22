/**
 * `/around/<id-or-slug>` — the full-screen map behind a community card's
 * closing page (phase663). The card's map is a still picture because the deck
 * pages sideways; here the map pans and zooms, and zooming in brings up
 * Apple's own streets and places under ours (owner 2026-12-04:
 * 「zoomin之后还基本的apple map信息和其他没有选择的poi」).
 *
 * The whole screen is the map (phase678: 「点击地点跳转到地图不是列表」). A place
 * tapped on the card arrives as `?place=`: the map opens on it and its card
 * floats at the bottom. Tapping another photo on the map picks that one.
 *
 * A city's map too (phase714): `?scope=city` reads the city's places and its
 * limits; the switch at the top right turns to the metro round it (phase717),
 * and the map opens on `?level=`, or on the city when a place was tapped.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../components/Text";
import {
	AroundMap,
	LevelSwitch,
	PlaceCard,
} from "../../components/community/AroundPage";
import { BackDisc } from "../../components/page-bar/PageBar";
import { useCommunityAround } from "../../hooks/use-community-around";
import {
	type AroundLevel,
	mapPlaces,
	regionFrame,
} from "../../lib/community/around";
import { PAGE_BAR_ROW, PAGE_BAR_TOP_GAP } from "../../lib/page-bar";
import { colors, fonts } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function AroundScreen() {
	const { slug, place, scope, level } = useLocalSearchParams<{
		slug: string;
		place?: string;
		scope?: string;
		level?: string;
	}>();
	const insets = useSafeAreaInsets();
	const around = useCommunityAround(
		slug ?? "",
		!!slug,
		scope === "city" ? "city" : "community",
	);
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

	return (
		<View style={styles.screen}>
			{around ? (
				<AroundMap
					around={around}
					selected={selected}
					onSelect={setSelected}
					// The Region view is not on a place.
					focus={twoViews && at === "region" ? null : openOn}
					level={at}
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
			{around && twoViews && (
				<View style={[styles.levels, { top: insets.top + PAGE_BAR_TOP_GAP }]}>
					<LevelSwitch level={at} onPick={setAt} />
				</View>
			)}
			{picked && around && (
				<View style={[styles.card, { bottom: insets.bottom + 16 }]}>
					<PlaceCard
						place={picked}
						from={around.scope === "city" ? null : around.community.name}
					/>
				</View>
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
	card: { position: "absolute", left: 16, right: 16 },
});
