/**
 * AroundPage — the page a community card shows when its film reaches the name
 * card (phase663). The card already says the name, so those last seconds go to
 * the places around the community that the film did not show.
 *
 * Owner 2026-12-04: picked design C of `/demos/nearby-ending-v2` — a row of
 * photos per kind, and a map where our places are numbered — and asked that
 * zooming in still show Apple's own streets and places. The deck pages
 * sideways, so nothing on this page scrolls or pans: each row shows its three
 * nearest, and the map here is a still picture. A tap on it opens
 * `/around/<slug>`, a full-screen map that does pan and zoom.
 *
 * Every control arms a target in `tapSlot` and the FEED acts on it
 * (`state/around.ts`), as every control on a deck card does.
 */
import type { Ref } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import {
	type Around,
	aroundRegion,
	numberedPlaces,
} from "../../lib/community/around";
import {
	AROUND_MAP_TAP_TARGET,
	AROUND_OPEN_TAP_TARGET,
	AROUND_PAGE_TAP_TARGET,
	AROUND_PHOTOS_TAP_TARGET,
	AROUND_REPLAY_TAP_TARGET,
} from "../../lib/gesture/tap-slot";
import type { AroundMode } from "../../state/around";
import { colors, fonts } from "../../theme/tokens";

/** Kinds the card has room for; the full-screen map lists them all. */
const ROWS = 4;
/** A row holds three; these fill a short row's empty places. */
const GAP_KEYS = ["gap-0", "gap-1", "gap-2"];

export function AroundPage({
	around,
	name,
	mode,
	arm,
}: {
	around: Around;
	name: string;
	mode: AroundMode;
	/** `(target) => onTouchStart handler` — the card's own `arm`. */
	arm: (target: string) => () => void;
}) {
	const places = numberedPlaces(around);
	return (
		<View style={styles.page} onTouchStart={arm(AROUND_PAGE_TAP_TARGET)}>
			<View style={styles.head}>
				<View style={styles.titleRow}>
					<View style={styles.titleCol}>
						<Text style={styles.eyebrow}>Also around</Text>
						<Text style={styles.title} numberOfLines={1}>
							{name}
						</Text>
					</View>
					<View onTouchStart={arm(AROUND_REPLAY_TAP_TARGET)} hitSlop={8}>
						<Text style={styles.replay}>Watch again</Text>
					</View>
				</View>
				<Text style={styles.sub}>
					{places.length} more {places.length === 1 ? "place" : "places"} nearby
				</Text>
				<View style={styles.seg}>
					{(["photos", "map"] as const).map((m) => (
						<View
							key={m}
							style={[styles.segItem, mode === m && styles.segOn]}
							onTouchStart={arm(
								m === "photos"
									? AROUND_PHOTOS_TAP_TARGET
									: AROUND_MAP_TAP_TARGET,
							)}
						>
							<Text style={[styles.segText, mode === m && styles.segTextOn]}>
								{m === "photos" ? "Photos" : "Map"}
							</Text>
						</View>
					))}
				</View>
			</View>

			{mode === "photos" ? (
				<View style={styles.body}>
					{around.kinds.slice(0, ROWS).map((kind) => (
						<View key={kind.key} style={styles.kind}>
							<Text style={styles.kindLabel}>{kind.label}</Text>
							<View style={styles.row}>
								{kind.places.map((p) => (
									<View key={p.id} style={styles.tile}>
										<Image
											source={{ uri: p.photoUrl }}
											style={styles.photo}
											resizeMode="cover"
										/>
										<Text style={styles.placeName} numberOfLines={1}>
											{p.name}
										</Text>
										<Text style={styles.distance}>{p.distance}</Text>
									</View>
								))}
								{/* Keep a short row's tiles the size of a full one's. */}
								{GAP_KEYS.slice(kind.places.length).map((k) => (
									<View key={k} style={styles.tile} />
								))}
							</View>
						</View>
					))}
				</View>
			) : (
				<View style={styles.body}>
					<View
						style={styles.mapFrame}
						onTouchStart={arm(AROUND_OPEN_TAP_TARGET)}
					>
						<View style={StyleSheet.absoluteFill} pointerEvents="none">
							<AroundMap around={around} still />
						</View>
						<View style={styles.mapHint} pointerEvents="none">
							<Text style={styles.mapHintText}>Tap to open the map</Text>
						</View>
					</View>
					<View style={styles.list}>
						{places.slice(0, 5).map((p) => (
							<View key={p.id} style={styles.listRow}>
								<View style={styles.num}>
									<Text style={styles.numText}>{p.n}</Text>
								</View>
								<Text style={styles.listName} numberOfLines={1}>
									{p.name}
								</Text>
								<Text style={styles.distance}>{p.distance}</Text>
							</View>
						))}
					</View>
				</View>
			)}
		</View>
	);
}

/**
 * The map both this page and `/around/<slug>` draw: Apple's muted map with its
 * own places left on (they appear as you zoom in — owner 2026-12-04), our
 * places numbered over them in the one green, the community a black diamond.
 */
export function AroundMap({
	around,
	still = false,
	selected,
	onSelect,
	mapRef,
}: {
	around: Around;
	still?: boolean;
	selected?: string | null;
	onSelect?: (id: string) => void;
	mapRef?: Ref<MapView>;
}) {
	const region = aroundRegion(around);
	if (!region) return null;
	const { lat, lng } = around.community;
	return (
		<MapView
			ref={mapRef}
			style={StyleSheet.absoluteFill}
			mapType="mutedStandard"
			showsPointsOfInterests
			showsCompass={false}
			initialRegion={region}
			scrollEnabled={!still}
			zoomEnabled={!still}
			rotateEnabled={false}
			pitchEnabled={false}
		>
			{lat !== undefined && lng !== undefined && (
				<Marker
					coordinate={{ latitude: lat, longitude: lng }}
					anchor={{ x: 0.5, y: 0.5 }}
				>
					<View style={styles.home} />
				</Marker>
			)}
			{numberedPlaces(around).map((p) => (
				<Marker
					key={p.id}
					coordinate={{ latitude: p.lat, longitude: p.lng }}
					anchor={{ x: 0.5, y: 0.5 }}
					onPress={onSelect ? () => onSelect(p.id) : undefined}
					zIndex={p.id === selected ? 2 : 1}
				>
					<View style={[styles.pin, p.id === selected && styles.pinOn]}>
						<Text
							style={[styles.pinText, p.id === selected && styles.pinTextOn]}
						>
							{p.n}
						</Text>
					</View>
				</Marker>
			))}
		</MapView>
	);
}

const styles = StyleSheet.create({
	page: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		backgroundColor: colors.bg,
		zIndex: 20,
	},
	head: { paddingTop: 20, paddingHorizontal: 20 },
	titleRow: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
	titleCol: { flex: 1 },
	eyebrow: { fontFamily: fonts.ui, fontSize: 13, color: colors.ink3 },
	title: {
		fontFamily: fonts.display,
		fontSize: 26,
		fontWeight: "700",
		color: colors.ink,
	},
	replay: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.accent,
		paddingBottom: 4,
	},
	sub: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink2, marginTop: 2 },
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 3,
		marginTop: 12,
	},
	segItem: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 7,
		borderRadius: 8,
	},
	segOn: {
		backgroundColor: colors.bg,
		shadowColor: colors.ink,
		shadowOpacity: 0.12,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	segText: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.ink2,
	},
	segTextOn: { color: colors.accent },
	body: { flex: 1, paddingTop: 10 },
	kind: { paddingHorizontal: 20, marginBottom: 10 },
	kindLabel: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "600",
		color: colors.ink3,
		letterSpacing: 0.6,
		textTransform: "uppercase",
		marginBottom: 6,
	},
	row: { flexDirection: "row", gap: 8 },
	tile: { flex: 1 },
	photo: {
		width: "100%",
		aspectRatio: 4 / 3,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	placeName: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 4,
	},
	distance: { fontFamily: fonts.ui, fontSize: 12, color: colors.ink2 },
	mapFrame: {
		flex: 1,
		marginHorizontal: 20,
		borderRadius: 14,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	mapHint: {
		position: "absolute",
		left: 10,
		bottom: 10,
		backgroundColor: colors.bg,
		borderRadius: 999,
		paddingHorizontal: 10,
		paddingVertical: 5,
	},
	mapHintText: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "600",
		color: colors.accent,
	},
	list: { paddingHorizontal: 20, paddingVertical: 10, gap: 6 },
	listRow: { flexDirection: "row", alignItems: "center", gap: 10 },
	listName: { flex: 1, fontFamily: fonts.ui, fontSize: 15, color: colors.ink },
	num: {
		width: 22,
		height: 22,
		borderRadius: 11,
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
	home: {
		width: 14,
		height: 14,
		backgroundColor: colors.ink,
		borderWidth: 3,
		borderColor: colors.bg,
		transform: [{ rotate: "45deg" }],
	},
	pin: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: colors.accent,
		borderWidth: 2,
		borderColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	pinOn: {
		width: 32,
		height: 32,
		borderRadius: 16,
		backgroundColor: colors.bg,
		borderWidth: 4,
		borderColor: colors.accent,
	},
	pinText: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "700",
		color: colors.bg,
	},
	pinTextOn: { color: colors.accent },
});
