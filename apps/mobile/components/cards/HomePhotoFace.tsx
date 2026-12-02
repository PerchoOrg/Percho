/**
 * HomePhotoFace — a home on the feed as its photos, not as a film (phase537).
 *
 * Owner, 2026-12-02, after `/demos/home-photos-v1` and `-v2`: FMLS's photos
 * may not go through any AI, so a home's film was pan and zoom over a
 * landscape photo cropped to a portrait card — under half of each picture,
 * and only 15 of ~60. This face shows them all, WHOLE, one under another, as
 * a strip that drifts up at a steady speed (「匀速滑动」, 「快一点」) until the
 * buyer touches it; from then on the strip follows the finger and stops
 * drifting (「直至手动控制」). Music plays under it — the track the home's
 * tour was cut to (「给点背景音乐」) — and until the buyer has once dragged a
 * strip, each one says it can be (「要给个hint 碰一下就手动」).
 *
 * ── One white card that carries its own facts (phase543) ────────────────────
 *
 * phase537 put price, beds · baths and square feet over the card and a foot of
 * address, community, FMLS tag, brokerage and the 13.7(e)i notice under the
 * photos. Owner on the phone: 「home card 以及上下部分现在感觉很乱 也不像一个卡片
 * 可以做滑动的」 — the facts sat in three places and only the photos moved on
 * a swipe. Off `/demos/home-design-v5` (「做！」): the card is white with a
 * hairline (a dark one 「和app整体的风格不搭」) and its foot is four lines that
 * travel with it — price and beds · baths · sqft, the address, up to three
 * highlights the server derives from the FMLS feed's fields, and the
 * brokerage with the FMLS number. The community's name is the title over the
 * card (`PlaceBlock`'s header), with Map and Share behind its "more".
 *
 * The foot is the app's green with white type (phase546). White on a white
 * page over a white tab bar, the card had no bottom: 「卡片整体下端是白色的和下面
 * 的tab混在一起 看不出是一整张卡」, and 「为啥在home这边没有看到绿色的主题颜色？」.
 *
 * FMLS on the card, as Redfin's and Zillow's result cards carry it (his
 * captures, 2026-12-02): the logo on the photo, the number and the brokerage
 * in the last line. The notice paragraph is at the foot of the home's page,
 * not here (「主要的照片浏览上没有fmls的条款」).
 *
 * Taps go through the stack's tap slot, like every face: a still tap on a
 * photo or the foot opens the home's page. The strip's own drag blocks the
 * deck's pan (as a film's scrub does), so a vertical drag never turns the
 * page and a sideways one still does.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { useVideoPlayer } from "expo-video";
import { useEffect, useMemo, useState } from "react";
import {
	AppState,
	Image,
	type LayoutChangeEvent,
	StyleSheet,
	Text,
	View,
} from "react-native";
import {
	Gesture,
	GestureDetector,
	type GestureType,
} from "react-native-gesture-handler";
import Animated, {
	cancelAnimation,
	runOnJS,
	type SharedValue,
	useAnimatedReaction,
	useAnimatedStyle,
	useFrameCallback,
	useSharedValue,
	withDecay,
} from "react-native-reanimated";
import { abbreviateAddress } from "../../lib/feed/abbreviate-address";
import type { ListingCardV3, ListingPhoto } from "../../lib/feed/card-types";
import {
	STRIP_SPEED,
	stripCurrent,
	stripItems,
	stripLayout,
} from "../../lib/feed/photo-strip";
import {
	HIDE_TAP_TARGET,
	SHARE_TAP_TARGET,
	SOUND_TAP_TARGET,
	type TapSlot,
} from "../../lib/gesture/tap-slot";
import { letGo, takeOver } from "../../lib/media/one-player";
import { useSavedStore } from "../../state/saved";
import { useSoundStore } from "../../state/sound";
import { useStripHintStore } from "../../state/strip-hint";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { FmlsLogo } from "../FmlsListingTag";
import { CardCorner } from "./CardCorner";
import { EXPLORE_TAP_TARGET, SAVE_TAP_TARGET } from "./ListingFace";

/** The JS side redraws the strip's window each time it moves this far. */
const WINDOW_STEP = 120;
/** A drag starts after this much vertical movement… */
const DRAG_SLOP_Y = 8;
/** …and gives way to the deck's swipe after this much sideways. */
const SWIPE_SLOP_X = 12;
/** The progress line's thumb. */
const THUMB_H = 36;

interface HomePhotoFaceProps {
	card: ListingCardV3;
	/** The card's photos, two or more (`card.photos`, already checked). */
	photos: readonly ListingPhoto[];
	isTop: boolean;
	/** The feed screen is not in front (see `CardVideoProps.suspended`). */
	suspended?: boolean;
	/** The stack's tap slots (see `lib/gesture/tap-slot.ts`). */
	tapSlot?: SharedValue<TapSlot>;
	/** The deck's pan, which the strip's drag blocks. */
	deckGesture?: GestureType;
	/** Absent when the title over the card has "more", which holds Share. */
	onShare?: () => void;
	onHide?: () => void;
}

export function HomePhotoFace({
	card,
	photos,
	isTop,
	suspended,
	tapSlot,
	deckGesture,
	onShare,
	onHide,
}: HomePhotoFaceProps) {
	const saved = useSavedStore((s) => s.isSaved(card.id));
	const toggleSaved = useSavedStore((s) => s.toggle);
	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);
	const learnt = useStripHintStore((s) => s.learnt);
	const learn = useStripHintStore((s) => s.learn);

	const [box, setBox] = useState<{ w: number; h: number } | null>(null);
	const onLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout;
		if (box?.w !== width || box?.h !== height) setBox({ w: width, h: height });
	};
	const layout = useMemo(
		() => stripLayout(photos, box?.w ?? 0),
		[photos, box?.w],
	);

	/** Points down the endless strip. */
	const offset = useSharedValue(0);
	/** Drifting on its own — until a finger lands. */
	const auto = useSharedValue(true);
	/** On top and in front. */
	const live = useSharedValue(false);
	/** The offset the drawn window was last placed at (JS side). */
	const [at, setAt] = useState(0);
	const [manual, setManual] = useState(false);

	// A card arriving on top starts from its first photo, drifting.
	useEffect(() => {
		if (!isTop) return;
		cancelAnimation(offset);
		offset.value = 0;
		auto.value = true;
		setAt(0);
		setManual(false);
	}, [isTop, offset, auto]);

	useEffect(() => {
		live.value = isTop && !suspended;
	}, [isTop, suspended, live]);

	useFrameCallback((frame) => {
		if (!live.value || !auto.value) return;
		// A stalled frame (app back from the background) is not a jump.
		const dt = Math.min(frame.timeSincePreviousFrame ?? 0, 100);
		offset.value += (STRIP_SPEED * dt) / 1000;
	});

	useAnimatedReaction(
		() => Math.floor(offset.value / WINDOW_STEP),
		(step, prev) => {
			if (step !== prev) runOnJS(setAt)(step * WINDOW_STEP);
		},
	);

	const length = layout.length;
	const trackH = box ? box.h - 2 * 14 : 0;
	const stripStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: -offset.value }],
	}));
	const thumbStyle = useAnimatedStyle(() => {
		const m = length > 0 ? ((offset.value % length) + length) % length : 0;
		return {
			transform: [
				{
					translateY: length > 0 ? (m / length) * (trackH - THUMB_H) : 0,
				},
			],
		};
	});

	const drag = useMemo(() => {
		let g = Gesture.Pan()
			.enabled(isTop)
			.activeOffsetY([-DRAG_SLOP_Y, DRAG_SLOP_Y])
			.failOffsetX([-SWIPE_SLOP_X, SWIPE_SLOP_X])
			.onBegin(() => {
				// A still tap here reaches the deck as a card tap: make it open
				// the home. And any touch takes the strip over.
				if (tapSlot) tapSlot.value = { target: EXPLORE_TAP_TARGET };
				if (auto.value) {
					auto.value = false;
					runOnJS(setManual)(true);
				}
				cancelAnimation(offset);
			})
			.onStart(() => {
				runOnJS(learn)();
			})
			.onChange((e) => {
				offset.value -= e.changeY;
			})
			.onEnd((e) => {
				offset.value = withDecay({ velocity: -e.velocityY });
			});
		if (deckGesture) g = g.blocksExternalGesture(deckGesture);
		return g;
	}, [isTop, tapSlot, deckGesture, auto, offset, learn]);

	// ── Music: the tour's track, while this card is in front ────────────────
	const musicUrl = card.musicUrl;
	const player = useVideoPlayer(isTop && musicUrl ? musicUrl : null, (p) => {
		p.loop = true;
		p.muted = true;
	});
	// The app put away. expo-video pauses a player only through its VideoView
	// when the app leaves the screen, and this one has none — and the build may
	// play audio in the background (expo-audio's plugin default), so the track
	// went on over the home screen (owner, 2026-12-02: 「退出app后 home card的
	// 音乐还在背景播放」).
	const [away, setAway] = useState(AppState.currentState === "background");
	useEffect(() => {
		const sub = AppState.addEventListener("change", (state) =>
			setAway(state === "background"),
		);
		return () => sub.remove();
	}, []);
	const playing = isTop && !suspended && !away;
	// biome-ignore lint/correctness/useExhaustiveDependencies: soundOn read once here on purpose — the effect below follows it without restarting the track
	useEffect(() => {
		if (!musicUrl) return;
		if (playing) {
			player.muted = !soundOn;
			takeOver(player, "home card");
			player.play();
		} else {
			player.pause();
			player.muted = true;
		}
	}, [playing, player, musicUrl]);
	useEffect(() => {
		if (musicUrl && playing) player.muted = !soundOn;
	}, [soundOn, playing, player, musicUrl]);
	useEffect(() => () => letGo(player), [player]);

	/** See `ListingFace.arm` — the tap decision happens at release. */
	const arm = (target: string) => () => {
		if (!tapSlot) return;
		tapSlot.value = { target };
	};

	const items = box ? stripItems(layout, at, box.h, box.h) : [];
	const current = box ? stripCurrent(layout, at, box.h) : 0;
	// The brokerage is what FMLS's disclosure promises with a listing; the
	// agent's name is on the home's page.
	const source = [
		(card.listOfficeName ?? card.listAgentName)
			? `Listed by ${card.listOfficeName ?? card.listAgentName}`
			: null,
		fmlsNumberLabel(card.mlsNumber) ?? null,
	]
		.filter((part): part is string => part !== null)
		.join(" · ");

	return (
		<View style={styles.face}>
			<GestureDetector gesture={drag}>
				<View style={styles.strip} onLayout={onLayout}>
					{box && (
						<Animated.View style={[styles.reel, stripStyle]}>
							{items.map((item) => (
								<Image
									key={item.key}
									source={{ uri: photos[item.index]?.url }}
									resizeMode="contain"
									style={[
										styles.photo,
										{ top: item.top, height: item.height, width: box.w },
									]}
									accessibilityLabel={`Photo ${item.index + 1} of ${photos.length}`}
								/>
							))}
						</Animated.View>
					)}
					<View style={styles.track} pointerEvents="none">
						<Animated.View style={[styles.thumb, thumbStyle]} />
					</View>
					<View style={styles.count} pointerEvents="none">
						<Text style={styles.countText}>
							{`${current + 1} / ${photos.length}`}
						</Text>
					</View>
					{!learnt && !manual && (
						<View style={styles.hint} pointerEvents="none">
							<Text style={styles.hintText}>
								Touch to browse at your own pace
							</Text>
						</View>
					)}
					{/* VOW 12.3(i): the FMLS logo with the listing — on the photo,
					    where a results card carries it. */}
					{!!card.mlsNumber && (
						<View style={styles.logo} pointerEvents="none">
							<FmlsLogo />
						</View>
					)}
				</View>
			</GestureDetector>

			<CardCorner
				{...(musicUrl
					? {
							sound: {
								on: soundOn,
								onPress: toggleSound,
								...(tapSlot ? { onTouchStart: arm(SOUND_TAP_TARGET) } : {}),
							},
						}
					: {})}
				save={{
					saved,
					onPress: () => toggleSaved(card.id, "listing"),
					...(tapSlot ? { onTouchStart: arm(SAVE_TAP_TARGET) } : {}),
				}}
				{...(onShare
					? {
							share: {
								onPress: onShare,
								...(tapSlot ? { onTouchStart: arm(SHARE_TAP_TARGET) } : {}),
							},
						}
					: {})}
				{...(onHide
					? {
							hide: {
								onPress: onHide,
								...(tapSlot ? { onTouchStart: arm(HIDE_TAP_TARGET) } : {}),
							},
						}
					: {})}
			/>

			<View style={styles.foot} onTouchStart={arm(EXPLORE_TAP_TARGET)}>
				<View style={styles.priceRow}>
					<Text
						style={styles.price}
						numberOfLines={1}
						adjustsFontSizeToFit
						minimumFontScale={0.8}
					>
						{card.priceLabel || abbreviateAddress(card.address)}
					</Text>
					{!!card.bedBathSqft && (
						<Text style={styles.specs} numberOfLines={1}>
							{card.bedBathSqft}
						</Text>
					)}
				</View>
				{!!card.priceLabel && (
					<Text style={styles.address} numberOfLines={1}>
						{[abbreviateAddress(card.address), card.locality]
							.filter(Boolean)
							.join(", ")}
					</Text>
				)}
				{!!card.highlights?.length && (
					<Text style={styles.highlights} numberOfLines={1}>
						{card.highlights.join(" · ")}
					</Text>
				)}
				{!!source && (
					<Text style={styles.source} numberOfLines={1}>
						{source}
					</Text>
				)}
			</View>
		</View>
	);
}

const PILL = "rgba(14,13,11,0.55)";
/** Type on the green foot, in three steps: the price and address, the
 * highlights, the source line. */
const ON_GREEN = "#FFFFFF";
const ON_GREEN_2 = "rgba(255,255,255,0.84)";
const ON_GREEN_3 = "rgba(255,255,255,0.72)";

const styles = StyleSheet.create({
	face: {
		flex: 1,
		backgroundColor: colors.accent,
		overflow: "hidden",
		borderRadius: radii.card,
	},
	strip: { flex: 1, overflow: "hidden", backgroundColor: colors.surface2 },
	reel: { position: "absolute", left: 0, right: 0, top: 0 },
	photo: { position: "absolute", left: 0, backgroundColor: colors.surface2 },
	track: {
		position: "absolute",
		right: 5,
		top: 14,
		bottom: 14,
		width: 3,
		borderRadius: 2,
		backgroundColor: "rgba(255,255,255,0.4)",
	},
	thumb: {
		width: 3,
		height: THUMB_H,
		borderRadius: 2,
		backgroundColor: "#FFFFFF",
	},
	count: {
		position: "absolute",
		left: 12,
		top: 12,
		height: 28,
		paddingHorizontal: 10,
		borderRadius: 14,
		justifyContent: "center",
		backgroundColor: PILL,
	},
	countText: { ...textStyles.note, fontWeight: "600", color: "#FFFFFF" },
	hint: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 14,
		alignItems: "center",
	},
	logo: { position: "absolute", right: 14, bottom: 12 },
	hintText: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: "#FFFFFF",
		backgroundColor: PILL,
		borderRadius: 16,
		overflow: "hidden",
		paddingHorizontal: 14,
		paddingVertical: 7,
	},
	foot: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 14,
		gap: 4,
		backgroundColor: colors.accent,
	},
	priceRow: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 10,
	},
	price: {
		...textStyles.title2,
		flexShrink: 1,
		fontSize: 28,
		fontWeight: "800",
		color: ON_GREEN,
		fontVariant: ["tabular-nums"],
	},
	specs: {
		...textStyles.footnote,
		flexShrink: 0,
		fontWeight: "500",
		color: ON_GREEN,
	},
	address: { ...textStyles.footnote, color: ON_GREEN },
	highlights: { ...textStyles.footnote, fontSize: 14, color: ON_GREEN_2 },
	source: { ...textStyles.note, marginTop: 2, color: ON_GREEN_3 },
});
