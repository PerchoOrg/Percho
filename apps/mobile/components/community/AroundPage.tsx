/**
 * AroundPage — the page a community card shows when its film reaches the name
 * card (phase663). The card already says the name, so those last seconds go to
 * the places around the community that the film did not show.
 *
 * Owner 2026-12-04: picked design C of `/demos/nearby-ending-v2` — a row of
 * photos per kind, and a map where our places are numbered — and asked that
 * zooming in still show Apple's own streets and places.
 *
 * phase669, on his phone: 「最后一页名字还在 要删除 这一页已经不像是卡片了 不能点击
 * map 因为不能滑动内容不够多」. So: no name (the card shows it); the film's own
 * poster, blurred and darkened, behind white type, so it still reads as the
 * card; and the page scrolls UP AND DOWN — the deck's pan gives way to a
 * vertical drag (`failOffsetY`), so every kind and up to six places a kind
 * fit. Nothing scrolls sideways: that drag turns the page. The map here is
 * still a picture; a tap opens `/around/<slug>`, which pans and zooms.
 *
 * Every control arms a target in `tapSlot` and the FEED acts on it
 * (`state/around.ts`), as every control on a deck card does. A touch bubbles
 * from a control to the page, so the page arms its own catch-all only when no
 * control armed first — the first version let the page's arm overwrite the
 * control's, and Map and Watch again did nothing.
 */
import { type Ref, useRef } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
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
import { colors, fonts, redline } from "../../theme/tokens";

/** Photos a row holds. */
const PER_ROW = 3;
/** A row holds three; these fill a short row's empty places. */
const GAP_KEYS = ["gap-0", "gap-1", "gap-2"];

function rows<T>(items: readonly T[]): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < items.length; i += PER_ROW)
		out.push(items.slice(i, i + PER_ROW));
	return out;
}

export function AroundPage({
	around,
	poster,
	mode,
	arm,
}: {
	around: Around;
	/** The film's poster — blurred behind the page so it still reads as the card. */
	poster?: string;
	mode: AroundMode;
	/** `(target) => onTouchStart handler` — the card's own `arm`. */
	arm: (target: string) => () => void;
}) {
	const places = numberedPlaces(around);
	const control = useRef(false);
	const press = (target: string) => () => {
		control.current = true;
		arm(target)();
	};
	const onPage = () => {
		if (control.current) control.current = false;
		else arm(AROUND_PAGE_TAP_TARGET)();
	};

	return (
		<View style={styles.page} onTouchStart={onPage}>
			{!!poster && (
				<Image
					source={{ uri: poster }}
					style={StyleSheet.absoluteFill}
					resizeMode="cover"
					blurRadius={24}
				/>
			)}
			<View style={[StyleSheet.absoluteFill, styles.shade]} />

			<View style={styles.head}>
				<View style={styles.titleRow}>
					<Text style={styles.title}>
						{places.length} more {places.length === 1 ? "place" : "places"}{" "}
						nearby
					</Text>
					<View onTouchStart={press(AROUND_REPLAY_TAP_TARGET)} hitSlop={10}>
						<Text style={styles.replay}>Watch again</Text>
					</View>
				</View>
				<View style={styles.seg}>
					{(["photos", "map"] as const).map((m) => (
						<View
							key={m}
							style={[styles.segItem, mode === m && styles.segOn]}
							onTouchStart={press(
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

			<ScrollView
				style={styles.body}
				contentContainerStyle={styles.bodyContent}
				showsVerticalScrollIndicator={false}
			>
				{mode === "photos" ? (
					around.kinds.map((kind) => (
						<View key={kind.key} style={styles.kind}>
							<Text style={styles.kindLabel}>{kind.label}</Text>
							{rows(kind.places).map((row) => (
								<View key={row.map((p) => p.id).join("|")} style={styles.row}>
									{row.map((p) => (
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
									{GAP_KEYS.slice(row.length).map((k) => (
										<View key={k} style={styles.tile} />
									))}
								</View>
							))}
						</View>
					))
				) : (
					<>
						<View
							style={styles.mapFrame}
							onTouchStart={press(AROUND_OPEN_TAP_TARGET)}
						>
							<View style={StyleSheet.absoluteFill} pointerEvents="none">
								<AroundMap around={around} still />
							</View>
							<View style={styles.mapHint} pointerEvents="none">
								<Text style={styles.mapHintText}>Tap to open the map</Text>
							</View>
						</View>
						{places.map((p) => (
							<View key={p.id} style={styles.listRow}>
								<View style={styles.num}>
									<Text style={styles.numText}>{p.n}</Text>
								</View>
								<View style={styles.listText}>
									<Text style={styles.listName} numberOfLines={1}>
										{p.name}
									</Text>
									<Text style={styles.distance}>
										{p.kind} · {p.distance}
									</Text>
								</View>
							</View>
						))}
					</>
				)}
			</ScrollView>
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
		backgroundColor: colors.photoVoid,
		zIndex: 20,
	},
	shade: { backgroundColor: colors.cardGradTo },
	head: { paddingTop: 22, paddingHorizontal: 20 },
	titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	title: {
		flex: 1,
		fontFamily: fonts.display,
		fontSize: 24,
		fontWeight: "700",
		color: colors.onCard,
	},
	replay: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.onCard,
		textDecorationLine: "underline",
	},
	seg: {
		flexDirection: "row",
		backgroundColor: redline.glassTile,
		borderRadius: 10,
		padding: 3,
		marginTop: 14,
	},
	segItem: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 7,
		borderRadius: 8,
	},
	segOn: { backgroundColor: colors.onCard },
	segText: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.onCard,
	},
	segTextOn: { color: colors.accent },
	body: { flex: 1, marginTop: 12 },
	bodyContent: { paddingHorizontal: 20, paddingBottom: 96 },
	kind: { marginBottom: 14 },
	kindLabel: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "600",
		color: colors.onCardDim,
		letterSpacing: 0.6,
		textTransform: "uppercase",
		marginBottom: 6,
	},
	row: { flexDirection: "row", gap: 8, marginBottom: 8 },
	tile: { flex: 1 },
	photo: {
		width: "100%",
		aspectRatio: 4 / 3,
		borderRadius: 10,
		backgroundColor: redline.glassTile,
	},
	placeName: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "600",
		color: colors.onCard,
		marginTop: 4,
	},
	distance: { fontFamily: fonts.ui, fontSize: 12, color: colors.onCardDim },
	mapFrame: {
		height: 300,
		borderRadius: 14,
		overflow: "hidden",
		marginBottom: 12,
	},
	mapHint: {
		position: "absolute",
		left: 10,
		bottom: 10,
		backgroundColor: colors.onCard,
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
	listRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 6,
	},
	listText: { flex: 1 },
	listName: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.onCard,
	},
	num: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: colors.onCard,
		alignItems: "center",
		justifyContent: "center",
	},
	numText: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "700",
		color: colors.accent,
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
