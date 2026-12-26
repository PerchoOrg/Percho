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
 * into it, ink type — Watch again is a pill in the place label's slot. A
 * third side, Tools, held the community's links as a grid of site icons
 * until phase1083 (owner, 2026-12-20: 「好」 to taking it out — the Explore
 * page has the same links).
 *
 * phase714: a city's film ends here too, and the rows hold the film's own
 * places. phase715, the owner on the first build: no title — the tabs say
 * what the page is (「有必要写出来30 places in suwanee吗？」); a city's map is ONE
 * map, its limits with every place and every anchor in view, the anchors
 * plain circles (「写字太乱了」), and no heart — 「边界就够了」.
 * phase717, his picks "A" and "M2" off `/demos/end-page-buttons-v1`: the two
 * ways on are worded rounded rectangles, "More about <name>" first (side by
 * side since phase725, "C" off `/demos/end-page-buttons-v2`); a city's
 * map has a City | Region switch at its top right — the city and its places,
 * or the metro with the anchors as named dots and no drives.
 *
 * phase1320, his pick "A" off `/demos/last-page-v1` (「用户没有很容易找到explore
 * 和home等button 因为highlight等占据大部分面板」): the two ways on stand at the
 * card's foot and stay there, the photos passing behind them, and the first is
 * called Explore, as the round button at that end of the card is while the
 * film plays. Over the tabs they were where nobody had last seen them.
 *
 * Every control arms a target in `tapSlot` and the FEED acts on it
 * (`state/around.ts`), as every control on a deck card does. A touch bubbles
 * from a control to the page, so the page arms its own catch-all only when no
 * control armed first — the first version let the page's arm overwrite the
 * control's, and Map and Watch again did nothing.
 */
import { type Ref, useRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import MapView, {
	type MapMarker,
	Marker,
	Polygon,
	Polyline,
} from "react-native-maps";
import Svg, { Circle, Path } from "react-native-svg";
import {
	type Around,
	type AroundLevel,
	type AroundPlace,
	alsoHereLine,
	aroundRegion,
	labelSides,
	mapPlaces,
	numberedPlaces,
	pairRegion,
	ratingLine,
	regionFrame,
} from "../../lib/community/around";
import {
	AROUND_CITY_TAP_TARGET,
	AROUND_MAP_TAP_TARGET,
	AROUND_OPEN_TAP_TARGET,
	AROUND_PAGE_TAP_TARGET,
	AROUND_PHOTOS_TAP_TARGET,
	AROUND_REGION_TAP_TARGET,
	AROUND_REPLAY_TAP_TARGET,
	aroundPlaceTarget,
} from "../../lib/gesture/tap-slot";
import type { AroundMode } from "../../state/around";
import { colors, fonts, redline } from "../../theme/tokens";
import { Text } from "../Text";
import { ActionGlyph } from "../cards/ActionGlyph";
import { MarkPhoto } from "../map/MarkPhoto";
import { STATIC_MARK_TRACKS, androidMap } from "../map/android";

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
	level = "city",
	arm,
	top = 12,
	againLeft = 12,
	more,
	deck,
}: {
	around: Around;
	/** The film's poster, at the head of the page, fading into its white. */
	poster?: string;
	mode: AroundMode;
	/** Which view a city's map shows; a community's has one. */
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
	 * The card's two ways on, at its foot (phase1320), as worded buttons
	 * (phase717; owner: 「两个按钮换个形状比如稍微圆角的长方形」). `more` is the
	 * card's Explore — a round button until then (phase690) — and `deck` its
	 * homes or communities (phase692). Each arms `target` like the page's own
	 * controls.
	 *
	 * Side by side since phase725 (owner: 「有点呆板 搞成左右两个按键」, his pick
	 * "C" off `/demos/end-page-buttons-v2`): each its icon and its word. No
	 * name since phase1330 (owner, on Coosawattee River Resort: 「不要写名字了
	 * 太小了」) — it is over the card already, and a long one shrank the line.
	 * `label` is read aloud, with the name; `word` is what shows.
	 */
	more?: { target: string; label: string; word: string };
	deck?: {
		target: string;
		label: string;
		word: string;
		icon: "home" | "homes";
	};
}) {
	const places = numberedPlaces(around);
	const inCity = around.scope === "city";
	// Each tab is scrolled on its own: where Highlights was left is not where
	// Map opens (owner 2026-12-06: 「他们是独立的」).
	const scrolled = useRef<Partial<Record<AroundMode, number>>>({});
	const control = useRef(false);
	const press = (target: string) => () => {
		control.current = true;
		arm(target)();
	};
	// A control inside another's frame: the inner one's touch is not the outer's.
	const pressUnlessTaken = (target: string) => () => {
		if (!control.current) press(target)();
	};
	const onPage = () => {
		if (control.current) control.current = false;
		else arm(AROUND_PAGE_TAP_TARGET)();
	};
	const tabs: { mode: AroundMode; label: string; target: string }[] = [
		// "Highlights" since phase693 (owner: 「rename photos to highlights」).
		{ mode: "photos", label: "Highlights", target: AROUND_PHOTOS_TAP_TARGET },
		{ mode: "map", label: "Map", target: AROUND_MAP_TAP_TARGET },
	];
	// The picture runs from the page's top to under the title, white by there.
	const pictureH = top + CONTROL_H + PICTURE_UNDER;

	return (
		<View style={styles.page} onTouchStart={onPage}>
			{!!poster && (
				<Image
					resizeMethod="resize"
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
				// One scroller a tab, opened where that tab was left.
				key={mode}
				style={styles.body}
				contentContainerStyle={styles.bodyContent}
				showsVerticalScrollIndicator={false}
				contentOffset={{ x: 0, y: scrolled.current[mode] ?? 0 }}
				scrollEventThrottle={64}
				onScroll={(e) => {
					scrolled.current[mode] = e.nativeEvent.contentOffset.y;
				}}
			>
				{mode === "photos" ? (
					<>
						{around.kinds.map((kind) => (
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
													resizeMethod="resize"
													source={{ uri: p.photoUrl }}
													style={styles.photo}
													resizeMode="cover"
												/>
												<Text style={styles.placeName} numberOfLines={1}>
													{p.name}
												</Text>
												{/* A city's places are all in the city: how far each
											    is from its centre says nothing (owner 2026-12-06:
											    「城市不需要距离 社区需要」). */}
												{!inCity && (
													<Text style={styles.distance}>{p.distance}</Text>
												)}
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
						))}
					</>
				) : (
					<>
						<View
							style={styles.mapFrame}
							onTouchStart={pressUnlessTaken(AROUND_OPEN_TAP_TARGET)}
						>
							<View style={StyleSheet.absoluteFill} pointerEvents="none">
								<AroundMap around={around} still level={level} />
							</View>
							{regionFrame(around) && (
								<View style={styles.levelsAt}>
									<LevelSwitch
										level={level}
										onTouch={(l) =>
											press(
												l === "region"
													? AROUND_REGION_TAP_TARGET
													: AROUND_CITY_TAP_TARGET,
											)
										}
									/>
								</View>
							)}
							<View style={styles.mapHint} pointerEvents="none">
								<Text style={styles.mapHintText}>Tap to open the map</Text>
							</View>
						</View>
						{places.map((p) => (
							<View
								key={p.id}
								style={styles.listRow}
								onTouchStart={press(aroundPlaceTarget(p.id))}
							>
								<Image
									resizeMethod="resize"
									source={{ uri: p.photoUrl }}
									style={styles.listThumb}
									resizeMode="cover"
								/>
								<View style={styles.listText}>
									<Text style={styles.listName} numberOfLines={1}>
										{p.name}
									</Text>
									<Text style={styles.distance} numberOfLines={1}>
										{inCity ? p.kind : `${p.kind} · ${p.distance}`}
									</Text>
								</View>
							</View>
						))}
					</>
				)}
			</ScrollView>

			{/* Over the scroller: always in reach, wherever the photos are. */}
			{(more || deck) && (
				<View style={styles.foot}>
					<LinearGradient
						colors={["rgba(255,255,255,0)", "#FFFFFF"]}
						style={styles.footFade}
						pointerEvents="none"
					/>
					{more && (
						<View
							style={[styles.way, styles.wayFirst]}
							onTouchStart={press(more.target)}
							accessibilityRole="button"
							accessibilityLabel={more.label}
						>
							<ActionGlyph name="explore" color={colors.onCard} />
							<Text
								style={[styles.wayText, styles.wayFirstText]}
								numberOfLines={1}
								adjustsFontSizeToFit
								minimumFontScale={WAY_MIN_SCALE}
							>
								{more.word}
							</Text>
						</View>
					)}
					{deck && (
						<View
							style={styles.way}
							onTouchStart={press(deck.target)}
							accessibilityRole="button"
							accessibilityLabel={deck.label}
						>
							<ActionGlyph name={deck.icon} color={colors.accent} />
							<Text
								style={styles.wayText}
								numberOfLines={1}
								adjustsFontSizeToFit
								minimumFontScale={WAY_MIN_SCALE}
							>
								{deck.word}
							</Text>
						</View>
					)}
				</View>
			)}
		</View>
	);
}

/** The height of the row of discs Watch again sits level with. */
const CONTROL_H = 36;
/**
 * How far a way on's word may shrink on a narrow card: half of a 393 pt
 * phone's leaves 109 pt, and "Homes for sale" at 17 is 108.
 */
const WAY_MIN_SCALE = 0.8;
/** How much of the picture shows under that row before the page is white. */
const PICTURE_UNDER = 110;
/** A way on's height, and the room under it to the card's edge. */
const WAY_H = 54;
const FOOT_PAD = 16;
/** Where the photos go to white, above them. */
const FOOT_FADE = 24;

/**
 * A city map's two views, `City | Region`, at the map's top right (phase717).
 * On the card a cell arms its target on touch start, as every control here
 * does (`onTouch`); on `/around/<slug>` it is pressed (`onPick`).
 */
export function LevelSwitch({
	level,
	onTouch,
	onPick,
}: {
	level: AroundLevel;
	onTouch?: (level: AroundLevel) => () => void;
	onPick?: (level: AroundLevel) => void;
}) {
	return (
		<View style={styles.levels}>
			{(["city", "region"] as const).map((l) => (
				<Pressable
					key={l}
					style={[styles.level, level === l && styles.levelOn]}
					onTouchStart={onTouch?.(l)}
					onPress={onPick ? () => onPick(l) : undefined}
					accessibilityRole="button"
					accessibilityState={{ selected: level === l }}
				>
					<Text style={[styles.levelText, level === l && styles.levelTextOn]}>
						{l === "city" ? "City" : "Region"}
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
 * A city's (phase714) has two views behind `LevelSwitch` (phase717). City:
 * its limits and the places in it, framed to the limits. Region: the limits
 * and the anchors it is measured against — Downtown Atlanta, the airport —
 * each a dark dot with its name, and no places. No heart on either: the
 * limits are the city (phase715).
 */
export function AroundMap({
	around,
	still = false,
	selected,
	onSelect,
	mapRef,
	focus,
	level = "city",
}: {
	around: Around;
	still?: boolean;
	selected?: string | null;
	onSelect?: (id: string) => void;
	mapRef?: Ref<MapView>;
	/** Open on this place, a few streets either side, instead of on them all. */
	focus?: { lat: number; lng: number } | null;
	/** Which view a city's map shows; a place opened on is in the city. */
	level?: AroundLevel;
}) {
	const all = aroundRegion(around);
	if (!all) return null;
	const { lat, lng } = around.community;
	const home =
		lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
	const city = around.scope === "city" ? around.region : undefined;
	const wide = level === "region" && !focus ? regionFrame(around) : null;
	// Opened on a place: the community and the place together (phase698).
	const region = !focus
		? (wide ?? all)
		: home
			? pairRegion(home, focus)
			: {
					latitude: focus.lat,
					longitude: focus.lng,
					latitudeDelta: FOCUS_DELTA,
					longitudeDelta: FOCUS_DELTA,
				};
	const picked =
		selected && !wide
			? mapPlaces(around).find((p) => p.id === selected)
			: undefined;
	const anchors = wide ? (city?.anchors ?? []) : [];
	const sides = wide ? labelSides(anchors, wide) : [];
	return (
		<MapView
			// A new focus or view is a new starting view: `initialRegion` is
			// read once.
			key={`${wide ? "region" : "places"}|${focus ? `${focus.lat},${focus.lng}` : "all"}`}
			ref={mapRef}
			style={StyleSheet.absoluteFill}
			mapType="mutedStandard"
			{...androidMap}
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
					fillColor={LIMITS_FILL}
				/>
			)}
			{/* From the community to the picked place: what the card's distance
			    is the length of. A city has no mark at its centre to draw from. */}
			{home && picked && !city && (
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
			{anchors.map((a, i) => (
				<AnchorDot key={a.name} anchor={a} side={sides[i] ?? "right"} />
			))}
			{!city && lat !== undefined && lng !== undefined && (
				<Marker
					coordinate={{ latitude: lat, longitude: lng }}
					anchor={{ x: 0.5, y: 0.5 }}
					zIndex={3}
					tracksViewChanges={STATIC_MARK_TRACKS}
				>
					<HomeHeart />
				</Marker>
			)}
			{(wide ? [] : mapPlaces(around)).map((p) => (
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
 * An anchor at a city map's Region view: a dark dot and its name (his pick
 * "M2" — the name, no drive).
 *
 * The marker is a row of fixed width — dot, gap, the name's slot — so the
 * share of it that puts the DOT on the coordinate is known (`search.tsx`'s
 * `SchoolMarker` has the long version). Nothing in it changes after mount,
 * so it is never tracked.
 */
function AnchorDot({
	anchor,
	side,
}: {
	anchor: { name: string; lat: number; lng: number };
	side: "left" | "right";
}) {
	const left = side === "left";
	return (
		<Marker
			coordinate={{ latitude: anchor.lat, longitude: anchor.lng }}
			anchor={{ x: left ? 1 - ANCHOR_DOT_AT : ANCHOR_DOT_AT, y: 0.5 }}
			zIndex={2}
			tracksViewChanges={STATIC_MARK_TRACKS}
		>
			<View style={[styles.anchorRow, left && styles.anchorRowLeft]}>
				<View style={styles.anchorDotBox}>
					<View style={styles.anchorDot} />
				</View>
				<View style={[styles.anchorSlot, left && styles.anchorSlotLeft]}>
					<Text style={styles.anchorName} numberOfLines={1}>
						{anchor.name}
					</Text>
				</View>
			</View>
		</Marker>
	);
}

/** An anchor's row: the dot's box, a gap, the slot its name sits in. */
const ANCHOR_DOT_BOX = 12;
const ANCHOR_GAP = 3;
const ANCHOR_SLOT_W = 120;
const ANCHOR_ROW_W = ANCHOR_DOT_BOX + ANCHOR_GAP + ANCHOR_SLOT_W;
/** How far along the row the dot's centre is, the dot first. */
const ANCHOR_DOT_AT = ANCHOR_DOT_BOX / 2 / ANCHOR_ROW_W;
/** The light green inside a city's limits. */
const LIMITS_FILL = "rgba(14,69,52,0.12)";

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
	const mark = useRef<MapMarker>(null);
	return (
		<Marker
			ref={mark}
			coordinate={{ latitude: place.lat, longitude: place.lng }}
			anchor={{ x: 0.5, y: 0.5 }}
			onPress={onPress}
			zIndex={selected ? 2 : 1}
			tracksViewChanges={!loaded || selected}
		>
			<View style={[styles.photoPin, selected && styles.photoPinOn]}>
				{Platform.OS === "android" ? (
					// An `Image` in a mark never loads on Android, and a mark
					// there is not drawn again because tracking stopped.
					<MarkPhoto
						uri={place.photoUrl}
						size={selected ? PHOTO_PIN_ON : PHOTO_PIN}
						redraw={() => mark.current?.redraw()}
						onLoad={() => setLoaded(true)}
					/>
				) : (
					<Image
						resizeMethod="resize"
						source={{ uri: place.photoUrl }}
						style={styles.photoPinImage}
						onLoadEnd={() => setLoaded(true)}
					/>
				)}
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

/** A place's photo inside its ring: `photoPin` and `photoPinOn`, less their borders. */
const PHOTO_PIN = 20;
const PHOTO_PIN_ON = 30;

/** The badge's size; a place's photo is smaller. */
const HEART = 36;
const HEART_RED = "#E5484D";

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
	/**
	 * The community the distance is measured from: "0.7 mi from Avensong".
	 * `null` for a city's place, which shows no distance (phase722).
	 */
	from?: string | null;
}) {
	const ink = styles.cardInk;
	const dim = styles.cardDim;
	const rating = ratingLine(place);
	return (
		<View style={styles.card}>
			<Image
				resizeMethod="resize"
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
						from === null
							? ""
							: from
								? `${place.distance} from ${from}`
								: place.distance,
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
		elevation: 4,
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
	foot: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		flexDirection: "row",
		gap: 10,
		paddingBottom: FOOT_PAD,
		paddingHorizontal: 16,
		// Solid, and it takes the touch: a photo under it is not tapped by a
		// finger that lands between the two.
		backgroundColor: colors.bg,
	},
	footFade: {
		position: "absolute",
		left: 0,
		right: 0,
		top: -FOOT_FADE,
		height: FOOT_FADE,
	},
	way: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 7,
		height: WAY_H,
		borderRadius: 10,
		paddingHorizontal: 8,
		borderWidth: 1.5,
		borderColor: colors.accent,
		backgroundColor: colors.bg,
	},
	wayFirst: { backgroundColor: colors.accent },
	wayText: {
		flexShrink: 1,
		fontFamily: fonts.ui,
		fontSize: 17,
		lineHeight: 22,
		fontWeight: "600",
		color: colors.accent,
	},
	wayFirstText: { color: colors.onCard },
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 3,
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
		elevation: 1,
	},
	segText: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.ink2,
	},
	segTextOn: { color: colors.accent },
	body: { flex: 1, marginTop: 12 },
	/** The last row clears the ways on. */
	bodyContent: {
		paddingHorizontal: 20,
		paddingBottom: WAY_H + FOOT_PAD + FOOT_FADE,
	},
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
	levelsAt: { position: "absolute", top: 8, right: 8 },
	levels: {
		flexDirection: "row",
		borderRadius: 9,
		overflow: "hidden",
		backgroundColor: colors.bg,
		shadowColor: "#000",
		shadowOpacity: 0.2,
		shadowRadius: 3,
		shadowOffset: { width: 0, height: 1 },
		elevation: 3,
	},
	level: { paddingHorizontal: 12, paddingVertical: 7 },
	levelOn: { backgroundColor: colors.accent },
	levelText: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink2,
	},
	levelTextOn: { color: colors.onCard },
	anchorRow: {
		width: ANCHOR_ROW_W,
		flexDirection: "row",
		alignItems: "center",
		gap: ANCHOR_GAP,
	},
	anchorRowLeft: { flexDirection: "row-reverse" },
	anchorDotBox: {
		width: ANCHOR_DOT_BOX,
		height: ANCHOR_DOT_BOX,
		alignItems: "center",
		justifyContent: "center",
	},
	anchorSlot: { width: ANCHOR_SLOT_W, alignItems: "flex-start" },
	anchorSlotLeft: { alignItems: "flex-end" },
	anchorDot: {
		width: 10,
		height: 10,
		borderRadius: 5,
		borderWidth: 1.5,
		borderColor: colors.bg,
		backgroundColor: colors.ink,
	},
	anchorName: {
		fontFamily: fonts.ui,
		fontSize: 11,
		fontWeight: "700",
		color: colors.ink,
		borderRadius: 6,
		overflow: "hidden",
		paddingHorizontal: 5,
		paddingVertical: 2,
		backgroundColor: colors.glass,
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
