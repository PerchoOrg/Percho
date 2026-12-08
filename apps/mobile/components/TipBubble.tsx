/**
 * A one-line tip (phase784; owner, off `/demos/tutorial-v1`: 「c+d」): a small
 * dark box by the control it is about, shown once at the moment it matters.
 * It covers nothing but itself — the page under it stays live — and a tap on
 * it puts it away. Placed by its caller (`FeedTips`, the Search tab).
 */
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, type ViewStyle } from "react-native";
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";
import { textStyles } from "../theme/typography";

export function TipBubble({
	words,
	place,
	onDismiss,
}: {
	words: string;
	/** Where it sits: absolute offsets in the parent's coordinates. */
	place: ViewStyle;
	onDismiss: () => void;
}) {
	const shown = useSharedValue(0);
	useEffect(() => {
		shown.value = withTiming(1, { duration: 220 });
	}, [shown]);
	const fade = useAnimatedStyle(() => ({
		opacity: shown.value,
		transform: [{ translateY: (1 - shown.value) * 6 }],
	}));

	return (
		<Animated.View style={[styles.wrap, place, fade]}>
			<Pressable
				onPress={onDismiss}
				accessibilityRole="button"
				accessibilityLabel={words}
				accessibilityHint="Dismisses the tip"
				style={styles.bubble}
			>
				<Text style={styles.words}>{words}</Text>
			</Pressable>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", zIndex: 150 },
	bubble: {
		backgroundColor: "rgba(17,17,17,0.88)",
		borderRadius: 14,
		paddingHorizontal: 14,
		paddingVertical: 11,
	},
	words: {
		...textStyles.body,
		fontSize: 16,
		lineHeight: 21,
		fontWeight: "600",
		color: "#FFFFFF",
	},
});
