/**
 * What comes up when a place is tapped — a photo on the page after a film, or
 * on its map: what a buyer can do there, the other communities near it with
 * what each costs, and one way to Google. In one go, over the page it was
 * tapped on; a pull down puts it away (phase1341).
 *
 * The owner, 2026-12-26/27, over five drawings (`/demos/last-page-v1` … `-v5`):
 * 「用户想再点击那个介绍现在没有反应」; of more photographs, the address and the
 * reviews in it, 「我们可以给入口但是不要copy 所有的google的内容来」; of a tap to
 * the map and a second to open the card, 「步骤有点多 能不能合并」; of a small
 * map in it, 「上面已经有地图的为什么要显示另一个地图」. The rating is one line
 * and no more of the reviews: 「我门还是可以有评分的」 (2026-12-27).
 *
 * The communities are the server's (`lib/communities/near-places.ts`). A place
 * far from any other has none, and the row is not there.
 */
import { useCallback, useEffect } from "react";
import {
	Image,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import {
	Gesture,
	GestureDetector,
	GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	type AroundPlace,
	googleUrl,
	ratingLine,
} from "../../lib/community/around";
import { openLink } from "../../lib/open-link";
import { colors, fonts } from "../../theme/tokens";
import { Text } from "../Text";

const IN_MS = 260;
const OUT_MS = 200;
/** A pull this far, or this fast, puts it away. */
const PULL = 70;
const FLING = 800;
const SIDE = 16;
const TILE_W = 126;

export function PlaceSheet({
	place,
	from,
	visible = true,
	onClose,
	onCommunity,
}: {
	place: AroundPlace & { kind?: string };
	/**
	 * The community the distance is measured from: "0.7 mi from Avensong".
	 * `null` for a city's place, which shows no distance (phase722).
	 */
	from: string | null;
	/** False while another screen is over the one it belongs to. */
	visible?: boolean;
	onClose: () => void;
	onCommunity: (slug: string) => void;
}) {
	const { height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const near = place.near ?? [];
	const rating = ratingLine(place);

	const y = useSharedValue(height);
	useEffect(() => {
		if (!visible) return;
		y.value = height;
		y.value = withTiming(0, { duration: IN_MS });
	}, [visible, height, y]);
	const away = useCallback(() => {
		y.value = withTiming(height, { duration: OUT_MS }, (done) => {
			if (done) runOnJS(onClose)();
		});
	}, [height, onClose, y]);
	const drag = Gesture.Pan()
		// The row of communities keeps its own sideways drag.
		.activeOffsetY([-12, 12])
		.failOffsetX([-16, 16])
		.onChange((e) => {
			y.value = Math.max(0, e.translationY);
		})
		.onEnd((e) => {
			if (e.translationY > PULL || e.velocityY > FLING) runOnJS(away)();
			else y.value = withTiming(0, { duration: OUT_MS });
		});
	const moved = useAnimatedStyle(() => ({
		transform: [{ translateY: y.value }],
	}));

	return (
		<Modal
			visible={visible}
			transparent
			animationType="fade"
			onRequestClose={away}
		>
			<GestureHandlerRootView style={styles.root}>
				<Pressable
					style={styles.backdrop}
					onPress={away}
					accessibilityRole="button"
					accessibilityLabel="Close"
				/>
				<GestureDetector gesture={drag}>
					<Animated.View
						style={[styles.sheet, { paddingBottom: insets.bottom + 14 }, moved]}
					>
						<View style={styles.grabber} />
						<View style={styles.top}>
							<Image
								resizeMethod="resize"
								source={{ uri: place.photoUrl }}
								style={styles.photo}
								resizeMode="cover"
							/>
							<View style={styles.text}>
								<Text
									style={styles.name}
									numberOfLines={2}
									accessibilityRole="header"
								>
									{place.name}
								</Text>
								<Text style={styles.quiet} numberOfLines={2}>
									{[
										place.type ?? place.kind,
										from === null ? "" : `${place.distance} from ${from}`,
									]
										.filter(Boolean)
										.join(" · ")}
								</Text>
								{!!rating && <Text style={styles.quiet}>{rating}</Text>}
								{!!place.summary && (
									<Text style={styles.line} numberOfLines={4}>
										{place.summary}
									</Text>
								)}
							</View>
						</View>
						{near.length > 0 && (
							<>
								<View style={styles.head}>
									<Text style={styles.title} accessibilityRole="header">
										Communities near it
									</Text>
									<Text style={styles.quiet} numberOfLines={1}>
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
												{!!c.price && (
													<Text style={styles.price}>{c.price}</Text>
												)}
												<Text style={styles.quiet}>
													{c.price ? ` · ${c.distance}` : c.distance}
												</Text>
											</View>
										</Pressable>
									))}
								</ScrollView>
							</>
						)}
						<Pressable
							style={({ pressed }) => [
								styles.google,
								pressed && styles.pressed,
							]}
							onPress={() => void openLink(googleUrl(place))}
							accessibilityRole="link"
						>
							<Text style={styles.googleText}>
								Directions & reviews on Google ↗
							</Text>
						</Pressable>
					</Animated.View>
				</GestureDetector>
			</GestureHandlerRootView>
		</Modal>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, justifyContent: "flex-end" },
	backdrop: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		backgroundColor: colors.scrim,
	},
	sheet: {
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		backgroundColor: colors.bg,
	},
	grabber: {
		alignSelf: "center",
		width: 38,
		height: 5,
		borderRadius: 3,
		marginTop: 9,
		marginBottom: 10,
		backgroundColor: colors.border,
	},
	top: {
		flexDirection: "row",
		gap: 13,
		paddingHorizontal: SIDE,
		paddingBottom: 16,
	},
	photo: {
		width: 92,
		height: 92,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, gap: 2 },
	name: {
		fontFamily: fonts.ui,
		fontSize: 19,
		lineHeight: 23,
		fontWeight: "700",
		color: colors.ink,
	},
	quiet: { fontFamily: fonts.ui, fontSize: 13, color: colors.ink2 },
	line: {
		fontFamily: fonts.ui,
		fontSize: 15,
		lineHeight: 20,
		marginTop: 3,
		color: colors.ink,
	},
	head: { paddingHorizontal: SIDE, paddingBottom: 9, gap: 1 },
	title: {
		fontFamily: fonts.ui,
		fontSize: 17,
		fontWeight: "700",
		color: colors.ink,
	},
	rail: { paddingHorizontal: SIDE, gap: 10, paddingBottom: 16 },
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
	google: {
		height: 48,
		marginHorizontal: SIDE,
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
	pressed: { opacity: 0.6 },
});
