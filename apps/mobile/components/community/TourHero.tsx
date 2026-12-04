import {
	type TourSegment,
	buildTourGroups,
	tourGroupProgress,
} from "@percho/shared/tour-buckets";
/**
 * TourHero — the community explore page's hero, built like the listing page's
 * `MediaCarousel` (owner, 2026-09-04: the community page's first section
 * should follow the listing pattern, so users can select parts to view).
 *
 * The listing hero pages through a video and photos, with a room strip at its
 * foot that jumps between them. A community has ONE film — the assembled tour
 * the feed card plays — so the strip's parts are the film's own: one chip per
 * CATEGORY the tour visits ("Schools 2", "Shopping 3"), in film order, with
 * the count of places in it. The lit chip follows playback; tapping one seeks
 * the film to where that category's first place starts. Grouping and labels
 * are `lib/community/tour-buckets.ts` — the listing's `rooms.ts` for a film.
 *
 * Categories, not place names, and no rank numbers on the chips: owner
 * 2026-09-05, "no need to show numbers" and "dont say the poi name, just group
 * them by tag or category, it is too long to show all of them". The count IS a
 * number and it stays — it measures the neighbourhood, where an ordinal only
 * counted the chips.
 *
 * Since phase578 the strip is not chips: it is the film as a bar in
 * segments, one per group, each filling as its part plays, the names under
 * it and no counts (owner's pick "B" off `/demos/explore-film-controls-v1`,
 * after 「下面的标签太零散」 and 「底下的categories换一种样式」). A tap still
 * seeks to the group's first place.
 *
 * The strip hides itself when the film's structure is unknown (a legacy AI
 * video, or no tour at all) — no empty chrome.
 *
 * Chrome: a back disc on the left and, on the right, the feed card's own row —
 * sound, save, share as dark-glass discs with the same glyphs, in the same
 * order (phase401, owner: 「explore 界面里的分享和声音按键要和feed里保持一致」).
 * Before, this was the listing hero's white discs with a "↑" for share and an
 * emoji speaker under the back button. A top cap and a foot wash. The page's paper body palette
 * stays out of here — this is media, and `explore.*` is what the listing hero
 * already draws over media.
 */
import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import {
	type MutableRefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	FlatList,
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { letGo, takeOver } from "../../lib/media/one-player";
import { useFilmWatch } from "../../lib/usage/use-film-watch";
import { useSoundStore } from "../../state/sound";
import { GUTTER } from "../../theme/feed-page";
import { explore, fonts, redline } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import {
	CORNER_DISC_STYLE,
	CORNER_GAP,
	CORNER_INSET,
	CardCorner,
} from "../cards/CardCorner";
import { PinIcon } from "../cards/CommunityFace";

export interface TourHeroProps {
	width: number;
	height: number;
	/** The community's film; the cover photo stands in when there is none. */
	videoUrl?: string;
	/** Names the film in its `film_watch` event (phase586): `community/<slug>`. */
	watchId?: string;
	/** Absent for a community with no cover photo — `initial` stands in. */
	heroUrl?: string;
	/** First letter of the community's name, the hero of last resort — the
	 *  same fallback the map pins use for a community without a picture
	 *  (owner, 2026-09-09: "just show first character"). */
	initial: string;
	segments: readonly TourSegment[];
	saved: boolean;
	/** The place is hidden from the feed (the thumbs-down is on). */
	hidden: boolean;
	onBack: () => void;
	/** The heart: a like and a save (`state/verdict.ts`). */
	onToggleSave: () => void;
	/** The thumbs-down: hide the place from the feed, or take that back. */
	onToggleHide: () => void;
	/** Absent for a page with no public link to share. Every page has one since phase335. */
	onShare?: () => void;
	/**
	 * The agent whose Spotlight is playing (phase515) — the feed card's tag,
	 * under the row. Absent for Percho's own film.
	 */
	agent?: { name: string; photoUrl: string | null; onPress: () => void };
	/**
	 * Name the place on screen, and how far it is, at the film's lower left —
	 * the feed card's label (phase570; lower left since phase573, owner:
	 * 「地址放到左下角」). A buyer who opens a shared link on this page never
	 * saw the card.
	 */
	showPlace?: boolean;
	/**
	 * The place's photos as stills (phase572). With a film they are the other
	 * half of a Video / Photos switch at the lower right, and are paged
	 * through here, in the film's own frame (phase573, owner: 「photos 和video
	 * 可以自由切换… 不要到另一个页面了」). Absent or empty when there are none.
	 */
	photos?: readonly CommunityPhotoDTO[];
	/**
	 * A still was tapped (phase574, owner: 「点一下看大图」): the page opens
	 * the whole photo over itself (`PhotoViewer`).
	 */
	onOpenPhoto?: (index: number) => void;
	/**
	 * One chip per class of place — Community, Outdoors, Schools, Food &
	 * shops, Activities — instead of one per bucket (phase575). For a
	 * community's film; a city's chapters are already that broad.
	 */
	chipClasses?: boolean;
	/**
	 * The film at the whole screen, as the feed card shows it (phase677,
	 * owner: 「需要有办法看feed全卡片大小的视频 不然通过搜索进来的只能看到一部分」).
	 * The page owns the height; the hero draws the way in — a tap on the film
	 * or the box beside the switch — and, while it is on, back is the way out.
	 */
	expanded?: boolean;
	onToggleExpand?: () => void;
}

/** Playback ticks every 0.25s — the same cadence the feed card's bar uses. */
const TIME_UPDATE_INTERVAL_S = 0.25;

/**
 * After a chip tap, how long the tapped chip stays lit regardless of what
 * `timeUpdate` reports. A seek is a request, not a jump: for a tick or two
 * the player still reports the pre-seek position, which would flick the lit
 * chip back to where the buyer just left (CardVideo has the long version).
 */
const SEEK_HOLD_MS = 1500;

/** Which place a 0..1 position falls in. */
function segmentAt(ratio: number, segments: readonly TourSegment[]): number {
	for (let i = 0; i < segments.length; i++) {
		if (ratio <= (segments[i]?.endFraction ?? 1)) return i;
	}
	return segments.length - 1;
}

function TourVideo({
	url,
	watchId,
	width,
	height,
	segments,
	onActiveChange,
	seekRef,
	suspended,
}: {
	url: string;
	watchId?: string;
	width: number;
	height: number;
	segments: readonly TourSegment[];
	/** Called on every tick with the place on screen and the film's 0..1 position. */
	onActiveChange: (index: number, ratio: number) => void;
	seekRef: MutableRefObject<((index: number) => void) | null>;
	/** Another page is over this one: the film and its sound wait. */
	suspended: boolean;
}) {
	const soundOn = useSoundStore((s) => s.soundOn);
	const player = useVideoPlayer(url, (p) => {
		p.loop = true;
		p.muted = !soundOn;
		p.timeUpdateEventInterval = TIME_UPDATE_INTERVAL_S;
		takeOver(p, "explore film");
		p.play();
	});
	const hold = useRef<{ index: number; until: number } | null>(null);
	useFilmWatch(player, watchId, "page", true);

	useEffect(() => {
		player.muted = !soundOn;
	}, [player, soundOn]);

	// A place's deck opens OVER this page (phase404.5) and its first card
	// plays at once; the film under it kept playing too (owner, 2026-11-26:
	// 「点进去后音乐overlap了 旧的音乐要停止」). No rewind: back resumes it.
	useEffect(() => {
		if (suspended) {
			player.pause();
		} else {
			takeOver(player, "explore film");
			player.play();
		}
	}, [suspended, player]);

	// Let `one-player` forget it when `useVideoPlayer` releases it.
	useEffect(() => () => letGo(player), [player]);

	// The strip's seek. `seekBy`, not `player.currentTime = …`: on an HLS
	// source the setter seeks with zero tolerance and a slow seek is abandoned
	// silently (DEVLOG 2026-08-23). Nearest keyframe is fine for a chip.
	useEffect(() => {
		seekRef.current = (index) => {
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const start = index === 0 ? 0 : (segments[index - 1]?.endFraction ?? 0);
			player.seekBy(Math.min(start, 0.999) * dur - player.currentTime);
			hold.current = { index, until: Date.now() + SEEK_HOLD_MS };
			onActiveChange(index, start);
		};
		return () => {
			seekRef.current = null;
		};
	}, [player, segments, seekRef, onActiveChange]);

	useEffect(() => {
		if (segments.length === 0) return;
		const sub = player.addListener("timeUpdate", ({ currentTime }) => {
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const next = segmentAt(currentTime / dur, segments);
			const h = hold.current;
			if (h) {
				if (Date.now() < h.until && next !== h.index) return;
				hold.current = null;
			}
			onActiveChange(next, currentTime / dur);
		});
		return () => sub.remove();
	}, [player, segments, onActiveChange]);

	return (
		<VideoView
			player={player}
			style={{ width, height }}
			contentFit="cover"
			nativeControls={false}
		/>
	);
}

/**
 * Two corner brackets, lower left and upper right: apart for "open to the
 * whole screen", turned to face each other for "back to the page". Drawn
 * from borders — the redline glyph font has no such mark.
 */
function ExpandGlyph({ inward }: { inward: boolean }) {
	return (
		<View style={styles.expandGlyph}>
			<View
				style={[
					styles.expandCorner,
					inward
						? { top: 0, right: 0, borderLeftWidth: 2, borderBottomWidth: 2 }
						: { top: 0, right: 0, borderRightWidth: 2, borderTopWidth: 2 },
				]}
			/>
			<View
				style={[
					styles.expandCorner,
					inward
						? { bottom: 0, left: 0, borderRightWidth: 2, borderTopWidth: 2 }
						: { bottom: 0, left: 0, borderLeftWidth: 2, borderBottomWidth: 2 },
				]}
			/>
		</View>
	);
}

export function TourHero(props: TourHeroProps) {
	const {
		width,
		height,
		videoUrl,
		watchId,
		heroUrl,
		initial,
		segments,
		saved,
		hidden,
		onBack,
		onToggleSave,
		onToggleHide,
		onShare,
		agent,
		showPlace = false,
		photos,
		onOpenPhoto,
		chipClasses = false,
		expanded = false,
		onToggleExpand,
	} = props;
	const insets = useSafeAreaInsets();
	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);
	const [activeIndex, setActiveIndex] = useState(0);
	const [ratio, setRatio] = useState(0);
	const onTick = useCallback((index: number, at: number) => {
		setActiveIndex(index);
		setRatio(at);
	}, []);
	const seekRef = useRef<((index: number) => void) | null>(null);
	const pageFocused = useIsFocused();

	const { groups, keyByIndex } = buildTourGroups(segments, {
		classes: chipClasses,
	});
	/** The lit chip: the group the place now on screen belongs to. */
	const activeKey = keyByIndex[activeIndex] ?? null;
	// The switch needs both halves; without a film there is nothing to switch.
	const stills = videoUrl && photos && photos.length > 0 ? photos : null;
	const [mode, setMode] = useState<"video" | "photos">("video");
	const [photoIndex, setPhotoIndex] = useState(0);
	const showingPhotos = !!stills && mode === "photos";
	const photo = showingPhotos ? stills[photoIndex] : undefined;
	const place = !showPlace
		? undefined
		: showingPhotos
			? photo
			: videoUrl
				? segments[activeIndex]
				: undefined;
	const onPhotoScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (stills && next !== photoIndex && next >= 0 && next < stills.length) {
			setPhotoIndex(next);
		}
	};

	// The film as a bar in segments, one per group, each filling as its part
	// plays, with the names under it (phase578, owner's pick "B" off
	// `/demos/explore-film-controls-v1`). It was a scrolling row of pills.
	const progress = tourGroupProgress(segments, keyByIndex, ratio);
	// At the whole screen the foot clears the home indicator.
	const lift = expanded ? insets.bottom : 0;
	const strip =
		videoUrl && groups.length > 0 ? (
			<View style={[styles.jumpRow, { bottom: 12 + lift }]}>
				{groups.map((g) => {
					const active = g.key === activeKey;
					return (
						<Pressable
							key={g.key}
							accessibilityRole="button"
							accessibilityLabel={`Play the tour from ${g.label}`}
							accessibilityState={{ selected: active }}
							onPress={() => seekRef.current?.(g.firstSegmentIndex)}
							hitSlop={{ top: 10, bottom: 12 }}
							style={styles.jumpCell}
						>
							<View style={styles.jumpTrack}>
								<View
									style={[
										styles.jumpFill,
										{ width: `${(progress[g.key] ?? 0) * 100}%` },
									]}
								/>
							</View>
							<Text
								style={[styles.jumpLabel, active && styles.jumpLabelActive]}
								numberOfLines={1}
							>
								{g.label}
							</Text>
						</Pressable>
					);
				})}
			</View>
		) : null;

	return (
		<View style={{ width, height, backgroundColor: explore.overlayBg }}>
			{videoUrl ? (
				<Pressable
					onPress={onToggleExpand}
					disabled={!onToggleExpand || expanded}
					accessibilityRole="button"
					accessibilityLabel="Watch the film full screen"
				>
					<TourVideo
						url={videoUrl}
						{...(watchId ? { watchId } : {})}
						width={width}
						height={height}
						segments={segments}
						onActiveChange={onTick}
						seekRef={seekRef}
						// The film and its sound wait under the photos too.
						suspended={!pageFocused || showingPhotos}
					/>
				</Pressable>
			) : heroUrl ? (
				<Image
					source={{ uri: heroUrl }}
					style={{ width, height }}
					resizeMode="cover"
				/>
			) : (
				<View style={[styles.initialWrap, { width, height }]}>
					<Text style={styles.initialGlyph}>{initial}</Text>
				</View>
			)}

			{showingPhotos && (
				<FlatList
					style={StyleSheet.absoluteFill}
					data={stills as CommunityPhotoDTO[]}
					keyExtractor={(p) => p.id}
					horizontal
					pagingEnabled
					showsHorizontalScrollIndicator={false}
					initialScrollIndex={photoIndex}
					getItemLayout={(_, i) => ({
						length: width,
						offset: width * i,
						index: i,
					})}
					initialNumToRender={1}
					windowSize={3}
					onScroll={onPhotoScroll}
					scrollEventThrottle={32}
					renderItem={({ item, index }) => (
						<Pressable
							onPress={() => onOpenPhoto?.(index)}
							accessibilityRole="imagebutton"
							accessibilityLabel="See the whole photo"
						>
							<Image
								source={{ uri: item.url }}
								style={{ width, height, backgroundColor: explore.overlayBg }}
								resizeMode="cover"
							/>
						</Pressable>
					)}
				/>
			)}

			<LinearGradient
				colors={[explore.heroScrimFrom, "rgba(8,16,13,0)"]}
				style={styles.topWash}
				pointerEvents="none"
			/>
			<LinearGradient
				colors={["rgba(8,16,13,0)", explore.heroScrimTo]}
				style={styles.footWash}
				pointerEvents="none"
			/>

			<View style={[styles.nav, { top: insets.top + CORNER_INSET }]}>
				<Pressable
					onPress={expanded && onToggleExpand ? onToggleExpand : onBack}
					hitSlop={10}
					style={({ pressed }) => [
						CORNER_DISC_STYLE,
						pressed && styles.pressed,
					]}
					accessibilityRole="button"
					accessibilityLabel="Back"
				>
					<Text style={styles.backGlyph}>←</Text>
				</Pressable>
				{/* The feed card's row. Sound is the global setting, so muting
				    here mutes the feed too, as before; only a film has one. */}
				<CardCorner
					inline
					{...(videoUrl
						? { sound: { on: soundOn, onPress: toggleSound } }
						: {})}
					save={{ saved, onPress: onToggleSave }}
					{...(onShare ? { share: { onPress: onShare } } : {})}
					hide={{ on: hidden, onPress: onToggleHide }}
					{...(agent ? { agent } : {})}
				/>
			</View>

			{/* Over the strip's line: the place at the left, the switch at the
			    right. Both stay put when the switch is thrown. */}
			<View
				style={[styles.foot, { bottom: (strip ? 50 : 14) + lift }]}
				pointerEvents="box-none"
			>
				{/* The card's label: the distance, then the place, on one line. */}
				{place?.name ? (
					<View style={styles.placePill}>
						<PinIcon />
						{!!place.distance && (
							<>
								<Text style={styles.placeDistance}>{place.distance}</Text>
								<View style={styles.placeRule} />
							</>
						)}
						<Text style={styles.placeName} numberOfLines={1}>
							{place.name}
						</Text>
					</View>
				) : (
					<View />
				)}
				<View style={styles.footRight}>
					{videoUrl && onToggleExpand && !showingPhotos && (
						<Pressable
							onPress={onToggleExpand}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel={
								expanded ? "Back to the page" : "Watch the film full screen"
							}
							style={({ pressed }) => [
								styles.expandBox,
								pressed && styles.pressed,
							]}
						>
							<ExpandGlyph inward={expanded} />
						</Pressable>
					)}
					{stills && (
						<View style={styles.switch}>
							{(["video", "photos"] as const).map((m) => {
								const on = mode === m;
								return (
									<Pressable
										key={m}
										onPress={() => setMode(m)}
										hitSlop={{ top: 8, bottom: 8 }}
										accessibilityRole="button"
										accessibilityState={{ selected: on }}
										accessibilityLabel={
											m === "video" ? "Video" : `${stills.length} photos`
										}
										style={[styles.switchCell, on && styles.switchCellOn]}
									>
										<Text
											style={[styles.switchLabel, on && styles.switchLabelOn]}
										>
											{m === "video" ? "Video" : `Photos  ${stills.length}`}
										</Text>
									</Pressable>
								);
							})}
						</View>
					)}
				</View>
			</View>

			{showingPhotos ? (
				// Where the film's chips were: which photo this is, and whose —
				// Google asks for the author wherever its photo is shown.
				<View
					style={[styles.photoLine, { bottom: 14 + lift }]}
					pointerEvents="none"
				>
					<Text style={styles.photoCount}>
						{photoIndex + 1} / {stills.length}
					</Text>
					{!!photo?.credit && (
						<Text style={styles.photoCredit} numberOfLines={1}>
							Photo: {photo.credit}
						</Text>
					)}
				</View>
			) : (
				strip
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	topWash: { position: "absolute", top: 0, left: 0, right: 0, height: 90 },
	footWash: { position: "absolute", bottom: 0, left: 0, right: 0, height: 150 },
	/**
	 * Where the row sits on the feed card, on screen: the card is `GUTTER` in
	 * from the screen's edge and the row `CORNER_INSET` in from the card's, so
	 * tapping Explore leaves sound, save and share where they were across the
	 * screen. Vertically the film runs up under the status bar, so the inset
	 * is taken from where the picture becomes visible (owner: 「位置也要一致」).
	 */
	nav: {
		position: "absolute",
		left: GUTTER + CORNER_INSET,
		right: GUTTER + CORNER_INSET,
		flexDirection: "row",
		justifyContent: "space-between",
	},
	/** The line over the segmented bar (its 38 with the 12 below it). */
	foot: {
		position: "absolute",
		left: 12,
		right: 12,
		flexDirection: "row",
		alignItems: "flex-end",
		justifyContent: "space-between",
		gap: CORNER_GAP,
	},
	/** The feed card's place label (`CommunityFace`), same glass and type. */
	placePill: {
		flexShrink: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 5,
		backgroundColor: redline.photoPill,
		borderRadius: 12,
		paddingVertical: 7,
		paddingHorizontal: 10,
	},
	placeRule: {
		width: 1,
		height: 12,
		backgroundColor: "rgba(255,255,255,0.35)",
	},
	placeName: {
		...redlineText.listingCard.tag,
		fontSize: 12,
		color: redline.onPhoto,
		flexShrink: 1,
		minWidth: 0,
	},
	placeDistance: {
		...redlineText.listingCard.tag,
		fontSize: 12,
		fontWeight: "400",
		color: redline.onPhotoDim,
	},
	backGlyph: { fontSize: 18, fontWeight: "600", color: redline.onPhoto },
	pressed: { opacity: 0.7 },
	/**
	 * Video | Photos: a square two-cell box on the label's glass, the half in
	 * use in white (phase578, owner: 「photo video不要圆角button」).
	 */
	switch: {
		flexDirection: "row",
		height: 34,
		borderRadius: 6,
		overflow: "hidden",
		backgroundColor: redline.photoPill,
	},
	footRight: { flexDirection: "row", alignItems: "flex-end", gap: CORNER_GAP },
	/** The switch's glass and height, one square cell. */
	expandBox: {
		width: 34,
		height: 34,
		borderRadius: 6,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: redline.photoPill,
	},
	expandGlyph: { width: 16, height: 16 },
	expandCorner: {
		position: "absolute",
		width: 7,
		height: 7,
		borderColor: explore.onMedia,
	},
	switchCell: {
		paddingHorizontal: 12,
		justifyContent: "center",
	},
	switchCellOn: { backgroundColor: explore.onMedia },
	switchLabel: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	switchLabelOn: { color: explore.ink },
	photoLine: {
		position: "absolute",
		left: 12,
		right: 12,
		bottom: 14,
		height: 32,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	photoCount: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
		fontFamily: fonts.ui,
	},
	photoCredit: {
		flexShrink: 1,
		color: explore.onMediaDim,
		fontSize: 13,
		fontFamily: fonts.ui,
	},
	jumpRow: {
		position: "absolute",
		left: 12,
		right: 12,
		bottom: 12,
		flexDirection: "row",
		gap: 5,
	},
	/** Sized to its name, so "Food & shops" is not cut to fit "More". */
	jumpCell: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
	jumpTrack: {
		height: 3,
		borderRadius: 2,
		backgroundColor: "rgba(255,255,255,0.3)",
		overflow: "hidden",
	},
	jumpFill: { height: 3, backgroundColor: explore.onMedia },
	jumpLabel: {
		marginTop: 6,
		color: explore.onMediaDim,
		fontSize: 12.5,
		fontWeight: "500",
		fontFamily: fonts.ui,
	},
	jumpLabelActive: { color: explore.onMedia, fontWeight: "700" },
	// The no-media hero: the initial, large and quiet, on the overlay ground.
	// Legible as a deliberate mark rather than a failed image load.
	initialWrap: { alignItems: "center", justifyContent: "center" },
	initialGlyph: {
		fontSize: 96,
		fontWeight: "700",
		fontFamily: fonts.ui,
		color: explore.onMediaDim,
	},
});
