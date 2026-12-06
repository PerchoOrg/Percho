import { LinearGradient } from "expo-linear-gradient";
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
 * phase686, his picks "D" and "2" off `/demos/nearby-ending-v4` (「现在最后一页
 * 黑色背景 有点不搭配」): the page is white — the poster at its head fading
 * into it, ink type — Watch again is a pill in the place label's slot, and a
 * third side, Resources, holds the community's links as a grid of site icons.
 *
 * phase714: a city's film ends here too. Its Map has two levels behind a
 * switch — Region (the limits, the anchors with their drives, the cities
 * round it) and the city itself — the owner's pick "A" off
 * `/demos/suwanee-city-ending-v1`; and the count holds the film's own places.
 *
 * Every control arms a target in `tapSlot` and the FEED acts on it
 * (`state/around.ts`), as every control on a deck card does. A touch bubbles
 * from a control to the page, so the page arms its own catch-all only when no
 * control armed first — the first version let the page's arm overwrite the
 * control's, and Map and Watch again did nothing.
 */
import { type ReactNode, type Ref, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import MapView, { Marker, Polygon, Polyline } from "react-native-maps";
import Svg, { Circle, Path } from "react-native-svg";
import {
	type Around,
	type AroundLevel,
	type AroundPlace,
	alsoHereLine,
	aroundRegion,
	aroundTitle,
	driveLabel,
	labelSides,
	limitsFrame,
	mapPlaces,
	numberedPlaces,
	pairRegion,
	ratingLine,
	regionFrame,
} from "../../lib/community/around";
import { linkGroups } from "../../lib/community/explore";
import {
	AROUND_CITY_TAP_TARGET,
	AROUND_MAP_TAP_TARGET,
	AROUND_OPEN_TAP_TARGET,
	AROUND_PAGE_TAP_TARGET,
	AROUND_PHOTOS_TAP_TARGET,
	AROUND_REGION_TAP_TARGET,
	AROUND_REPLAY_TAP_TARGET,
	AROUND_RESOURCES_TAP_TARGET,
	aroundLinkTarget,
	aroundPlaceTarget,
} from "../../lib/gesture/tap-slot";
import type { AroundMode } from "../../state/around";
import { colors, fonts, redline } from "../../theme/tokens";
import { ResourceGrid } from "./ResourceGrid";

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
	level = "region",
	arm,
	top = 12,
	againLeft = 12,
	titleAction,
	underTitle,
}: {
	around: Around;
	/** The film's poster, at the head of the page, fading into its white. */
	poster?: string;
	mode: AroundMode;
	/** Which level a city's map shows; a community's has one. */
	level?: AroundLevel;
	/** `(target) => onTouchStart handler` — the card's own `arm`. */
	arm: (target: string) => () => void;
	/**
	 * Where the row of discs that stays over this page sits (phase681): Watch
	 * again takes the left end of that line, and the head starts under it.
	 */
	top?: number;
	/** Watch again's left edge — past the hero's back button on a page. */
	againLeft?: number;
	/**
	 * A control at the right end of the title's line — the card's Explore
	 * button, which sat at the lower right over the photos (phase690; owner:
	 * 「move explore button from bottom right to top right … on the most right
	 * side of more places nearby」). It arms `target` like the page's own.
	 */
	titleAction?: { target: string; children: ReactNode };
	/**
	 * A control on a line of its own under the title, at the right — the
	 * card's way to the community's homes, in words (phase692; owner: 「yes
	 * homes too, and say it clearly "home for sale in xxx"」).
	 */
	underTitle?: { target: string; children: ReactNode };
}) {
	const places = numberedPlaces(around);
	const resources = linkGroups(around.links);
	// A city's map has the two levels; at Region it draws no places.
	const region = around.scope === "city" ? around.region : undefined;
	const atRegion = !!region && level === "region";
	const control = useRef(false);
	const press = (target: string) => () => {
		control.current = true;
		arm(target)();
	};
	const onPage = () => {
		if (control.current) control.current = false;
		else arm(AROUND_PAGE_TAP_TARGET)();
	};
	const tabs: { mode: AroundMode; label: string; target: string }[] = [
		// "Highlights" since phase693 (owner: 「rename photos to highlights」).
		{ mode: "photos", label: "Highlights", target: AROUND_PHOTOS_TAP_TARGET },
		{ mode: "map", label: "Map", target: AROUND_MAP_TAP_TARGET },
		...(resources.length > 0
			? [
					{
						mode: "resources" as const,
						label: "Tools",
						target: AROUND_RESOURCES_TAP_TARGET,
					},
				]
			: []),
	];
	// The picture runs from the page's top to under the title, white by there.
	const pictureH = top + CONTROL_H + PICTURE_UNDER;

	return (
		<View style={styles.page} onTouchStart={onPage}>
			{!!poster && (
				<Image
					source={{ uri: poster }}
					style={[styles.picture, { height: pictureH }]}
					resizeMode="cover"
				/>
			)}
			<LinearGradient
				colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.6)", "#FFFFFF"]}
				locations={[top / pictureH, (top + CONTROL_H + 34) / pictureH, 1]}
				style={[styles.picture, { height: pictureH }]}
				pointerEvents="none"
			/>

			<View
				style={[styles.again, { top, left: againLeft }]}
				onTouchStart={press(AROUND_REPLAY_TAP_TARGET)}
				hitSlop={8}
				accessibilityRole="button"
			>
				<Text style={styles.againText}>↺ Watch again</Text>
			</View>

			<View style={[styles.head, { paddingTop: top + CONTROL_H + 50 }]}>
				<View style={styles.titleRow}>
					<Text style={styles.title}>{aroundTitle(around)}</Text>
					{titleAction && (
						<View onTouchStart={press(titleAction.target)} hitSlop={8}>
							{titleAction.children}
						</View>
					)}
				</View>
				{underTitle && (
					<View
						style={styles.underTitle}
						onTouchStart={press(underTitle.target)}
						hitSlop={6}
					>
						{underTitle.children}
					</View>
				)}
				<View style={styles.seg}>
					{tabs.map((t) => (
						<View
							key={t.mode}
							style={[styles.segItem, mode === t.mode && styles.segOn]}
							onTouchStart={press(t.target)}
						>
							<Text
								style={[styles.segText, mode === t.mode && styles.segTextOn]}
							>
								{t.label}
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
				{mode === "resources" ? (
					<ResourceGrid
						groups={resources}
						touch={(url) => press(aroundLinkTarget(url))}
					/>
				) : mode === "photos" ? (
					around.kinds.map((kind) => (
						<View key={kind.key} style={styles.kind}>
							<Text style={styles.kindLabel}>{kind.label}</Text>
							{rows(kind.places).map((row) => (
								<View key={row.map((p) => p.id).join("|")} style={styles.row}>
									{row.map((p) => (
										<View
											key={p.id}
											style={styles.tile}
											onTouchStart={press(aroundPlaceTarget(p.id))}
										>
											<Image
												source={{ uri: p.photoUrl }}
												style={styles.photo}
												resizeMode="cover"
											/>
											<Text style={styles.placeName} numberOfLines={1}>
												{p.name}
											</Text>
											<Text style={styles.distance}>{p.distance}</Text>
											{!!p.alsoHere?.length && (
												<Text style={styles.distance} numberOfLines={1}>
													{alsoHereLine(p.alsoHere)}
												</Text>
											)}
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
						{region && (
							<LevelSwitch
								city={around.community.name}
								level={level}
								onTouch={(l) =>
									press(
										l === "region"
											? AROUND_REGION_TAP_TARGET
											: AROUND_CITY_TAP_TARGET,
									)
								}
							/>
						)}
						<View
							style={styles.mapFrame}
							onTouchStart={press(AROUND_OPEN_TAP_TARGET)}
						>
							<View style={StyleSheet.absoluteFill} pointerEvents="none">
								<AroundMap around={around} still level={level} />
							</View>
							<View style={styles.mapHint} pointerEvents="none">
								<Text style={styles.mapHintText}>Tap to open the map</Text>
							</View>
						</View>
						{atRegion && region.anchors.some((a) => a.minutes) && (
							<Text style={styles.distance}>
								Drive from {around.community.name}, clear roads – rush hour
							</Text>
						)}
						{(atRegion ? [] : places).map((p) => (
							<View
								key={p.id}
								style={styles.listRow}
								onTouchStart={press(aroundPlaceTarget(p.id))}
							>
								<Image
									source={{ uri: p.photoUrl }}
									style={styles.listThumb}
									resizeMode="cover"
								/>
								<View style={styles.listText}>
									<Text style={styles.listName} numberOfLines={1}>
										{p.name}
									</Text>
									<Text style={styles.distance} numberOfLines={1}>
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

/** The height of the row of discs Watch again sits level with. */
const CONTROL_H = 36;
/** How much of the picture shows under that row before the page is white. */
const PICTURE_UNDER = 110;

/**
 * A city map's two levels: `Region | In Suwanee` (phase714). On the card a
 * cell arms its target on touch start, as every control here does
 * (`onTouch`); on `/around/<slug>` it is pressed (`onPick`).
 */
export function LevelSwitch({
	city,
	level,
	onTouch,
	onPick,
}: {
	city: string;
	level: AroundLevel;
	onTouch?: (level: AroundLevel) => () => void;
	onPick?: (level: AroundLevel) => void;
}) {
	return (
		<View style={styles.levels}>
			{(["region", "city"] as const).map((l) => (
				<Pressable
					key={l}
					style={[styles.level, level === l && styles.levelOn]}
					onTouchStart={onTouch?.(l)}
					onPress={onPick ? () => onPick(l) : undefined}
					accessibilityRole="button"
					accessibilityState={{ selected: level === l }}
				>
					<Text
						style={[styles.levelText, level === l && styles.levelTextOn]}
						numberOfLines={1}
					>
						{l === "region" ? "Region" : `In ${city}`}
					</Text>
				</Pressable>
			))}
		</View>
	);
}

/**
 * The map both this page and `/around/<slug>` draw: Apple's muted map with its
 * own places left on (they appear as you zoom in — owner 2026-12-04), our
 * places numbered over them in the one green, the community a black diamond.
 *
 * A city's (phase714) has two levels. Region: its limits filled, the anchors
 * with their drives, the cities round it, and no places. The city itself: the
 * places as a community's, inside the limits' outline.
 */
export function AroundMap({
	around,
	still = false,
	selected,
	onSelect,
	mapRef,
	focus,
	level = "region",
}: {
	around: Around;
	still?: boolean;
	selected?: string | null;
	onSelect?: (id: string) => void;
	mapRef?: Ref<MapView>;
	/** Open on this place, a few streets either side, instead of on them all. */
	focus?: { lat: number; lng: number } | null;
	/** Which level a city's map shows; a place opened on is in the city. */
	level?: AroundLevel;
}) {
	const all = aroundRegion(around);
	if (!all) return null;
	const { lat, lng } = around.community;
	const home =
		lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
	const city = around.scope === "city" ? around.region : undefined;
	const atRegion = !!city && level === "region" && !focus;
	// Opened on a place: the community and the place together (phase698).
	const region = !focus
		? atRegion
			? (regionFrame(around) ?? all)
			: ((city && limitsFrame(city)) ?? all)
		: home
			? pairRegion(home, focus)
			: {
					latitude: focus.lat,
					longitude: focus.lng,
					latitudeDelta: FOCUS_DELTA,
					longitudeDelta: FOCUS_DELTA,
				};
	const picked =
		selected && !atRegion
			? mapPlaces(around).find((p) => p.id === selected)
			: undefined;
	const named = atRegion ? [...city.anchors, ...city.neighbours] : [];
	// The heart is in the names' way too; it is the last point and has no side.
	const sides = labelSides(home ? [...named, home] : named, region);
	return (
		<MapView
			// A new focus or level is a new starting view: `initialRegion` is
			// read once.
			key={`${atRegion ? "region" : "places"}|${focus ? `${focus.lat},${focus.lng}` : "all"}`}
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
			{city && city.limits.length > 0 && (
				<Polygon
					coordinates={city.limits.map((p) => ({
						latitude: p.lat,
						longitude: p.lng,
					}))}
					strokeColor={colors.accent}
					strokeWidth={2}
					fillColor={atRegion ? LIMITS_FILL : "transparent"}
				/>
			)}
			{/* From the community to the picked place: what the card's distance
			    is the length of. */}
			{home && picked && (
				<Polyline
					coordinates={[
						{ latitude: home.lat, longitude: home.lng },
						{ latitude: picked.lat, longitude: picked.lng },
					]}
					strokeColor={colors.accent}
					strokeWidth={2}
					lineDashPattern={[6, 5]}
				/>
			)}
			{named.map((p, i) => (
				<NamedDot
					key={`${p.name}|${p.lat},${p.lng}`}
					point={p}
					side={sides[i] ?? "right"}
					anchor={i < (city?.anchors.length ?? 0)}
				/>
			))}
			{lat !== undefined && lng !== undefined && (
				<Marker
					coordinate={{ latitude: lat, longitude: lng }}
					anchor={atRegion ? HOME_NAMED_ANCHOR : { x: 0.5, y: 0.5 }}
					zIndex={3}
					tracksViewChanges={false}
				>
					{atRegion ? (
						<View style={styles.homeNamed}>
							<HomeHeart />
							<Text style={styles.homeName} numberOfLines={1}>
								{around.community.name}
							</Text>
						</View>
					) : (
						<HomeHeart />
					)}
				</Marker>
			)}
			{(atRegion ? [] : mapPlaces(around)).map((p) => (
				<PhotoPin
					key={p.id}
					place={p}
					selected={p.id === selected}
					onPress={onSelect ? () => onSelect(p.id) : undefined}
				/>
			))}
		</MapView>
	);
}

/**
 * A named point at a city map's Region level: an anchor — a dark dot, its
 * name and the drive to it on a white label — or a nearby city, a smaller
 * grey dot and its name.
 *
 * The marker is a row of fixed width — dot, gap, the name's slot — so the
 * share of it that puts the DOT on the coordinate is known (`search.tsx`'s
 * `SchoolMarker` has the long version). Nothing in it changes after mount,
 * so it is never tracked.
 */
function NamedDot({
	point,
	side,
	anchor,
}: {
	point: {
		name: string;
		lat: number;
		lng: number;
		minutes?: { min: number; max: number };
	};
	side: "left" | "right";
	anchor: boolean;
}) {
	const left = side === "left";
	return (
		<Marker
			coordinate={{ latitude: point.lat, longitude: point.lng }}
			anchor={{ x: left ? 1 - NAMED_DOT_AT : NAMED_DOT_AT, y: 0.5 }}
			zIndex={anchor ? 2 : 1}
			tracksViewChanges={false}
		>
			<View style={[styles.namedRow, left && styles.namedRowLeft]}>
				<View style={styles.namedDotBox}>
					<View style={anchor ? styles.anchorDot : styles.neighbourDot} />
				</View>
				<View style={[styles.namedSlot, left && styles.namedSlotLeft]}>
					{anchor ? (
						<View style={styles.anchorLabel}>
							<Text style={styles.anchorName} numberOfLines={1}>
								{point.name}
							</Text>
							{point.minutes && (
								<Text style={styles.anchorDrive}>
									{driveLabel(point.minutes)}
								</Text>
							)}
						</View>
					) : (
						<Text style={styles.neighbourName} numberOfLines={1}>
							{point.name}
						</Text>
					)}
				</View>
			</View>
		</Marker>
	);
}

/** The light green inside a city's limits at the Region level. */
const LIMITS_FILL = "rgba(14,69,52,0.12)";
/** A named point's row: the dot's box, a gap, the slot its name sits in. */
const NAMED_DOT_BOX = 12;
const NAMED_GAP = 3;
const NAMED_SLOT_W = 120;
const NAMED_ROW_W = NAMED_DOT_BOX + NAMED_GAP + NAMED_SLOT_W;
/** How far along the row the dot's centre is, the dot first. */
const NAMED_DOT_AT = NAMED_DOT_BOX / 2 / NAMED_ROW_W;
/** The city's name under its heart at the Region level, one line. */
const HOME_NAME_LINE = 15;

/**
 * A place on the map as its own photo in a small circle (owner 2026-12-04:
 * 「map里的圆点能不能变成圆的小图代表每一个poi」, then 「去掉地图里的编号 圆圈太大」).
 *
 * A custom marker is snapshotted, and a remote photo is not there yet when
 * it is: the marker tracks its view until the photo has loaded, then stops —
 * a marker left tracking redraws on every frame of a pan.
 */
function PhotoPin({
	place,
	selected,
	onPress,
}: {
	place: { lat: number; lng: number; photoUrl: string };
	selected: boolean;
	onPress?: () => void;
}) {
	const [loaded, setLoaded] = useState(false);
	return (
		<Marker
			coordinate={{ latitude: place.lat, longitude: place.lng }}
			anchor={{ x: 0.5, y: 0.5 }}
			onPress={onPress}
			zIndex={selected ? 2 : 1}
			tracksViewChanges={!loaded || selected}
		>
			<View style={[styles.photoPin, selected && styles.photoPinOn]}>
				<Image
					source={{ uri: place.photoUrl }}
					style={styles.photoPinImage}
					onLoadEnd={() => setLoaded(true)}
				/>
			</View>
		</Marker>
	);
}

/**
 * The community itself on the map: a white round badge with a small red heart
 * in it, larger than the places around it. It was a green star (phase678),
 * then a bare heart (phase681: 「不好看有点扁平 要可爱一点」); this is his pick
 * "2" off `/demos/nearby-ending-v3`.
 */
function HomeHeart() {
	return (
		<Svg width={HEART} height={HEART} viewBox="0 0 24 24">
			<Circle
				cx={12}
				cy={12}
				r={10.5}
				fill={colors.bg}
				stroke={HEART_RED}
				strokeWidth={1.2}
			/>
			<Path
				d="M12 17.8C11.3 17.2 6 14 6 10.2 6 8.2 7.5 6.8 9.3 6.8c1.1 0 2.1.6 2.7 1.5.6-.9 1.6-1.5 2.7-1.5 1.8 0 3.3 1.4 3.3 3.4 0 3.8-5.3 7-6 7.6z"
				fill={HEART_RED}
			/>
		</Svg>
	);
}

/** The badge's size; a place's photo is smaller. */
const HEART = 36;
const HEART_RED = "#E5484D";
/** With its name under it, the badge's centre is still what sits on the point. */
const HOME_NAMED_ANCHOR = { x: 0.5, y: HEART / 2 / (HEART + HOME_NAME_LINE) };

/**
 * What a picked place is, under the map (owner 2026-12-04: 「下方显示一些基本
 * highlight介绍」): its photo, its kind and distance, Google's rating, Google's
 * own one-line description when there is one, and what a centre holds.
 */
export function PlaceCard({
	place,
	from,
}: {
	place: AroundPlace & { kind?: string };
	/** The community the distance is measured from: "0.7 mi from Avensong". */
	from?: string;
}) {
	const ink = styles.cardInk;
	const dim = styles.cardDim;
	const rating = ratingLine(place);
	return (
		<View style={styles.card}>
			<Image
				source={{ uri: place.photoUrl }}
				style={styles.cardPhoto}
				resizeMode="cover"
			/>
			<View style={styles.cardText}>
				<Text style={[styles.cardName, ink]} numberOfLines={2}>
					{place.name}
				</Text>
				<Text style={[styles.cardMeta, dim]} numberOfLines={2}>
					{[
						place.type ?? place.kind,
						from ? `${place.distance} from ${from}` : place.distance,
					]
						.filter(Boolean)
						.join(" · ")}
				</Text>
				{!!rating && <Text style={[styles.cardMeta, dim]}>{rating}</Text>}
				{!!place.summary && (
					<Text style={[styles.cardSummary, ink]} numberOfLines={3}>
						{place.summary}
					</Text>
				)}
				{!!place.alsoHere?.length && (
					<Text style={[styles.cardMeta, dim]} numberOfLines={2}>
						Also here: {place.alsoHere.join(", ")}
					</Text>
				)}
			</View>
		</View>
	);
}

/** How close a focused map opens: a few streets either side. */
const FOCUS_DELTA = 0.02;

const styles = StyleSheet.create({
	listThumb: {
		width: 44,
		height: 33,
		borderRadius: 6,
		backgroundColor: colors.surface2,
	},
	card: {
		flexDirection: "row",
		gap: 12,
		padding: 10,
		borderRadius: 16,
		backgroundColor: colors.bg,
		shadowColor: colors.ink,
		shadowOpacity: 0.18,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 3 },
	},
	cardPhoto: { width: 84, height: 84, borderRadius: 10 },
	cardText: { flex: 1, gap: 2 },
	cardName: { fontFamily: fonts.ui, fontSize: 16, fontWeight: "700" },
	cardMeta: { fontFamily: fonts.ui, fontSize: 13 },
	cardSummary: {
		fontFamily: fonts.ui,
		fontSize: 14,
		lineHeight: 19,
		marginTop: 2,
	},
	cardInk: { color: colors.ink },
	cardDim: { color: colors.ink2 },
	page: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		backgroundColor: colors.bg,
		// Over the card's place label (2, drawn earlier), under its row of
		// discs (2, drawn later) and its round buttons (3). It was 20, which
		// put it over both — the buttons were there and could not be seen.
		zIndex: 2,
	},
	picture: { position: "absolute", top: 0, left: 0, right: 0 },
	/** The card's place label, in its slot: dark glass, white type. */
	again: {
		position: "absolute",
		height: CONTROL_H,
		borderRadius: CONTROL_H / 2,
		paddingHorizontal: 12,
		justifyContent: "center",
		backgroundColor: redline.photoPill,
		zIndex: 2,
	},
	againText: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "600",
		color: colors.onCard,
	},
	head: { paddingHorizontal: 20 },
	titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	underTitle: { alignSelf: "flex-end", marginTop: 8 },
	title: {
		flex: 1,
		fontFamily: fonts.display,
		fontSize: 24,
		fontWeight: "700",
		color: colors.ink,
	},
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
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
	body: { flex: 1, marginTop: 12 },
	bodyContent: { paddingHorizontal: 20, paddingBottom: 96 },
	kind: { marginBottom: 14 },
	kindLabel: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "600",
		color: colors.ink2,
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
		color: colors.ink,
	},
	levels: {
		flexDirection: "row",
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: 10,
		overflow: "hidden",
		marginBottom: 8,
	},
	level: { flex: 1, alignItems: "center", paddingVertical: 7 },
	levelOn: { backgroundColor: colors.accent },
	levelText: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "600",
		color: colors.ink2,
	},
	levelTextOn: { color: colors.onCard },
	namedRow: {
		width: NAMED_ROW_W,
		flexDirection: "row",
		alignItems: "center",
		gap: NAMED_GAP,
	},
	namedRowLeft: { flexDirection: "row-reverse" },
	namedDotBox: {
		width: NAMED_DOT_BOX,
		height: NAMED_DOT_BOX,
		alignItems: "center",
		justifyContent: "center",
	},
	namedSlot: { width: NAMED_SLOT_W, alignItems: "flex-start" },
	namedSlotLeft: { alignItems: "flex-end" },
	anchorDot: {
		width: 10,
		height: 10,
		borderRadius: 5,
		borderWidth: 1.5,
		borderColor: colors.bg,
		backgroundColor: colors.ink,
	},
	neighbourDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: colors.ink3,
	},
	anchorLabel: {
		maxWidth: "100%",
		borderRadius: 6,
		paddingHorizontal: 5,
		paddingVertical: 2,
		backgroundColor: colors.glass,
	},
	anchorName: {
		fontFamily: fonts.ui,
		fontSize: 11,
		fontWeight: "700",
		color: colors.ink,
	},
	anchorDrive: { fontFamily: fonts.ui, fontSize: 11, color: colors.ink },
	neighbourName: {
		fontFamily: fonts.ui,
		fontSize: 11,
		fontWeight: "600",
		color: colors.ink2,
		textShadowColor: colors.bg,
		textShadowRadius: 2,
	},
	homeNamed: { width: NAMED_SLOT_W, alignItems: "center" },
	homeName: {
		fontFamily: fonts.ui,
		fontSize: 12,
		lineHeight: HOME_NAME_LINE,
		fontWeight: "800",
		color: colors.accent,
		textShadowColor: colors.bg,
		textShadowRadius: 3,
	},
	photoPin: {
		width: 24,
		height: 24,
		borderRadius: 12,
		borderWidth: 2,
		borderColor: colors.bg,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	photoPinOn: {
		width: 36,
		height: 36,
		borderRadius: 18,
		borderColor: colors.accent,
		borderWidth: 3,
	},
	photoPinImage: {
		width: "100%",
		height: "100%",
		borderRadius: 999,
		overflow: "hidden",
	},
});
