import { type FilmFrame, figureFrame } from "@percho/shared/figure-frame";
import { type FilmSubtitle, subtitleAt } from "@percho/shared/subtitles";
import type { TourSegment } from "@percho/shared/tour-buckets";
/**
 * TourHero — the photos and the film at the head of a community's or a city's
 * Explore page.
 *
 * Since phase1087 (owner, 2026-12-21, 「explore界面上的照片视频部分 重新设计一下
 * 东西太杂了」, then 「右边a」 off `/demos/explore-hero-v3`) photos and film
 * share one plain frame:
 *
 *   · the top row — Back, the place on screen with its distance (the feed
 *     card's label, beside Back on the discs' middle line), and at the right
 *     the feed card's discs: heart, share, and sound while the film plays;
 *   · the bottom row — the film's subtitle at the left (the feed's face, 15
 *     pt) and at the right a two-word switch, Photos · Video, the chosen word
 *     white and underlined ("A" off the same demo); over the switch, while the
 *     film plays, the full-screen button (his 「需要全屏按钮」) and, beside it,
 *     the feed card's button for the subtitles (phase1607);
 *   · one continuous line along the foot, as on the feed card (phase1084):
 *     the film's progress, which a touch moves; among the photos, how far
 *     through them.
 *
 * Gone with it: the thumbs-down, the count beside Photos and the "3 / 51"
 * over them, the bar cut into the film's parts with their names under it
 * (phase578), the sound disc over a photo, and the page that covered the
 * hero when the film ended — the film now ends on the photos (it loops when
 * there are none). The page opens on its photos (phase1085).
 *
 * The discs are the feed card's own, in its order and on the same line across
 * the screen (phase401, owner: 「explore 界面里的分享和声音按键要和feed里保持一致」).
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
	type GestureResponderEvent,
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Text as NativeText,
	Platform,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBackKey } from "../../lib/back-key";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { awayDistance } from "../../lib/community/explore";
import { SUBTITLE_SIZE } from "../../lib/feed/subtitles";
import { useSubtitles } from "../../lib/lang/use-subtitles";
import { androidFilmBuffer } from "../../lib/media/buffer";
import { setMuted } from "../../lib/media/mute";
import { letGo, takeOver } from "../../lib/media/one-player";
import { portraitFrame } from "../../lib/media/portrait";
import { useFilmWatch } from "../../lib/usage/use-film-watch";
import { useSoundStore } from "../../state/sound";
import { useSubtitlesStore } from "../../state/subtitles";
import { GUTTER } from "../../theme/feed-page";
import { explore, fonts, redline } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import { FrameCredit } from "../FrameCredit";
import { Text } from "../Text";
import {
	CORNER_DISC,
	CORNER_GAP,
	CORNER_INSET,
	CardCorner,
	PortraitAsk,
} from "../cards/CardCorner";
import { PinIcon } from "../cards/CommunityFace";
import { SubtitlesDisc, useSubtitlesNote } from "../cards/SubtitlesDisc";
import { BackDisc } from "../page-bar/PageBar";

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
	onBack: () => void;
	/** The heart: a like and a save (`state/verdict.ts`). */
	onToggleSave: () => void;
	/** Absent for a page with no public link to share. Every page has one since phase335. */
	onShare?: () => void;
	/**
	 * The way to the place on the map, a word on the film's glass before the
	 * discs (phase1111). It stood on the name band from phase795 (owner,
	 * 2026-12-08: Map there, not on the film) until the band's place went to
	 * the deck's button: owner, 2026-12-21, C on `/demos/place-name-band-v2`,
	 * the word kept (「map不用变化」, v3).
	 */
	map?: { onPress: () => void; label: string };
	/**
	 * The agent whose Spotlight is playing (phase515) — the feed card's tag,
	 * under the row. Absent for Percho's own film.
	 */
	agent?: { name: string; photoUrl: string | null; onPress: () => void };
	/**
	 * The film carries the agent's talking portrait (phase475). The hero is
	 * shorter than the film, and centred the circle rose under the status bar
	 * and the row (phase858): the film is lowered until the circle clears the
	 * row, and the circle is the agent's button, "Ask <name>" under it, as on
	 * the feed card (phase500).
	 */
	portrait?: boolean;
	/**
	 * Figures are burned into the film (a city's): at the whole screen it is
	 * drawn so that none is trimmed at the side (`figureFrame`).
	 */
	figures?: boolean;
	/**
	 * Name the place on screen, and how far it is — the feed card's label
	 * (phase570), on a photo too, beside Back since phase1087 (owner: 「位置距离
	 * 放到返回键右侧」; it was at the lower left from phase573). A buyer who
	 * opens a shared link on this page never saw the card.
	 */
	showPlace?: boolean;
	/**
	 * The place's photos as stills (phase572). With a film they are the other
	 * half of the Photos · Video switch at the lower right, and are paged
	 * through here, in the film's own frame (phase573, owner: 「photos 和video
	 * 可以自由切换… 不要到另一个页面了」). Absent or empty when there are none.
	 */
	photos?: readonly CommunityPhotoDTO[];
	/**
	 * Open on the photos, the film a tap away on the switch (phase1085; owner,
	 * 2026-12-21: 「explore里还要播放视频吗 还是直接放照片」). Whoever reaches a
	 * place's page has, since phase1083, come through its film; the page is
	 * for its figures, and a film starting over with its sound talked over
	 * them. False where the film is what was asked for — one picked from the
	 * page's own row of videos. With no photos the film plays, as before.
	 */
	photosFirst?: boolean;
	/**
	 * A still was tapped (phase574, owner: 「点一下看大图」): the page opens
	 * the whole photo over itself (`PhotoViewer`).
	 */
	onOpenPhoto?: (index: number) => void;
	/**
	 * The film at the whole screen, in place (phase677, redone in phase680:
	 * 「把 Explore 页的视频原地放大 - 要显示location和distance」). The page owns
	 * the height; the hero draws the way in — a disc with four corners over
	 * the switch, the top row's dark glass since phase1087 (it was the feed
	 * card's white disc) — and while it is on, back and the same disc are the
	 * way out.
	 */
	expanded?: boolean;
	onToggleExpand?: () => void;
	/** The place's name over where it is, drawn at the whole screen only. */
	title?: { name: string; where?: string };
	/**
	 * The film's subtitles (phase990), at the lower left, the switch beside
	 * them on the same line (phase1087, owner: 「video字幕和他们在同一排 字体15
	 * 和feed保持一致」). Only for Percho's own film; switched off, none are
	 * shown and their button stays.
	 */
	subtitles?: readonly FilmSubtitle[];
	/** The same in the buyer's language, where the film has them in it (phase1593). */
	said?: readonly FilmSubtitle[];
	/**
	 * Who took each Google photo the film shows (phase1067), credited at the
	 * frame's lower right while it is on screen. Always shown, not a setting.
	 */
	frameCredits?: readonly FilmSubtitle[];
}

/** How far up from its foot a film short of the screen's begins to go dark. */
const FOOT_MELT = 72;

/** Air between the row's foot and a talking portrait's circle. */
const PORTRAIT_CLEAR = 10;

/** Where each corner of the disc's frame sits, and which two sides draw it. */
const CORNER_AT = {
	TL: { top: 0, left: 0 },
	TR: { top: 0, right: 0 },
	BL: { bottom: 0, left: 0 },
	BR: { bottom: 0, right: 0 },
} as const;
const CORNER_SIDES = {
	TL: { borderTopWidth: 2, borderLeftWidth: 2 },
	TR: { borderTopWidth: 2, borderRightWidth: 2 },
	BL: { borderBottomWidth: 2, borderLeftWidth: 2 },
	BR: { borderBottomWidth: 2, borderRightWidth: 2 },
} as const;
/** Turned to face the middle, a corner is drawn as its opposite. */
const CORNER_FACING = { TL: "BR", TR: "BL", BL: "TR", BR: "TL" } as const;

/** Playback ticks every 0.25s — the same cadence the feed card's bar uses. */
const TIME_UPDATE_INTERVAL_S = 0.25;

/**
 * After a seek, how long a tick far from where it was asked to go is taken
 * for a stale one. A seek is a request, not a jump: for a tick or two the
 * player still reports the pre-seek position, which would flick the line
 * back to where the buyer just left (CardVideo has the long version).
 */
const SEEK_HOLD_MS = 1500;
/** A tick this close to the seek's target, in seconds, is the seek landing. */
const SEEK_LANDED_S = 1.5;

/** The line along the foot: its weight, how far up, and the band a finger gets. */
const LINE_H = 3;
const LINE_BOTTOM = 12;
const LINE_HIT = 28;
/** Line → the bottom row. */
const FOOT_GAP = 10;
/** A film with no subtitles; one array, so its lines are not laid at every tick. */
const NO_WORDS: readonly FilmSubtitle[] = [];
/** The subtitle's line, which the switch's words share. */
const SUBTITLE_LINE = 20;
/** The full-screen disc: the top row's 36, a size down. */
const FULL_DISC = 32;

/** Which place a 0..1 position falls in; 0 for a film with none. */
function placeIndexAt(ratio: number, segments: readonly TourSegment[]): number {
	for (let i = 0; i < segments.length; i++) {
		if (ratio <= (segments[i]?.endFraction ?? 1)) return i;
	}
	return Math.max(0, segments.length - 1);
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
	onEnd,
	frame,
}: {
	url: string;
	watchId?: string;
	width: number;
	height: number;
	segments: readonly TourSegment[];
	/** Called on every tick with the place on screen and the film's 0..1 position. */
	onActiveChange: (index: number, ratio: number) => void;
	/** Set here: go to a 0..1 position in the film. */
	seekRef: MutableRefObject<((fraction: number) => void) | null>;
	/** Another page is over this one: the film and its sound wait. */
	suspended: boolean;
	/** The film ran out; it is rewound and waits. Absent: it loops. */
	onEnd?: () => void;
	/** Where the film lands when it is not simply centred (`portraitFrame`, `figureFrame`). */
	frame?: FilmFrame;
}) {
	const soundOn = useSoundStore((s) => s.soundOn);
	const player = useVideoPlayer(url, (p) => {
		p.loop = !onEnd;
		p.muted = !soundOn;
		p.timeUpdateEventInterval = TIME_UPDATE_INTERVAL_S;
		takeOver(p, "explore film");
		p.play();
	});
	const hold = useRef<{ at: number; until: number } | null>(null);
	useFilmWatch(player, watchId, "page", true);
	// Android holds a player's buffer on a heap with a ceiling (`buffer.ts`).
	useEffect(() => {
		if (Platform.OS !== "android") return;
		player.bufferOptions = androidFilmBuffer(true);
	}, [player]);

	useEffect(() => {
		setMuted(player, !soundOn);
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

	// The line's seek. `seekBy`, not `player.currentTime = …`: on an HLS
	// source the setter seeks with zero tolerance and a slow seek is abandoned
	// silently (DEVLOG 2026-08-23). Nearest keyframe is fine for a finger.
	useEffect(() => {
		seekRef.current = (fraction) => {
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const at = Math.min(Math.max(fraction, 0), 0.999);
			player.seekBy(at * dur - player.currentTime);
			hold.current = { at, until: Date.now() + SEEK_HOLD_MS };
			onActiveChange(placeIndexAt(at, segments), at);
		};
		return () => {
			seekRef.current = null;
		};
	}, [player, segments, seekRef, onActiveChange]);

	// Every tick, with or without the film's places: the line needs it.
	useEffect(() => {
		const sub = player.addListener("timeUpdate", ({ currentTime }) => {
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const at = currentTime / dur;
			const h = hold.current;
			if (h) {
				const landed = Math.abs(at - h.at) * dur < SEEK_LANDED_S;
				if (Date.now() < h.until && !landed) return;
				hold.current = null;
			}
			onActiveChange(placeIndexAt(at, segments), at);
		});
		return () => sub.remove();
	}, [player, segments, onActiveChange]);

	// The end: back to the start, waiting, and the page told (it shows the
	// photos). Only when it does not loop.
	useEffect(() => {
		if (!onEnd) return;
		const sub = player.addListener("playToEnd", () => {
			player.pause();
			player.seekBy(-player.currentTime);
			onEnd();
		});
		return () => sub.remove();
	}, [player, onEnd]);

	if (frame) {
		return (
			<View style={{ width, height, overflow: "hidden" }}>
				<VideoView
					player={player}
					style={{
						position: "absolute",
						left: frame.left,
						top: frame.top,
						width: frame.width,
						height: frame.height,
					}}
					contentFit="cover"
					nativeControls={false}
				/>
				{/* Short of the foot, the film goes down into the dark under it. */}
				{frame.top + frame.height < height && (
					<LinearGradient
						colors={["rgba(11,15,17,0)", explore.overlayBg]}
						style={{
							position: "absolute",
							left: 0,
							right: 0,
							top: frame.top + frame.height - FOOT_MELT,
							height: FOOT_MELT + 1,
						}}
						pointerEvents="none"
					/>
				)}
			</View>
		);
	}
	return (
		<VideoView
			player={player}
			style={{ width, height }}
			contentFit="cover"
			nativeControls={false}
		/>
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
		onBack,
		onToggleSave,
		onShare,
		map,
		agent,
		portrait = false,
		figures = false,
		showPlace = false,
		photos,
		photosFirst = false,
		onOpenPhoto,
		expanded = false,
		onToggleExpand,
		title,
		subtitles,
		said,
		frameCredits,
	} = props;
	const insets = useSafeAreaInsets();
	const frame =
		videoUrl && portrait
			? portraitFrame(
					width,
					height,
					insets.top + CORNER_INSET + CORNER_DISC + PORTRAIT_CLEAR,
				)
			: undefined;
	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);
	const [activeIndex, setActiveIndex] = useState(0);
	const [ratio, setRatio] = useState(0);
	const onTick = useCallback((index: number, at: number) => {
		setActiveIndex(index);
		setRatio(at);
	}, []);
	const seekRef = useRef<((fraction: number) => void) | null>(null);
	const pageFocused = useIsFocused();

	// Without a film the photos have the frame to themselves (phase1554); the
	// switch needs both halves.
	const stills = photos && photos.length > 0 ? photos : null;
	const [mode, setMode] = useState<"video" | "photos">(
		photosFirst || !videoUrl ? "photos" : "video",
	);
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
	const subtitlesOn = useSubtitlesStore((s) => s.subtitlesOn);
	/** How wide the line is beside the switch on this phone, once laid out. */
	const [wordRoom, setWordRoom] = useState(0);
	const words = useSubtitles(subtitles ?? NO_WORDS, said, wordRoom);
	const toggleSubtitles = useSubtitlesStore((s) => s.toggle);
	/** The film has words to show here: their line and their button are drawn. */
	const captioned = !!videoUrl && !showingPhotos && words.length > 0;
	const spoken =
		captioned && subtitlesOn ? (subtitleAt(words, ratio)?.text ?? "") : "";
	const subtitlesNote = useSubtitlesNote();
	const credit =
		videoUrl && !showingPhotos && frameCredits && frameCredits.length > 0
			? subtitleAt(frameCredits, ratio)?.text
			: undefined;
	const onPhotoScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (stills && next !== photoIndex && next >= 0 && next < stills.length) {
			setPhotoIndex(next);
		}
	};

	// A tap on the film holds it, and another lets it go (phase681; owner:
	// 「点击视频应该可以暂停 而不是全屏，只有点击放大按钮才这样」).
	const [paused, setPaused] = useState(false);
	useBackKey(Boolean(expanded && onToggleExpand), () => onToggleExpand?.());
	// The film's end is the photos when there are some (phase1087) — at the
	// whole screen too, which it leaves. With none it loops.
	const onEnd = useCallback(() => {
		if (expanded) onToggleExpand?.();
		setMode("photos");
	}, [expanded, onToggleExpand]);

	// A finger on the line along the foot: where it is, 0..1, while it is down.
	// The film is asked to go there when it lifts, as on the feed card.
	const [dragAt, setDragAt] = useState<number | null>(null);
	const lineWidth = width - 24;
	const along = (e: GestureResponderEvent) =>
		Math.min(Math.max(e.nativeEvent.locationX / lineWidth, 0), 1);
	const scrubs = !!videoUrl && !showingPhotos;
	const lineAt =
		dragAt ??
		(showingPhotos && stills ? (photoIndex + 1) / stills.length : ratio);
	const hasLine = showingPhotos ? (stills?.length ?? 0) > 1 : !!videoUrl;

	// At the whole screen the foot clears the home indicator.
	const lift = expanded ? insets.bottom : 0;

	return (
		<View style={{ width, height, backgroundColor: explore.overlayBg }}>
			{videoUrl ? (
				<Pressable
					onPress={() => setPaused((was) => !was)}
					accessibilityRole="button"
					accessibilityLabel={paused ? "Play" : "Pause"}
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
						suspended={!pageFocused || showingPhotos || paused}
						{...(stills ? { onEnd } : {})}
						{...(frame
							? { frame }
							: figures
								? { frame: figureFrame(width, height) }
								: {})}
					/>
				</Pressable>
			) : heroUrl ? (
				<Image
					source={{ uri: heroUrl }}
					style={{ width, height }}
					resizeMode="cover"
					// Android: decoded at the size drawn (`CardPhoto`).
					resizeMethod="resize"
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
								// Android: decoded at the size drawn (`CardPhoto`).
								resizeMethod="resize"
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

			{paused && !showingPhotos && (
				<View style={styles.pausedWrap} pointerEvents="none">
					<View style={styles.pausedDisc}>
						<View style={styles.pausedGlyph} />
					</View>
				</View>
			)}

			{frame && agent && !showingPhotos && (
				<PortraitAsk
					agent={agent}
					style={{
						position: "absolute",
						top: frame.circleTop,
						right: Math.max(0, frame.circleRight - frame.circleSize / 8),
						width: frame.circleSize * 1.25,
						alignItems: "center",
					}}
					circleStyle={{ width: frame.circleSize, height: frame.circleSize }}
				/>
			)}

			{/* The top row: Back, the place on screen, and the feed card's discs. */}
			<View style={[styles.nav, { top: insets.top + CORNER_INSET }]}>
				{/* The page bar's disc on the film's glass (phase915), not a "←". */}
				<View style={styles.navSide}>
					<BackDisc
						onPress={expanded && onToggleExpand ? onToggleExpand : onBack}
						tone="onPhoto"
					/>
				</View>
				{/* The feed card's label — the distance, then the place — on the
				    discs' middle line, as on the card (phase1087, owner: 「位置距离
				    放到返回键右侧」). A long name is what gets cut. */}
				<View style={styles.navPlace} pointerEvents="none">
					{!!place?.name && (
						<View style={styles.placePill}>
							<PinIcon />
							{!!awayDistance(place.distance) && (
								<>
									<Text style={styles.placeDistance}>{place.distance}</Text>
									<View style={styles.placeRule} />
								</>
							)}
							<Text style={styles.placeName} numberOfLines={1}>
								{place.name}
							</Text>
						</View>
					)}
				</View>
				{map && (
					<View style={[styles.navSide, styles.mapSide]}>
						<Pressable
							onPress={map.onPress}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel={map.label}
							style={({ pressed }) => [
								styles.placePill,
								pressed && styles.pressed,
							]}
						>
							<Text style={styles.placeName}>Map</Text>
						</Pressable>
					</View>
				)}
				{/* Sound is the global setting, so muting here mutes the feed too;
				    only while the film plays — not over a photo (phase1087). */}
				<CardCorner
					inline
					{...(videoUrl && !showingPhotos
						? { sound: { on: soundOn, onPress: toggleSound } }
						: {})}
					save={{ saved, onPress: onToggleSave }}
					{...(onShare ? { share: { onPress: onShare } } : {})}
					{...(agent && !frame ? { agent } : {})}
				/>
			</View>

			{/* The bottom row: the subtitle, and at the right the switch with the
			    way to the whole screen over it (phase1087). At the whole screen
			    the place's own name and town sit over the subtitle, as the
			    card's do — the page's headline is off the screen. */}
			<View
				style={[
					styles.foot,
					{ bottom: LINE_BOTTOM + LINE_H + FOOT_GAP + lift },
				]}
				pointerEvents="box-none"
			>
				<View
					style={styles.footLeft}
					pointerEvents="none"
					onLayout={(e) => setWordRoom(e.nativeEvent.layout.width)}
				>
					{expanded && title && (
						<View style={styles.titleBlock}>
							<Text style={styles.titleName} numberOfLines={1}>
								{title.name}
							</Text>
							{!!title.where && (
								<Text style={styles.titleWhere} numberOfLines={1}>
									{title.where}
								</Text>
							)}
						</View>
					)}
					{captioned && (
						// One line, as on the card (phase997). The place is kept with
						// the subtitles off: their button answers in it.
						<View style={styles.subtitleBox}>
							{!spoken && subtitlesNote ? (
								<Text style={styles.subtitle} numberOfLines={1}>
									{subtitlesNote}
								</Text>
							) : (
								<NativeText
									style={styles.subtitle}
									numberOfLines={1}
									adjustsFontSizeToFit
									minimumFontScale={0.8}
									accessibilityLiveRegion="polite"
								>
									{spoken}
								</NativeText>
							)}
						</View>
					)}
				</View>
				<View style={styles.footRight} pointerEvents="box-none">
					{videoUrl && !showingPhotos && (
						// The film's two buttons side by side (phase1607; owner,
						// 2026-12-31: 「小区详情页顶部那个片子也可以加同样的这个 CC」).
						// Not over the words, as on the card: this frame is shorter,
						// and a city film's printed figures stand there; they end at
						// 76% of the width (`figureFrame`), left of both.
						<View style={styles.filmDiscs}>
							{captioned && (
								<SubtitlesDisc
									on={subtitlesOn}
									onPress={toggleSubtitles}
									size={FULL_DISC}
								/>
							)}
							{onToggleExpand && (
								<Pressable
									onPress={onToggleExpand}
									hitSlop={8}
									accessibilityRole="button"
									accessibilityLabel={
										expanded ? "Back to the page" : "Watch the tour full screen"
									}
									style={({ pressed }) => [
										styles.fullDisc,
										pressed && styles.pressed,
									]}
								>
									{/* Four corners of a frame; turned to face the middle for "back". */}
									<View style={styles.corners}>
										{(["TL", "TR", "BL", "BR"] as const).map((at) => (
											<View
												key={at}
												style={[
													styles.corner,
													CORNER_AT[at],
													CORNER_SIDES[expanded ? CORNER_FACING[at] : at],
												]}
											/>
										))}
									</View>
								</Pressable>
							)}
						</View>
					)}
					{stills && videoUrl && (
						// Two words, the chosen one white and underlined — no box
						// ("A" off `/demos/explore-hero-v3`).
						<View style={styles.switch} accessibilityRole="tablist">
							{(["photos", "video"] as const).map((m) => {
								const on = mode === m;
								return (
									<Pressable
										key={m}
										onPress={() => setMode(m)}
										hitSlop={{ top: 12, bottom: 12, left: 7, right: 7 }}
										accessibilityRole="tab"
										accessibilityState={{ selected: on }}
									>
										<Text
											style={[styles.switchWord, on && styles.switchWordOn]}
										>
											{m === "video" ? "Video" : "Photos"}
										</Text>
										{on && <View style={styles.switchMark} />}
									</Pressable>
								);
							})}
						</View>
					)}
				</View>
			</View>

			{/* One line along the foot, as on the feed card (phase1084). */}
			{hasLine && (
				<View
					style={[
						styles.lineBand,
						{ bottom: LINE_BOTTOM - (LINE_HIT - LINE_H) / 2 + lift },
					]}
					accessibilityLabel={showingPhotos ? undefined : "Tour progress"}
					{...(scrubs
						? {
								onStartShouldSetResponder: () => true,
								onMoveShouldSetResponder: () => true,
								onResponderTerminationRequest: () => false,
								onResponderGrant: (e: GestureResponderEvent) =>
									setDragAt(along(e)),
								onResponderMove: (e: GestureResponderEvent) =>
									setDragAt(along(e)),
								onResponderRelease: (e: GestureResponderEvent) => {
									seekRef.current?.(along(e));
									setDragAt(null);
								},
								onResponderTerminate: () => setDragAt(null),
							}
						: { pointerEvents: "none" as const })}
				>
					<View style={styles.lineTrack} pointerEvents="none">
						<View style={[styles.lineFill, { width: `${lineAt * 100}%` }]} />
					</View>
				</View>
			)}

			{/* Who took the photo on screen — Google asks for the author wherever
			    its photo is shown (phase1067) — under the line at the right: the
			    film's frame as the feed card says it, a still as it always was. */}
			{!showingPhotos && (
				<FrameCredit
					author={credit}
					style={{ right: 14, bottom: expanded ? Math.max(2, lift - 20) : 1 }}
				/>
			)}
			{showingPhotos && !!photo?.credit && (
				<Text
					style={[
						styles.credit,
						{ bottom: expanded ? Math.max(2, lift - 20) : 1 },
					]}
					numberOfLines={1}
					pointerEvents="none"
				>
					Photo: {photo.credit}
				</Text>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	topWash: { position: "absolute", top: 0, left: 0, right: 0, height: 110 },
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
		alignItems: "flex-start",
	},
	/** Back, centred on the discs' line — the agent's tag may hang under them. */
	navSide: { height: CORNER_DISC, justifyContent: "center" },
	/** Map, between the place's label and the discs. */
	mapSide: { marginRight: CORNER_GAP },
	/** The label between Back and the discs, on the same middle line. */
	navPlace: {
		flex: 1,
		minWidth: 0,
		height: CORNER_DISC,
		justifyContent: "center",
		alignItems: "flex-start",
		marginHorizontal: CORNER_GAP,
	},
	/** The feed card's place label (`CommunityFace`), same glass and type. */
	placePill: {
		maxWidth: "100%",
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
	pressed: { opacity: 0.7 },
	/** The bottom row: the subtitle at the left, the switch at the right. */
	foot: {
		position: "absolute",
		left: 12,
		right: 12,
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 12,
	},
	footLeft: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 8 },
	footRight: { alignItems: "flex-end", gap: 10 },
	filmDiscs: { flexDirection: "row", gap: CORNER_GAP },
	/** The subtitles, as the feed card draws them (phase990). */
	subtitleBox: { minHeight: SUBTITLE_LINE, justifyContent: "flex-end" },
	subtitle: {
		// The app's display serif (owner's pick C off `/demos/film-subtitles-v9`,
		// 2026-12-13: 「辨识度不高」 in the labels' own face), at 15 pt since
		// 2026-12-20 so a line holds more (`/demos/film-subtitles-v11`). The
		// lines are laid to this face and size in `lib/feed/subtitles.ts`.
		fontFamily: fonts.display,
		fontSize: SUBTITLE_SIZE,
		lineHeight: SUBTITLE_LINE,
		fontWeight: "600",
		color: "#FFFFFF",
		textShadowColor: "rgba(0,0,0,0.85)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},
	/** Photos · Video: two words on the subtitle's line, 13 pt to its 15. */
	switch: { flexDirection: "row", gap: 14 },
	switchWord: {
		fontFamily: fonts.ui,
		fontSize: 13,
		lineHeight: SUBTITLE_LINE,
		fontWeight: "600",
		color: "rgba(255,255,255,0.6)",
		textShadowColor: "rgba(0,0,0,0.7)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},
	switchWordOn: { color: "#FFFFFF" },
	switchMark: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: -1,
		height: 2,
		borderRadius: 1,
		backgroundColor: "#FFFFFF",
	},
	/** The way to the whole screen: the top row's dark glass, a size down. */
	fullDisc: {
		width: FULL_DISC,
		height: FULL_DISC,
		borderRadius: FULL_DISC / 2,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: redline.photoPill,
	},
	/** Four corners of a frame, drawn from borders: the glyph font has none. */
	corners: { width: 15, height: 15 },
	corner: {
		position: "absolute",
		width: 6,
		height: 6,
		borderColor: explore.onMedia,
	},
	/** The line's touch band: the line in its middle, a finger's height round it. */
	lineBand: {
		position: "absolute",
		left: 12,
		right: 12,
		height: LINE_HIT,
		justifyContent: "center",
	},
	lineTrack: {
		height: LINE_H,
		borderRadius: LINE_H / 2,
		backgroundColor: "rgba(255,255,255,0.28)",
		overflow: "hidden",
	},
	lineFill: {
		height: LINE_H,
		borderRadius: LINE_H / 2,
		backgroundColor: "#FFFFFF",
	},
	/** `FrameCredit`'s faint type. */
	credit: {
		position: "absolute",
		right: 14,
		maxWidth: "70%",
		fontFamily: fonts.ui,
		fontSize: 9,
		lineHeight: 11,
		color: "rgba(255,255,255,0.4)",
		textShadowColor: "rgba(0,0,0,0.25)",
		textShadowOffset: { width: 0, height: 0.5 },
		textShadowRadius: 1,
	},
	titleBlock: { gap: 1 },
	titleName: {
		fontFamily: fonts.ui,
		fontSize: 24,
		fontWeight: "800",
		color: explore.onMedia,
	},
	titleWhere: { fontFamily: fonts.ui, fontSize: 15, color: explore.onMediaDim },
	pausedWrap: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		alignItems: "center",
		justifyContent: "center",
	},
	pausedDisc: {
		width: 64,
		height: 64,
		borderRadius: 32,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: redline.photoPill,
	},
	/** A play triangle, from borders. */
	pausedGlyph: {
		marginLeft: 5,
		borderTopWidth: 11,
		borderBottomWidth: 11,
		borderLeftWidth: 18,
		borderTopColor: "transparent",
		borderBottomColor: "transparent",
		borderLeftColor: explore.onMedia,
	},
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
