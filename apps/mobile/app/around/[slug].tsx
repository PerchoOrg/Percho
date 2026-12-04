/**
 * `/around/<id-or-slug>` — the full-screen map behind a community card's
 * closing page (phase663). The card's map is a still picture because the deck
 * pages sideways; here the map pans and zooms, and zooming in brings up
 * Apple's own streets and places under our numbered ones (owner 2026-12-04:
 * 「zoomin之后还基本的apple map信息和其他没有选择的poi」).
 *
 * Top: the map. Bottom: the same places as a numbered list. A row or a pin
 * selects its place; a selected row flies the map to it.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import type MapView from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AroundMap } from "../../components/community/AroundPage";
import { useCommunityAround } from "../../hooks/use-community-around";
import { numberedPlaces } from "../../lib/community/around";
import { colors, fonts } from "../../theme/tokens";

/** How close a selected row flies the map: a few streets either side. */
const FOCUS_DELTA = 0.012;

export default function AroundScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	const insets = useSafeAreaInsets();
	const around = useCommunityAround(slug ?? "", !!slug);
	const map = useRef<MapView>(null);
	const [selected, setSelected] = useState<string | null>(null);
	const places = around ? numberedPlaces(around) : [];

	const focus = (id: string) => {
		setSelected(id);
		const p = places.find((x) => x.id === id);
		if (p) {
			map.current?.animateToRegion(
				{
					latitude: p.lat,
					longitude: p.lng,
					latitudeDelta: FOCUS_DELTA,
					longitudeDelta: FOCUS_DELTA,
				},
				350,
			);
		}
	};

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
			<Text style={styles.back} onPress={() => router.back()}>
				‹ Back
			</Text>
			<Text style={styles.title} numberOfLines={1}>
				{around ? `Around ${around.community.name}` : "Around"}
			</Text>
			<View style={styles.map}>
				{around ? (
					<AroundMap
						around={around}
						selected={selected}
						onSelect={setSelected}
						mapRef={map}
					/>
				) : (
					<Text style={styles.loading}>Loading…</Text>
				)}
			</View>
			<ScrollView
				style={styles.list}
				contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
			>
				{places.map((p) => (
					<Pressable
						key={p.id}
						onPress={() => focus(p.id)}
						style={[styles.row, p.id === selected && styles.rowOn]}
					>
						<View style={styles.num}>
							<Text style={styles.numText}>{p.n}</Text>
						</View>
						<Image
							source={{ uri: p.photoUrl }}
							style={styles.thumb}
							resizeMode="cover"
						/>
						<View style={styles.rowText}>
							<Text style={styles.name} numberOfLines={1}>
								{p.name}
							</Text>
							<Text style={styles.meta} numberOfLines={1}>
								{p.kind} · {p.distance}
							</Text>
							{!!p.alsoHere?.length && (
								<Text style={styles.meta} numberOfLines={2}>
									Also here: {p.alsoHere.join(", ")}
								</Text>
							)}
						</View>
					</Pressable>
				))}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	back: {
		fontFamily: fonts.ui,
		fontSize: 17,
		color: colors.accent,
		paddingHorizontal: 20,
		paddingVertical: 6,
	},
	title: {
		fontFamily: fonts.display,
		fontSize: 26,
		fontWeight: "700",
		color: colors.ink,
		paddingHorizontal: 20,
		marginBottom: 10,
	},
	map: {
		height: "52%",
		backgroundColor: colors.surface2,
		justifyContent: "center",
		alignItems: "center",
	},
	loading: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink2 },
	list: {
		flex: 1,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 20,
		paddingVertical: 8,
	},
	rowOn: { backgroundColor: colors.surface2 },
	num: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	numText: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "700",
		color: colors.bg,
	},
	thumb: {
		width: 52,
		height: 40,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	rowText: { flex: 1 },
	name: {
		fontFamily: fonts.ui,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
	},
	meta: {
		fontFamily: fonts.ui,
		fontSize: 13,
		color: colors.ink2,
		marginTop: 1,
	},
});
