/**
 * A place on the map, at its foot (phase1338): what it is, and — tapped, or
 * pulled up — which other communities are near it and what each costs.
 *
 * Until then the card was a picture: 「用户想再点击那个介绍现在没有反应」 (owner,
 * 2026-12-26). A first drawing gave the tap more photographs, the address and
 * the reviews: 「这跟google有什么区别 我们可以给入口但是不要copy 所有的google的内容来」.
 * His pick off `/demos/last-page-v2`: 「附近别的社区+google的入口 都要」. So what
 * is Google's is one line that goes there, and the rest is Percho's.
 *
 * The communities are the server's (`lib/communities/near-places.ts`). A place
 * with none, or an answer from before it sent them, keeps the line to Google
 * alone, and a tap on the card goes where the line goes.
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
import {
	type AroundPlace,
	googleUrl,
	priceSpan,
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
	const span = priceSpan(near);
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
							{/* Open, the rating is on the line to Google. */}
							{!open && !!rating && <Text style={styles.meta}>{rating}</Text>}
							{!!place.summary && (
								<Text style={styles.summary} numberOfLines={3}>
									{place.summary}
								</Text>
							)}
							{!!place.alsoHere?.length && (
								<Text style={styles.meta} numberOfLines={2}>
									{`Also here: ${place.alsoHere.join(", ")}`}
								</Text>
							)}
						</View>
					</View>
					{!open && (
						<View style={styles.foot}>
							<Text style={styles.footText} numberOfLines={1}>
								{canOpen
									? span
										? `Communities near it, ${span}`
										: "Communities near it"
									: "Photos, reviews and hours on Google"}
							</Text>
							<Text style={styles.footMark}>{canOpen ? "›" : "↗"}</Text>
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
						style={({ pressed }) => [
							styles.foot,
							styles.footOpen,
							pressed && styles.pressed,
						]}
						onPress={toGoogle}
						accessibilityRole="link"
					>
						{!!place.rating && (
							<Text style={styles.stars}>{`★ ${place.rating.toFixed(1)}`}</Text>
						)}
						<Text style={styles.footText} numberOfLines={1}>
							Reviews and hours on Google
						</Text>
						<Text style={styles.footMark}>↗</Text>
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
		fontSize: 14,
		lineHeight: 19,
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
	footOpen: { marginHorizontal: SIDE, paddingVertical: 14 },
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
	stars: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink2 },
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
