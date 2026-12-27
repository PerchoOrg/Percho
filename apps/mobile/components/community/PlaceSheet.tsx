/**
 * A place on the map, at its foot: what a buyer can do there, in one sentence;
 * and — tapped, or pulled up — the other communities near it with what each
 * costs, and one way to Google.
 *
 * The owner, 2026-12-26/27, over seven drawings (`/demos/last-page-v1` … `-v6`):
 * 「用户想再点击那个介绍现在没有反应」; of more photographs, the address and the
 * reviews in it, 「我们可以给入口但是不要copy 所有的google的内容来」; the rating is
 * one line, 「我门还是可以有评分的」. For one update it all came up at once, over
 * the page the place was tapped on (phase1341); seen in the app he wanted the
 * map first, 「相对community的位置和底部的一句话介绍 点击框框再出communities near
 * and google direction」 (phase1355).
 *
 * The shut card's last row is three of the communities' photos and how many
 * there are (phase1360, his "a" off `/demos/last-page-v8`): it had been
 * "Communities near it, $293K – $1.6M", which took thinking about.
 *
 * The communities are the server's (`lib/communities/near-places.ts`). A place
 * far from any other has none: its card keeps the line to Google alone, and a
 * tap on it goes there.
 */
import { useEffect } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	FadeIn,
	LinearTransition,
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import {
	type AroundPlace,
	googleUrl,
	ratingLine,
} from "../../lib/community/around";
import { openLink } from "../../lib/open-link";
import { colors, fonts } from "../../theme/tokens";
import { Text } from "../Text";

const MOVE_MS = 260;
/** How far a pull goes before it opens or folds the card. */
const PULL = 36;
const SIDE = 16;
const TILE_W = 126;
/** How many of the communities show their photo on the shut card. */
const FACES = 3;

export function PlaceSheet({
	place,
	from,
	open,
	onOpen,
	onClose,
	onOpenHeight,
	onCommunity,
	bottomInset,
}: {
	place: AroundPlace & { kind?: string };
	/**
	 * The community the distance is measured from: "0.7 mi from Avensong".
	 * `null` for a city's place, which shows no distance (phase722).
	 */
	from: string | null;
	open: boolean;
	onOpen: () => void;
	onClose: () => void;
	/** How much of the screen's foot the open card takes. */
	onOpenHeight: (height: number) => void;
	onCommunity: (slug: string) => void;
	bottomInset: number;
}) {
	const near = place.near ?? [];
	const canOpen = near.length > 0;
	const toGoogle = () => void openLink(googleUrl(place));
	const rating = ratingLine(place);

	const pull = useSharedValue(0);
	const drag = Gesture.Pan()
		.enabled(canOpen)
		.activeOffsetY([-10, 10])
		.failOffsetX([-20, 20])
		.onChange((e) => {
			// Down follows the finger when there is something to put away; the
			// other way it only gives.
			const way = open ? e.translationY : -e.translationY;
			pull.value = way > 0 && open ? e.translationY : e.translationY * 0.2;
		})
		.onEnd((e) => {
			if (open && (e.translationY > PULL || e.velocityY > 700))
				runOnJS(onClose)();
			if (!open && (e.translationY < -PULL || e.velocityY < -700))
				runOnJS(onOpen)();
			pull.value = withTiming(0, { duration: MOVE_MS });
		});
	const pulled = useAnimatedStyle(() => ({
		transform: [{ translateY: pull.value }],
	}));
	// Another place's card starts where a card starts.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the place is the trigger
	useEffect(() => {
		pull.value = 0;
	}, [place.id, pull]);

	return (
		<Animated.View
			layout={LinearTransition.duration(MOVE_MS)}
			style={[
				styles.card,
				open
					? [styles.open, { paddingBottom: bottomInset }]
					: { left: SIDE, right: SIDE, bottom: bottomInset + SIDE },
				pulled,
			]}
			onLayout={(e) => {
				if (open) onOpenHeight(e.nativeEvent.layout.height);
			}}
		>
			<GestureDetector gesture={drag}>
				<Pressable
					onPress={open ? onClose : canOpen ? onOpen : toGoogle}
					accessibilityRole="button"
					accessibilityState={canOpen ? { expanded: open } : {}}
				>
					{open && <View style={styles.grabber} />}
					<View style={[styles.row, open && styles.rowOpen]}>
						<Image
							resizeMethod="resize"
							source={{ uri: place.photoUrl }}
							style={styles.photo}
							resizeMode="cover"
						/>
						<View style={styles.text}>
							<Text style={styles.name} numberOfLines={2}>
								{place.name}
							</Text>
							<Text style={styles.meta} numberOfLines={2}>
								{[
									place.type ?? place.kind,
									from === null ? "" : `${place.distance} from ${from}`,
								]
									.filter(Boolean)
									.join(" · ")}
							</Text>
							{!!rating && <Text style={styles.meta}>{rating}</Text>}
							{!!place.summary && (
								<Text style={styles.summary} numberOfLines={3}>
									{place.summary}
								</Text>
							)}
						</View>
					</View>
					{!open && (
						<View style={[styles.foot, canOpen && styles.footFaces]}>
							{canOpen && (
								<View style={styles.faces}>
									{near.slice(0, FACES).map((c, i) => (
										<Image
											key={c.slug}
											resizeMethod="resize"
											source={{ uri: c.photoUrl }}
											style={[styles.face, i > 0 && styles.faceOver]}
											resizeMode="cover"
										/>
									))}
								</View>
							)}
							<Text style={styles.footText} numberOfLines={1}>
								{canOpen
									? near.length === 1
										? "1 community near it"
										: `${near.length} communities near it`
									: "Directions & reviews on Google"}
							</Text>
							{canOpen ? (
								<Svg width={20} height={20} viewBox="0 0 24 24">
									<Path
										d="M6 15l6-6 6 6"
										fill="none"
										stroke={colors.accent}
										strokeWidth={2.4}
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</Svg>
							) : (
								<Text style={styles.footMark}>↗</Text>
							)}
						</View>
					)}
				</Pressable>
			</GestureDetector>
			{open && (
				<Animated.View entering={FadeIn.duration(MOVE_MS)}>
					<View style={styles.head}>
						<Text style={styles.title} accessibilityRole="header">
							Communities near it
						</Text>
						<Text style={styles.meta} numberOfLines={1}>
							{`Median price · miles from ${place.name}`}
						</Text>
					</View>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						contentContainerStyle={styles.rail}
					>
						{near.map((c) => (
							<Pressable
								key={c.slug}
								style={({ pressed }) => [
									styles.tile,
									pressed && styles.pressed,
								]}
								onPress={() => onCommunity(c.slug)}
								accessibilityRole="button"
								accessibilityLabel={[c.name, c.price, c.distance]
									.filter(Boolean)
									.join(", ")}
							>
								<Image
									resizeMethod="resize"
									source={{ uri: c.photoUrl }}
									style={styles.tilePhoto}
									resizeMode="cover"
								/>
								<Text style={styles.tileName} numberOfLines={1}>
									{c.name}
								</Text>
								<View style={styles.tileLine}>
									{!!c.price && <Text style={styles.price}>{c.price}</Text>}
									<Text style={styles.meta}>
										{c.price ? ` · ${c.distance}` : c.distance}
									</Text>
								</View>
							</Pressable>
						))}
					</ScrollView>
					<Pressable
						style={({ pressed }) => [styles.google, pressed && styles.pressed]}
						onPress={toGoogle}
						accessibilityRole="link"
					>
						<Text style={styles.googleText}>
							Directions & reviews on Google ↗
						</Text>
					</Pressable>
				</Animated.View>
			)}
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	card: {
		position: "absolute",
		borderRadius: 16,
		backgroundColor: colors.bg,
		shadowColor: colors.ink,
		shadowOpacity: 0.18,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 3 },
		elevation: 4,
	},
	open: {
		left: 0,
		right: 0,
		bottom: 0,
		borderBottomLeftRadius: 0,
		borderBottomRightRadius: 0,
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
	},
	grabber: {
		alignSelf: "center",
		width: 38,
		height: 5,
		borderRadius: 3,
		marginTop: 9,
		marginBottom: 6,
		backgroundColor: colors.border,
	},
	row: { flexDirection: "row", gap: 12, padding: 10 },
	rowOpen: { paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: 14 },
	photo: { width: 84, height: 84, borderRadius: 10 },
	text: { flex: 1, gap: 2 },
	name: {
		fontFamily: fonts.ui,
		fontSize: 16,
		fontWeight: "700",
		color: colors.ink,
	},
	meta: { fontFamily: fonts.ui, fontSize: 13, color: colors.ink2 },
	summary: {
		fontFamily: fonts.ui,
		fontSize: 15,
		lineHeight: 20,
		marginTop: 2,
		color: colors.ink,
	},
	foot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		marginHorizontal: 12,
		paddingVertical: 11,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	footFaces: { gap: 10, paddingVertical: 9 },
	faces: { flexDirection: "row" },
	face: {
		width: 32,
		height: 32,
		borderRadius: 16,
		borderWidth: 2,
		borderColor: colors.bg,
		backgroundColor: colors.surface2,
	},
	faceOver: { marginLeft: -10 },
	footText: {
		flex: 1,
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: colors.accent,
	},
	footMark: {
		fontFamily: fonts.ui,
		fontSize: 18,
		lineHeight: 20,
		color: colors.accent,
	},
	google: {
		height: 48,
		marginHorizontal: SIDE,
		marginBottom: 10,
		borderRadius: 12,
		borderWidth: 1.5,
		borderColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	googleText: {
		fontFamily: fonts.ui,
		fontSize: 16,
		fontWeight: "600",
		color: colors.accent,
	},
	head: { paddingHorizontal: SIDE, paddingBottom: 9, gap: 1 },
	title: {
		fontFamily: fonts.ui,
		fontSize: 17,
		fontWeight: "700",
		color: colors.ink,
	},
	rail: { paddingHorizontal: SIDE, gap: 10, paddingBottom: 14 },
	tile: { width: TILE_W },
	tilePhoto: {
		width: TILE_W,
		height: 94,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	tileName: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 6,
	},
	tileLine: { flexDirection: "row", marginTop: 1 },
	price: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "700",
		color: colors.accent,
	},
	pressed: { opacity: 0.6 },
});
