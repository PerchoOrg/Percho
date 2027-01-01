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
 *
 * One row is open at a time, and a touch anywhere else puts it back
 * (phase1170; owner: 「滑动后看到unread archive 点击别的地方应该复位」): the
 * page says so by `onTouchStart={closeSwiped}` on its root. A touch on a row
 * — the open one or another — only puts it back; it does not open that row's
 * page as well. Leaving the page puts it back too.
 */
import { useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useMemo } from "react";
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

/** How the row that is open now slides back; null when none is. */
let openRow: (() => void) | null = null;

/** Puts the open row back; whether there was one. */
export function closeSwiped(): boolean {
	const close = openRow;
	openRow = null;
	close?.();
	return close !== null;
}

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

	const close = useCallback(() => {
		x.value = withTiming(0, { duration: SETTLE_MS });
	}, [x]);
	/** The row came to rest after a pull: open, with a tick, or back. */
	const rested = useCallback(
		(isOpen: boolean) => {
			if (isOpen === (openRow === close)) return;
			if (!isOpen) {
				openRow = null;
				return;
			}
			closeSwiped();
			openRow = close;
			haptics.press();
		},
		[close],
	);
	useFocusEffect(
		useCallback(
			() => () => {
				if (openRow === close) closeSwiped();
			},
			[close],
		),
	);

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
					runOnJS(rested)(to !== 0);
					x.value = withTiming(to, { duration: SETTLE_MS });
				}),
		[x, from, open, rested],
	);
	const slid = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));
	/**
	 * At rest the actions' colour showed as a thread around a card's rounded
	 * corner. Not quite gone, so VoiceOver still finds them.
	 */
	const behind = useAnimatedStyle(() => ({
		opacity: x.value === 0 ? 0.02 : 1,
	}));

	return (
		<View style={styles.row}>
			{/* A touch here is an action's, not one elsewhere. */}
			<Animated.View
				style={[styles.actions, behind]}
				onTouchStart={(e) => e.stopPropagation()}
			>
				{actions.map((a) => (
					<Pressable
						key={a.label}
						style={[styles.action, styles[a.tone]]}
						onPress={() => {
							closeSwiped();
							a.onPress();
						}}
						accessibilityRole="button"
					>
						<Text style={styles.label}>{a.label}</Text>
					</Pressable>
				))}
			</Animated.View>
			<GestureDetector gesture={pan}>
				<Animated.View
					style={[styles.face, slid]}
					// With a row open, the touch is spent on putting it back.
					onStartShouldSetResponderCapture={closeSwiped}
				>
					{children}
				</Animated.View>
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
