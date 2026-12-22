/**
 * A row that slides aside to show what can be done to it (phase1151; owner
 * 2026-12-22: 「每一个message 能不能左右滑动可以archive 之类的？」): pulled left
 * it shows the action at its right end, pulled right the one at its left, as
 * a row of the phone's own Mail does. Tapping the action does it and the row
 * slides back.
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
	/** Archive is the page's ink; the read mark its green. */
	tone: "ink" | "accent";
};

/** The tick a row gives as it comes to rest open. */
const tick = () => haptics.press();

/** How wide an action is, and how far the row slides to show it. */
const WIDTH = 96;
/** A sideways drag this long is a swipe; a shorter one is the list's. */
const SLOP_X = 14;
const SLOP_Y = 10;
const SETTLE_MS = 180;

export function SwipeRow({
	leading,
	trailing,
	children,
}: {
	/** Shown at the left, by a pull to the right. */
	leading?: SwipeAction | undefined;
	/** Shown at the right, by a pull to the left. */
	trailing?: SwipeAction | undefined;
	children: ReactNode;
}) {
	const x = useSharedValue(0);
	const from = useSharedValue(0);
	const min = trailing ? -WIDTH : 0;
	const max = leading ? WIDTH : 0;

	const pan = useMemo(
		() =>
			Gesture.Pan()
				.activeOffsetX([-SLOP_X, SLOP_X])
				.failOffsetY([-SLOP_Y, SLOP_Y])
				.onStart(() => {
					from.value = x.value;
				})
				.onChange((e) => {
					x.value = Math.min(max, Math.max(min, from.value + e.translationX));
				})
				.onEnd(() => {
					const to = x.value < -WIDTH / 2 ? min : x.value > WIDTH / 2 ? max : 0;
					if (to !== 0 && from.value === 0) runOnJS(tick)();
					x.value = withTiming(to, { duration: SETTLE_MS });
				}),
		[x, from, min, max],
	);
	const slid = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));

	const act = (a: SwipeAction) => () => {
		x.value = withTiming(0, { duration: SETTLE_MS });
		a.onPress();
	};
	const button = (a: SwipeAction, side: "left" | "right") => (
		<Pressable
			style={[
				styles.action,
				side === "left" ? styles.left : styles.right,
				a.tone === "ink" ? styles.ink : styles.accent,
			]}
			onPress={act(a)}
			accessibilityRole="button"
		>
			<Text style={styles.label}>{a.label}</Text>
		</Pressable>
	);

	return (
		<View style={styles.row}>
			{leading ? button(leading, "left") : null}
			{trailing ? button(trailing, "right") : null}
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
	action: {
		position: "absolute",
		top: 0,
		bottom: 0,
		width: WIDTH,
		alignItems: "center",
		justifyContent: "center",
	},
	left: { left: 0 },
	right: { right: 0 },
	ink: { backgroundColor: colors.ink },
	accent: { backgroundColor: colors.accent },
	label: { ...textStyles.footnote, fontWeight: "600", color: colors.onCard },
});
