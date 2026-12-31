/**
 * CardPage — a place's Explore page inside its feed card (phase1326).
 *
 * Owner, 2026-12-26, over six demos (`/demos/swipe-up-explore-v1` … `-v6`):
 * a swipe up gives more of this place without leaving the row of cards
 * (「依然保持卡片的属性可以左右滑动」), the page as wide as the film (「explore部分比
 * 视频要宽 这看着有点别扭」), no words on the film (「露不好看」), and the page's own
 * top with its bar showing under it, which a tap opens too — 「1」.
 *
 * The body is the page's own (`CommunityBody`, `CityBody`), so the card and
 * the page say the same. What the page has over it and the card does not need
 * is left out: the hero (the film is there), the name (over the card, and in
 * the head once the card has grown over that). The page's photos stand first,
 * in a row of their own: a sideways drag on the film is another place.
 *
 * It is moved, never measured on the way: the sheet is as tall as it will ever
 * be shown, the card clips it, and the finger only slides it
 * (`hooks/use-card-drawer.ts`).
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { useCallback, useEffect, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import Animated, {
	useAnimatedStyle,
	useDerivedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { CardDrawer } from "../../hooks/use-card-drawer";
import { cityDetailUrl, communityDetailUrl } from "../../lib/api/base";
import type {
	CommunityDetailDTO,
	CommunityPhotoDTO,
} from "../../lib/community/detail-dto";
import { photoCaption, wallPhotos } from "../../lib/community/photos";
import type { CardPlace } from "../../lib/feed/card-page";
import type { FeedPool } from "../../lib/feed/generate-feed";
import { DRAWER_STRIP, filmEdge } from "../../lib/gesture/drawer";
import { RowTouchContext, useRowTouch } from "../../lib/gesture/row-touch";
import { DRAWER_TAP_TARGET } from "../../lib/gesture/tap-slot";
import { loadJson, peekJson } from "../../lib/net/json-cache";
import { useLangStore } from "../../state/lang";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { CityBody } from "../city/CityBody";
import { CommunityBody } from "../community/CommunityBody";
import { PAGE_PAD } from "../community/ExploreParts";
import { PhotoViewer } from "../community/PhotoViewer";

/** The bar's row over the page, and the name's under it once it has come in. */
const HEAD = 22;
const NAME_ROW = 26;
/** Under the page's last line. */
const FOOT = 28;
/** The film's lower corners, cut out of the page's white. */
const CORNER = radii.card;
/** How long a card is in front, shut, before its page is made ready. */
const READY_AFTER_MS = 900;
/** Photos in the row; the rest are behind its last tile. */
const ROW_PHOTOS = 12;
const PHOTO_W = 138;
const PHOTO_H = 104;

type Loaded =
	| { kind: "community"; data: CommunityDetailDTO }
	| { kind: "city"; data: CityDetailDTO };

/** The page's data: the deck has usually read it ahead (`readAheadUrls`). */
function usePlaceDetail(place: CardPlace, wanted: boolean) {
	const { kind, slug } = place;
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [failed, setFailed] = useState(false);
	const lang = useLangStore((s) => s.lang);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `lang` is in the address
	useEffect(() => {
		if (!wanted) return;
		let alive = true;
		const read = async <T,>(url: string, put: (data: T) => void) => {
			const kept = peekJson<T>(url);
			if (kept) put(kept);
			try {
				const data = await loadJson<T>(url);
				if (alive) put(data);
			} catch {
				if (alive && !kept) setFailed(true);
			}
		};
		if (kind === "community") {
			void read<CommunityDetailDTO>(communityDetailUrl(slug), (data) =>
				setLoaded({ kind: "community", data }),
			);
		} else {
			void read<CityDetailDTO>(cityDetailUrl(slug), (data) =>
				setLoaded({ kind: "city", data }),
			);
		}
		return () => {
			alive = false;
		};
	}, [kind, slug, wanted, lang]);
	return { loaded, failed };
}

export function CardPage({
	drawer,
	front,
	place,
	width,
	cardHeight,
	topic,
	pool,
	arm,
	onOpenPage,
}: {
	drawer: CardDrawer;
	/** This card is the one in front. */
	front: boolean;
	place: CardPlace;
	width: number;
	/** The card's height before it grows. */
	cardHeight: number;
	/**
	 * A figure over the card was tapped: the page opens on its sheet. `n`
	 * tells one tap from the next on the same figure.
	 */
	topic: { key: string; n: number } | null;
	pool: FeedPool;
	/** `(target) => onTouchStart handler` — the card's own `arm`. */
	arm: (target: string) => () => void;
	/**
	 * The place's page on its own. For a screen reader, whose cursor cannot
	 * follow a page that is slid rather than scrolled.
	 */
	onOpenPage: () => void;
}) {
	const { s, shape, open, inRow, setContent } = drawer;
	const [wanted, setWanted] = useState(false);
	useEffect(() => {
		if (wanted) return;
		if (open) {
			setWanted(true);
			return;
		}
		if (!front) return;
		const timer = setTimeout(() => setWanted(true), READY_AFTER_MS);
		return () => clearTimeout(timer);
	}, [wanted, open, front]);
	const { loaded, failed } = usePlaceDetail(place, wanted);

	const [height, setHeight] = useState(0);
	useEffect(() => {
		if (front) setContent(HEAD + height + NAME_ROW + FOOT);
	}, [front, height, setContent]);

	const { reach, rise } = shape;
	/** Finger travel past open. Only the page in front has any. */
	const past = useDerivedValue(
		() => (front ? Math.max(0, s.value - reach) : 0),
		[front, reach],
	);
	/** 0 … 1: how far the name has come into the head. */
	const named = useDerivedValue(
		() => (rise > 0 ? Math.min(past.value / rise, 1) : 0),
		[rise],
	);
	const sheetStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: filmEdge(s.value, shape) }],
	}));
	const headStyle = useAnimatedStyle(() => ({
		height: HEAD + NAME_ROW * named.value,
	}));
	const nameStyle = useAnimatedStyle(() => ({
		opacity: Math.max(0, named.value * 2 - 1),
	}));
	const pageStyle = useAnimatedStyle(() => ({
		transform: [
			{
				translateY: NAME_ROW * named.value - Math.max(0, past.value - rise),
			},
		],
	}));

	const setInRow = useCallback(
		(on: boolean) => {
			inRow.value = on;
		},
		[inRow],
	);
	const photos = loaded ? wallPhotos(loaded.data) : [];
	const [viewing, setViewing] = useState<number | null>(null);

	return (
		<Animated.View
			style={[
				styles.sheet,
				{ height: cardHeight + rise - shape.low },
				sheetStyle,
			]}
		>
			<Svg width={CORNER} height={CORNER} style={styles.cornerLeft}>
				<Path
					d={`M0 0V${CORNER}H${CORNER}A${CORNER} ${CORNER} 0 0 1 0 0Z`}
					fill={colors.bg}
				/>
			</Svg>
			<Svg width={CORNER} height={CORNER} style={styles.cornerRight}>
				<Path
					d={`M${CORNER} 0V${CORNER}H0A${CORNER} ${CORNER} 0 0 0 ${CORNER} 0Z`}
					fill={colors.bg}
				/>
			</Svg>

			<View style={styles.clip}>
				<Animated.View style={[styles.page, pageStyle]}>
					<RowTouchContext.Provider value={setInRow}>
						<View
							onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
							accessibilityElementsHidden={!open}
							importantForAccessibility={open ? "auto" : "no-hide-descendants"}
						>
							{photos.length > 0 && (
								<PhotoRow photos={photos} onOpen={setViewing} />
							)}
							<View style={styles.body}>
								{loaded?.kind === "community" && (
									<CommunityBody
										key={topic?.n ?? 0}
										data={loaded.data}
										width={width}
										pool={pool}
									/>
								)}
								{loaded?.kind === "city" && (
									<CityBody key={topic?.n ?? 0} data={loaded.data} />
								)}
								{!loaded && !failed && wanted && (
									<ActivityIndicator
										color={colors.accent}
										style={styles.waiting}
									/>
								)}
								{!loaded && failed && (
									<Text style={styles.failed}>
										{place.kind === "city"
											? "Couldn't load this city."
											: "Couldn't load this neighbourhood."}
									</Text>
								)}
							</View>
						</View>
					</RowTouchContext.Provider>
				</Animated.View>

				<Animated.View style={[styles.head, headStyle]}>
					<Pressable
						style={StyleSheet.absoluteFill}
						// Shut, the deck's tap answers it, a little over the film's
						// edge too; open, touches down here are the page's own.
						hitSlop={{ top: 6 }}
						onTouchStart={open ? undefined : arm(DRAWER_TAP_TARGET)}
						onPress={() => {
							if (open) drawer.setOpen(false);
						}}
						accessibilityRole="button"
						accessibilityLabel={`Explore ${place.name}`}
						accessibilityState={{ expanded: open }}
						accessibilityActions={[{ name: "activate" }]}
						onAccessibilityAction={onOpenPage}
					/>
					<View style={styles.bar} pointerEvents="none" />
					<Animated.View style={[styles.name, nameStyle]} pointerEvents="none">
						<Text style={styles.nameText} numberOfLines={1}>
							{place.name}
						</Text>
					</Animated.View>
				</Animated.View>
			</View>

			{/* Put away by `visible`, never by being unmounted: iOS then counts it
			    as still up, and no sheet of the page opens after it. */}
			<Modal
				visible={viewing !== null}
				animationType="fade"
				statusBarTranslucent
				onRequestClose={() => setViewing(null)}
			>
				{viewing !== null && (
					<PhotoViewer
						photos={photos}
						initialIndex={viewing}
						onClose={() => setViewing(null)}
					/>
				)}
			</Modal>
		</Animated.View>
	);
}

/** The place's photos, small, in a row that scrolls by itself. */
function PhotoRow({
	photos,
	onOpen,
}: {
	photos: readonly CommunityPhotoDTO[];
	onOpen: (index: number) => void;
}) {
	const rowTouch = useRowTouch();
	return (
		<ScrollView
			horizontal
			{...rowTouch}
			showsHorizontalScrollIndicator={false}
			contentContainerStyle={styles.photos}
		>
			{photos.slice(0, ROW_PHOTOS).map((p, i) => (
				<Pressable
					key={p.id}
					onPress={() => onOpen(i)}
					accessibilityRole="imagebutton"
					accessibilityLabel={photoCaption(p)}
				>
					<Image
						source={{ uri: p.thumbUrl }}
						style={styles.photo}
						resizeMode="cover"
						resizeMethod="resize"
					/>
				</Pressable>
			))}
			{photos.length > ROW_PHOTOS && (
				<Pressable
					style={styles.allPhotos}
					onPress={() => onOpen(ROW_PHOTOS)}
					accessibilityRole="button"
				>
					<Text style={styles.allPhotosText}>All {photos.length} ›</Text>
				</Pressable>
			)}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	/** Over the film: opening draws it up, and the film's edge goes with it. */
	sheet: { position: "absolute", left: 0, right: 0, top: 0, zIndex: 4 },
	cornerLeft: { position: "absolute", left: 0, top: -CORNER },
	cornerRight: { position: "absolute", right: 0, top: -CORNER },
	clip: { flex: 1, overflow: "hidden", backgroundColor: colors.bg },
	page: { position: "absolute", left: 0, right: 0, top: HEAD },
	/** The page's own padding, less what its bands bled out of. */
	body: { paddingHorizontal: PAGE_PAD },
	head: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 0,
		backgroundColor: colors.bg,
		overflow: "hidden",
	},
	/** In the middle of what shows while the page is shut. */
	bar: {
		position: "absolute",
		top: (DRAWER_STRIP - 5) / 2,
		alignSelf: "center",
		width: 44,
		height: 5,
		borderRadius: 3,
		backgroundColor: colors.seriesMuted,
	},
	name: {
		position: "absolute",
		left: PAGE_PAD,
		right: PAGE_PAD,
		top: DRAWER_STRIP,
	},
	nameText: { ...textStyles.sectionHead, color: colors.ink },
	waiting: { marginTop: 40 },
	failed: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 40,
	},
	photos: { gap: 7, paddingHorizontal: PAGE_PAD, paddingTop: 2 },
	photo: {
		width: PHOTO_W,
		height: PHOTO_H,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	allPhotos: {
		width: 92,
		height: PHOTO_H,
		borderRadius: 12,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.surface2,
	},
	allPhotosText: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.accent,
	},
});
