/**
 * The end of a place (prototype, phase1633): what was finished, by name, and
 * where to go from here — one place large, two more under it. Owner,
 * 2026-12-31: 「永远不要说 "That's all of them for now" … 没有给用户下一步的指示」.
 *
 * A swipe on goes to the large one; a swipe back, to the last card.
 */
import { LinearGradient } from "expo-linear-gradient";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	FadeIn,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from "react-native-reanimated";
import { cardPoster } from "../../lib/feed/first-poster";
import type { NextPlace } from "../../lib/place/whats-next";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { BackDisc } from "../page-bar/PageBar";

const TURN = 60;

export function EndPage({
	line,
	next,
	onNext,
	onPrev,
	onBack,
	onFeed,
}: {
	line: string;
	next: readonly NextPlace[];
	onNext: (place: NextPlace) => void;
	onPrev: () => void;
	onBack: () => void;
	onFeed: () => void;
}) {
	const [first, ...rest] = next;
	const { height } = useWindowDimensions();
	const x = useSharedValue(0);
	const pan = Gesture.Pan()
		.activeOffsetX([-15, 15])
		.failOffsetY([-12, 12])
		.onUpdate((e) => {
			x.value = e.translationX;
		})
		.onEnd(() => {
			x.value = withSpring(0, { damping: 30, stiffness: 300 });
		});
	const js = Gesture.Pan()
		.activeOffsetX([-15, 15])
		.failOffsetY([-12, 12])
		.runOnJS(true)
		.onEnd((e) => {
			if (e.translationX < -TURN && first) onNext(first);
			else if (e.translationX > TURN) onPrev();
		});
	const follow = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));
	return (
		<GestureDetector gesture={Gesture.Simultaneous(pan, js)}>
			<Animated.View
				entering={FadeIn.duration(220)}
				style={[styles.page, follow]}
			>
				<ScrollView
					contentContainerStyle={styles.inner}
					showsVerticalScrollIndicator={false}
				>
					<BackDisc onPress={onBack} style={styles.back} />
					<Text style={styles.line}>{line}</Text>
					{first ? (
						<>
							<Text style={styles.head}>Keep exploring</Text>
							<Pressable
								onPress={() => onNext(first)}
								accessibilityRole="button"
								accessibilityLabel={first.name}
								style={({ pressed }) => [
									styles.big,
									{
										height: Math.round(height * (rest.length > 0 ? 0.38 : 0.5)),
									},
									pressed && styles.pressed,
								]}
							>
								<Image
									source={{ uri: cardPoster(first.card) }}
									style={StyleSheet.absoluteFill}
									resizeMode="cover"
								/>
								<LinearGradient
									colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.72)"]}
									style={styles.shade}
								/>
								<View style={styles.bigWords}>
									<View style={styles.grow}>
										<Text style={styles.bigName}>{first.name}</Text>
										{first.why ? (
											<Text style={styles.bigWhy}>{first.why}</Text>
										) : null}
										<Text style={styles.bigWhy}>{first.left}</Text>
									</View>
									<View style={styles.bigGo}>
										<Text style={styles.bigArrow}>›</Text>
									</View>
								</View>
							</Pressable>
							{rest.map((p) => (
								<Pressable
									key={p.card.id}
									onPress={() => onNext(p)}
									accessibilityRole="button"
									accessibilityLabel={p.name}
									style={({ pressed }) => [
										styles.row,
										pressed && styles.pressed,
									]}
								>
									<Image
										source={{ uri: cardPoster(p.card) }}
										style={styles.photo}
										resizeMode="cover"
									/>
									<View style={styles.grow}>
										<Text style={styles.name} numberOfLines={1}>
											{p.name}
										</Text>
										<Text style={styles.why} numberOfLines={1}>
											{p.short}
										</Text>
									</View>
									<View style={styles.go}>
										<Text style={styles.arrow}>›</Text>
									</View>
								</Pressable>
							))}
						</>
					) : (
						<Pressable
							onPress={onFeed}
							style={styles.feed}
							accessibilityRole="button"
						>
							<Text style={styles.feedWords}>Keep exploring the feed</Text>
						</Pressable>
					)}
				</ScrollView>
			</Animated.View>
		</GestureDetector>
	);
}

const styles = StyleSheet.create({
	page: { flex: 1, backgroundColor: colors.bg },
	inner: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
	back: { marginBottom: 14 },
	line: {
		...textStyles.title1,
		fontSize: 28,
		lineHeight: 34,
		color: colors.ink,
	},
	head: { ...textStyles.headline, color: colors.ink2, marginTop: 18 },
	pressed: { opacity: 0.8 },
	big: {
		marginTop: 10,
		borderRadius: 28,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 190 },
	bigWords: {
		position: "absolute",
		left: 18,
		right: 16,
		bottom: 16,
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 12,
	},
	grow: { flex: 1, minWidth: 0 },
	bigName: {
		...textStyles.title2,
		fontSize: 30,
		lineHeight: 36,
		color: "#fff",
	},
	bigWhy: { ...textStyles.footnote, color: "#fff", lineHeight: 21 },
	bigGo: {
		width: 48,
		height: 48,
		borderRadius: 24,
		backgroundColor: "#fff",
		alignItems: "center",
		justifyContent: "center",
	},
	bigArrow: {
		fontSize: 28,
		lineHeight: 31,
		fontWeight: "600",
		color: colors.accent,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginTop: 10,
		minHeight: 74,
		padding: 8,
		paddingRight: 14,
		borderRadius: radii.card,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.surface,
	},
	photo: {
		width: 76,
		height: 56,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
	},
	name: { ...textStyles.headline, color: colors.ink },
	why: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	go: {
		width: 28,
		height: 28,
		borderRadius: radii.pill,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: explore.posBg,
	},
	arrow: {
		fontSize: 18,
		lineHeight: 20,
		fontWeight: "600",
		color: colors.accent,
	},
	feed: {
		marginTop: 24,
		minHeight: 50,
		borderRadius: radii.btn,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.cta,
	},
	feedWords: { ...textStyles.headline, color: colors.onCard },
});
