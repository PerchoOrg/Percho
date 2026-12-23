/**
 * A row that slides aside to show what can be done to it (phase1151; owner
 * 2026-12-22: 「每一个message 能不能左右滑动可以archive 之类的？」): pulled left
 * it shows its actions at its right end, as a row of the phone's own Mail
 * does. Tapping one does it and the row slides back.
 *
 * Both actions are behind the one pull since phase1152 (owner, on his phone:
 * 「unread archive 都放到左滑」) — a pull to the right showed Unread until then.
 *
 * The pan takes a sideways drag only, so the list it is in still scrolls.
 */
import { type ReactNode, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export type SwipeAction = {
	label: string;
	onPress: () => void;
	/** Archive is the page's ink, the read mark its green, Delete the red. */
	tone: "ink" | "accent" | "danger";
};

/** The tick a row gives as it comes to rest open. */
const tick = () => haptics.press();

/** How wide an action is. */
const WIDTH = 84;
/** A sideways drag this long is a swipe; a shorter one is the list's. */
const SLOP_X = 14;
const SLOP_Y = 10;
const SETTLE_MS = 180;

export function SwipeRow({
	actions,
	children,
}: {
	/** Left to right, as they stand at the row's right end. */
	actions: readonly SwipeAction[];
	children: ReactNode;
}) {
	const x = useSharedValue(0);
	const from = useSharedValue(0);
	/** Where the row rests when open. */
	const open = -WIDTH * actions.length;

	const pan = useMemo(
		() =>
			Gesture.Pan()
				.activeOffsetX([-SLOP_X, SLOP_X])
				.failOffsetY([-SLOP_Y, SLOP_Y])
				.onStart(() => {
					from.value = x.value;
				})
				.onChange((e) => {
					x.value = Math.min(0, Math.max(open, from.value + e.translationX));
				})
				.onEnd(() => {
					const to = x.value < open / 2 ? open : 0;
					if (to !== 0 && from.value === 0) runOnJS(tick)();
					x.value = withTiming(to, { duration: SETTLE_MS });
				}),
		[x, from, open],
	);
	const slid = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));

	return (
		<View style={styles.row}>
			<View style={styles.actions}>
				{actions.map((a) => (
					<Pressable
						key={a.label}
						style={[styles.action, styles[a.tone]]}
						onPress={() => {
							x.value = withTiming(0, { duration: SETTLE_MS });
							a.onPress();
						}}
						accessibilityRole="button"
					>
						<Text style={styles.label}>{a.label}</Text>
					</Pressable>
				))}
			</View>
			<GestureDetector gesture={pan}>
				<Animated.View style={[styles.face, slid]}>{children}</Animated.View>
			</GestureDetector>
		</View>
	);
}

const styles = StyleSheet.create({
	row: { overflow: "hidden" },
	/** Opaque: what is behind shows only where the row has slid away. */
	face: { backgroundColor: colors.surface },
	actions: {
		position: "absolute",
		top: 0,
		bottom: 0,
		right: 0,
		flexDirection: "row",
	},
	action: {
		width: WIDTH,
		alignItems: "center",
		justifyContent: "center",
	},
	ink: { backgroundColor: colors.ink },
	accent: { backgroundColor: colors.accent },
	danger: { backgroundColor: colors.neg },
	label: { ...textStyles.footnote, fontWeight: "600", color: colors.onCard },
});
