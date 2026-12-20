import { type FilmSubtitle, subtitleAt } from "@percho/shared/subtitles";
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
import { router, useIsFocused } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import {
	type MutableRefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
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
import { useCommunityAround } from "../../hooks/use-community-around";
import type { AroundLevel } from "../../lib/community/around";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import {
	AROUND_CITY_TAP_TARGET,
	AROUND_MAP_TAP_TARGET,
	AROUND_OPEN_TAP_TARGET,
	AROUND_PHOTOS_TAP_TARGET,
	AROUND_REGION_TAP_TARGET,
	AROUND_REPLAY_TAP_TARGET,
	AROUND_RESOURCES_TAP_TARGET,
	aroundLinkUrl,
	aroundPlaceId,
} from "../../lib/gesture/tap-slot";
import { letGo, takeOver } from "../../lib/media/one-player";
import { type PortraitFrame, portraitFrame } from "../../lib/media/portrait";
import { sessionHold } from "../../lib/media/session-hold-clip";
import { openLink } from "../../lib/open-link";
import { useFilmWatch } from "../../lib/usage/use-film-watch";
import type { AroundMode } from "../../state/around";
import { useSoundStore } from "../../state/sound";
import { useSubtitlesStore } from "../../state/subtitles";
import { GUTTER } from "../../theme/feed-page";
import { colors, explore, fonts, redline } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import { FrameCredit } from "../FrameCredit";
import {
	CORNER_DISC,
	CORNER_GAP,
	CORNER_INSET,
	CardCorner,
	PortraitAsk,
} from "../cards/CardCorner";
import { PinIcon } from "../cards/CommunityFace";
import { BackDisc } from "../page-bar/PageBar";
import { AroundPage } from "./AroundPage";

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
	 * The film carries the agent's talking portrait (phase475). The hero is
	 * shorter than the film, and centred the circle rose under the status bar
	 * and the row (phase858): the film is lowered until the circle clears the
	 * row, and the circle is the agent's button, "Ask <name>" under it, as on
	 * the feed card (phase500).
	 */
	portrait?: boolean;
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
	 * The film at the whole screen, in place (phase677, redone in phase680:
	 * 「把 Explore 页的视频原地放大 - 要显示location和distance」). The page owns
	 * the height; the hero draws the way in — the feed card's white disc at
	 * the lower right, four corners in it, or a tap on the film — and while it
	 * is on, back and the same disc are the way out. phase677's way in was a
	 * small glass box (「太不明显了 … 搞成四个角那种 换一个位置」); phase679 opened
	 * the feed card on its own page instead, which was not what he meant.
	 */
	expanded?: boolean;
	onToggleExpand?: () => void;
	/** The place's name over where it is, drawn at the whole screen only. */
	title?: { name: string; where?: string };
	/**
	 * The community whose places close the film — the feed card's page after
	 * the film, photos and map (`AroundPage`), at either size (phase681;
	 * owner: 「小屏幕 以及大屏幕 的最后结尾要和feed里保持一样」). `body`: the
	 * film playing is the cut without its end card, as on the card. Absent for
	 * a Spotlight. `scope`: the place is a city (phase714), read by its slug.
	 */
	aroundOf?: { slug: string; body: boolean; scope?: "city" };
	/**
	 * The film's subtitles (phase990), over the place label at the lower left,
	 * as the feed card shows them where its name was. Only for Percho's own
	 * film; switched off in Settings, none are shown.
	 */
	subtitles?: readonly FilmSubtitle[];
	/**
	 * Who took each Google photo the film shows (phase1067), credited at the
	 * frame's lower right while it is on screen. Always shown, not a setting.
	 */
	frameCredits?: readonly FilmSubtitle[];
}

/** Air between the row's foot and a talking portrait's circle. */
const PORTRAIT_CLEAR = 10;

/** A touch on the page after the film that moved less than this was a tap. */
const TAP_SLOP = 10;

/** Where each corner of the disc's frame sits, and which two sides draw it. */
const CORNER_AT = {
	TL: { top: 0, left: 0 },
	TR: { top: 0, right: 0 },
	BL: { bottom: 0, left: 0 },
	BR: { bottom: 0, right: 0 },
} as const;
const CORNER_SIDES = {
	TL: { borderTopWidth: 2.5, borderLeftWidth: 2.5 },
	TR: { borderTopWidth: 2.5, borderRightWidth: 2.5 },
	BL: { borderBottomWidth: 2.5, borderLeftWidth: 2.5 },
	BR: { borderBottomWidth: 2.5, borderRightWidth: 2.5 },
} as const;
/** Turned to face the middle, a corner is drawn as its opposite. */
const CORNER_FACING = { TL: "BR", TR: "BL", BL: "TR", BR: "TL" } as const;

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
	stopAt,
	onStop,
	frame,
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
	/** Where, 0..1, to say the film is over (`onStop`); the caller suspends it. */
	stopAt?: number;
	onStop?: () => void;
	/** Where the film lands when it is not simply centred (`portraitFrame`). */
	frame?: PortraitFrame;
}) {
	const soundOn = useSoundStore((s) => s.soundOn);
	// A page opened straight from a link can hold the app's first film: it
	// waits for the audio session as the feed's does (`lib/media/session-hold.ts`).
	const sessionReady = useSyncExternalStore(
		sessionHold.subscribe,
		sessionHold.ready,
	);
	useEffect(() => {
		sessionHold.request();
	}, []);
	const player = useVideoPlayer(sessionReady ? url : null, (p) => {
		p.loop = true;
		p.muted = !soundOn;
		p.timeUpdateEventInterval = TIME_UPDATE_INTERVAL_S;
		takeOver(p, "explore film");
		p.play();
	});
	const hold = useRef<{ index: number; until: number } | null>(null);
	useFilmWatch(player, watchId, "page", true);
	useEffect(() => {
		const sub = player.addListener("timeUpdate", ({ currentTime }) =>
			sessionHold.playedTo(currentTime),
		);
		return () => sub.remove();
	}, [player]);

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
			if (stopAt !== undefined && currentTime / dur >= stopAt) onStop?.();
		});
		return () => sub.remove();
	}, [player, segments, onActiveChange, stopAt, onStop]);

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
		hidden,
		onBack,
		onToggleSave,
		onToggleHide,
		onShare,
		agent,
		portrait = false,
		showPlace = false,
		photos,
		onOpenPhoto,
		chipClasses = false,
		expanded = false,
		onToggleExpand,
		title,
		aroundOf,
		subtitles,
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
	const subtitlesOn = useSubtitlesStore((s) => s.subtitlesOn);
	const spoken =
		videoUrl &&
		subtitlesOn &&
		!showingPhotos &&
		subtitles &&
		subtitles.length > 0
			? { text: subtitleAt(subtitles, ratio)?.text ?? "" }
			: null;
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

	// The film as a bar in segments, one per group, each filling as its part
	// plays, with the names under it (phase578, owner's pick "B" off
	// `/demos/explore-film-controls-v1`). It was a scrolling row of pills.
	const progress = tourGroupProgress(segments, keyByIndex, ratio);

	// The page after the film. The mark is on the film that is playing: the
	// body cut's own, or the whole film's.
	const aroundSlug = aroundOf?.slug;
	const aroundScope = aroundOf?.scope;
	const around = useCommunityAround(
		aroundSlug ?? "",
		!!aroundSlug,
		aroundScope ?? "community",
	);
	const stopAt =
		around && around.kinds.length > 0
			? aroundOf?.body
				? around.endCardAt
				: around.wholeEndCardAt
			: undefined;
	// A tap on the film holds it, and another lets it go (phase681; owner:
	// 「点击视频应该可以暂停 而不是全屏，只有点击放大按钮才这样」).
	const [paused, setPaused] = useState(false);
	const [ended, setEnded] = useState(false);
	const onStop = useCallback(() => setEnded(true), []);
	const [aroundMode, setAroundMode] = useState<AroundMode>("photos");
	// A city's map: the city itself first, or the metro round it.
	const [aroundLevel, setAroundLevel] = useState<AroundLevel>("city");
	const watchAgain = () => {
		seekRef.current?.(0);
		setAroundMode("photos");
		setEnded(false);
	};
	const showAround = ended && !!around;
	/*
	 * `AroundPage`'s controls arm a target on touch start and expect the feed
	 * to act on release if the touch was a tap. There is no feed here: the
	 * target waits in `armed`, and the frame around the page acts on a touch
	 * that ended where it began (a drag is the page scrolling).
	 */
	const armed = useRef<string | null>(null);
	const touchAt = useRef<{ x: number; y: number } | null>(null);
	const arm = (target: string) => () => {
		armed.current = target;
	};
	const onAroundTap = (target: string) => {
		if (target === AROUND_PHOTOS_TAP_TARGET) return setAroundMode("photos");
		if (target === AROUND_MAP_TAP_TARGET) return setAroundMode("map");
		if (target === AROUND_RESOURCES_TAP_TARGET)
			return setAroundMode("resources");
		const link = aroundLinkUrl(target);
		if (link !== null) return void openLink(link);
		if (target === AROUND_REPLAY_TAP_TARGET) return watchAgain();
		if (target === AROUND_CITY_TAP_TARGET) return setAroundLevel("city");
		if (target === AROUND_REGION_TAP_TARGET) return setAroundLevel("region");
		if (!aroundSlug) return;
		// A city's map opens in its scope, on the view this page was showing.
		const params = aroundScope
			? { slug: aroundSlug, scope: aroundScope }
			: { slug: aroundSlug };
		if (target === AROUND_OPEN_TAP_TARGET) {
			router.push({
				pathname: "/around/[slug]",
				params: aroundScope ? { ...params, level: aroundLevel } : params,
			});
			return;
		}
		const place = aroundPlaceId(target);
		if (place !== null) {
			router.push({
				pathname: "/around/[slug]",
				params: { ...params, place },
			});
		}
	};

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
						suspended={!pageFocused || showingPhotos || showAround || paused}
						{...(stopAt !== undefined ? { stopAt, onStop } : {})}
						{...(frame ? { frame } : {})}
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

			{paused && !showingPhotos && !showAround && (
				<View style={styles.pausedWrap} pointerEvents="none">
					<View style={styles.pausedDisc}>
						<View style={styles.pausedGlyph} />
					</View>
				</View>
			)}

			{showAround && around && (
				<View style={StyleSheet.absoluteFill}>
					<View
						style={StyleSheet.absoluteFill}
						onTouchStart={(e) => {
							touchAt.current = {
								x: e.nativeEvent.pageX,
								y: e.nativeEvent.pageY,
							};
						}}
						onTouchCancel={() => {
							armed.current = null;
						}}
						onTouchEnd={(e) => {
							const target = armed.current;
							const from = touchAt.current;
							armed.current = null;
							if (!target || !from) return;
							const moved = Math.hypot(
								e.nativeEvent.pageX - from.x,
								e.nativeEvent.pageY - from.y,
							);
							if (moved < TAP_SLOP) onAroundTap(target);
						}}
					>
						<AroundPage
							around={around}
							{...(heroUrl ? { poster: heroUrl } : {})}
							mode={aroundMode}
							level={aroundLevel}
							arm={arm}
							// Level with the top row, past the back button.
							top={insets.top + CORNER_INSET}
							againLeft={GUTTER + CORNER_INSET + CORNER_DISC + CORNER_GAP}
						/>
					</View>
				</View>
			)}

			{frame && agent && !showingPhotos && !showAround && (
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

			{/* Over the page after the film too: back, and the card's row — like,
			    hide, share (phase681; owner: 「还要有其他按钮 尤其是退出按钮」). */}
			<View style={[styles.nav, { top: insets.top + CORNER_INSET }]}>
				{/* The page bar's disc on the film's glass (phase915), not a "←". */}
				<BackDisc
					onPress={expanded && onToggleExpand ? onToggleExpand : onBack}
					tone="onPhoto"
				/>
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
					{...(agent && !frame ? { agent } : {})}
				/>
			</View>

			{videoUrl && onToggleExpand && !showingPhotos && (
				<Pressable
					onPress={onToggleExpand}
					hitSlop={8}
					accessibilityRole="button"
					accessibilityLabel={
						expanded ? "Back to the page" : "Watch the tour full screen"
					}
					style={({ pressed }) => [
						styles.openFilm,
						// On the white page after the film: the green, white corners.
						showAround && styles.openFilmOnPage,
						{
							bottom: showAround
								? 14 + lift
								: (strip ? 50 : 14) + (stills ? 46 : 0) + lift,
						},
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
									showAround && styles.cornerOnPage,
									CORNER_AT[at],
									CORNER_SIDES[expanded ? CORNER_FACING[at] : at],
								]}
							/>
						))}
					</View>
				</Pressable>
			)}

			{/* The photo credit (phase1067), under the strip at the lower right;
			    at the whole screen, clear of the home indicator's band. */}
			{!showAround && (
				<FrameCredit
					author={credit}
					style={{ right: 14, bottom: expanded ? Math.max(2, lift - 20) : 1 }}
				/>
			)}

			{/* Over the strip's line: the place at the left, the switch at the
			    right. Both stay put when the switch is thrown. */}
			{!showAround && (
				<View
					style={[styles.foot, { bottom: (strip ? 50 : 14) + lift }]}
					pointerEvents="box-none"
				>
					{/* The card's label: the distance, then the place, on one line.
				    At the whole screen the place's own name and town sit over it,
				    as the card's do — the page's headline is off the screen. */}
					{place?.name || (expanded && title) || spoken ? (
						<View style={styles.footLeft}>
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
							{spoken && (
								// One line, as on the card (phase997); a line's height
								// whatever is said, so the label under it stays put.
								<View style={styles.subtitleBox} pointerEvents="none">
									<Text
										style={styles.subtitle}
										numberOfLines={1}
										adjustsFontSizeToFit
										minimumFontScale={0.8}
										accessibilityLiveRegion="polite"
									>
										{spoken.text}
									</Text>
								</View>
							)}
							{!!place?.name && (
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
							)}
						</View>
					) : (
						<View />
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
			)}

			{showAround ? null : showingPhotos ? (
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
		// The back disc (32) on the line through the row's (36).
		alignItems: "center",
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
	/** The feed card's white disc (`CommunityFace` `actionDisc`), over the switch. */
	openFilm: {
		position: "absolute",
		right: 12,
		width: 48,
		height: 48,
		borderRadius: 24,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "rgba(255,255,255,0.92)",
	},
	openFilmOnPage: { backgroundColor: colors.cta },
	cornerOnPage: { borderColor: colors.bg },
	/** Four corners of a frame, drawn from borders: the glyph font has none. */
	corners: { width: 20, height: 20 },
	corner: {
		position: "absolute",
		width: 7,
		height: 7,
		borderColor: explore.ink,
	},
	footLeft: { flexShrink: 1, minWidth: 0, alignItems: "flex-start", gap: 8 },
	/** The subtitles, as the feed card draws them (phase990). */
	subtitleBox: { minHeight: 24, justifyContent: "flex-end" },
	subtitle: {
		// The app's display serif (owner's pick C off `/demos/film-subtitles-v9`,
		// 2026-12-13: 「辨识度不高」 in the labels' own face). The worker cuts
		// each line to fit this face at this size (`captions.py` `_ADVANCE`).
		fontFamily: fonts.display,
		fontSize: 19,
		lineHeight: 24,
		fontWeight: "600",
		color: "#FFFFFF",
		textShadowColor: "rgba(0,0,0,0.85)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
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
