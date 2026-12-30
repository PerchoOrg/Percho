/**
 * The one look of a line that says how something is used (phase1526; owner,
 * 2026-12-30: 「稍微再醒目一点 … agent页面还有别的页面还有些保留之前的风格 统一也
 * 改」, then 「按照你建议的做」 on `/demos/hints-v1`): a pill over the page, which
 * stays in use under it. No dark page, no Next; where it teaches a thing once,
 * doing the thing is what ends it — when it comes and goes is its caller's.
 *
 * White on a picture, where green would sink into the trees; green on a white
 * page or a map. The arrow keeps moving the way the finger goes (still, for
 * who asked the phone for less motion).
 */
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
	Easing,
	useAnimatedStyle,
	useSharedValue,
	withRepeat,
	withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { colors, fonts } from "../theme/tokens";
import { Text } from "./Text";

export const HINT_HEIGHT = 48;

export type HintArrow = "left" | "right" | "updown";

const ARROWS: Record<HintArrow, string> = {
	left: "M20 12H4M10.5 5.5 4 12l6.5 6.5",
	right: "M4 12h16M13.5 5.5 20 12l-6.5 6.5",
	updown: "M12 3v18M7 7.5 12 3l5 4.5M7 16.5 12 21l5-4.5",
};

/** How far the arrow goes to either side of its place, and how long one way takes. */
const SWAY = 4;
const SWAY_MS = 575;

function Arrow({ way, color }: { way: HintArrow; color: string }) {
	const at = useSharedValue(-1);
	useEffect(() => {
		at.value = withRepeat(
			withTiming(1, { duration: SWAY_MS, easing: Easing.inOut(Easing.ease) }),
			-1,
			true,
		);
	}, [at]);
	const style = useAnimatedStyle(() => ({
		transform: [
			way === "updown"
				? { translateY: at.value * (SWAY - 1) }
				: { translateX: at.value * SWAY },
		],
	}));
	return (
		<Animated.View style={style}>
			<Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
				<Path
					d={ARROWS[way]}
					stroke={color}
					strokeWidth={2.4}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</Svg>
		</Animated.View>
	);
}

export function Hint({
	line,
	arrow,
	on,
	low = false,
}: {
	line: string;
	/** Before the words, but for "right", which points on from them. */
	arrow?: HintArrow;
	/** What it lies on. */
	on: "picture" | "page";
	/** As tall as a page's round button, to stand beside one. */
	low?: boolean;
}) {
	const color = on === "picture" ? colors.accent : colors.onBand;
	const mark = arrow ? <Arrow way={arrow} color={color} /> : null;
	return (
		<View
			style={[
				styles.pill,
				on === "picture" ? styles.onPicture : styles.onPage,
				low && styles.low,
			]}
			accessible
			accessibilityRole="text"
		>
			{arrow === "right" ? null : mark}
			<Text
				style={[styles.text, { color }]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.8}
			>
				{line}
			</Text>
			{arrow === "right" ? mark : null}
		</View>
	);
}

const styles = StyleSheet.create({
	pill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 9,
		height: HINT_HEIGHT,
		maxWidth: "94%",
		paddingHorizontal: 20,
		borderRadius: HINT_HEIGHT / 2,
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 5 },
	},
	low: { height: 38, paddingHorizontal: 15, borderRadius: 19, gap: 7 },
	onPicture: {
		backgroundColor: "#FFFFFF",
		shadowOpacity: 0.3,
		shadowRadius: 11,
		elevation: 8,
	},
	onPage: {
		backgroundColor: colors.band,
		shadowOpacity: 0.18,
		shadowRadius: 7,
		elevation: 4,
	},
	text: {
		flexShrink: 1,
		fontFamily: fonts.ui,
		fontSize: 17,
		fontWeight: "600",
		letterSpacing: -0.2,
	},
});
