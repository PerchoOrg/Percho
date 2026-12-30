/**
 * The one thing a new phone is told (phase1514): how to get to the next
 * place. A line over the film, which goes on playing under it.
 *
 * Owner, 2026-12-29, 「按照你说的做」 on `/demos/content-first-v1`, told that
 * it takes back the walk-through he set on 2026-12-12 (「一次一个」, three
 * steps since phase1084): that one was a dark page over a held film, and of
 * 22 phones that ended it 9 had skipped it. The heart and Explore are not
 * taught: each is a button with its own picture and word.
 *
 * When it shows and when it is done with is the feed's (`app/(tabs)/feed.tsx`).
 * It takes no touch.
 */
import { StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { fonts } from "../../theme/tokens";
import { Text } from "../Text";

/** How long the film in front plays before the line comes up. */
export const SWIPE_HINT_AFTER_MS = 4000;

const FADE_MS = 300;

export function SwipeHint({ top }: { top: number }) {
	return (
		<Animated.View
			entering={FadeIn.duration(FADE_MS)}
			exiting={FadeOut.duration(FADE_MS)}
			pointerEvents="none"
			style={[styles.wrap, { top }]}
		>
			<Animated.View style={styles.pill} accessible accessibilityRole="text">
				<Text style={styles.text}>←</Text>
				<Text style={styles.text}>Swipe for the next place</Text>
			</Animated.View>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrap: {
		position: "absolute",
		left: 0,
		right: 0,
		alignItems: "center",
		zIndex: 200,
	},
	pill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingVertical: 10,
		paddingHorizontal: 16,
		borderRadius: 22,
		backgroundColor: "rgba(14,13,11,0.66)",
	},
	text: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "600",
		color: "#FFFFFF",
	},
});
