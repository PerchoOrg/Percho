/**
 * A first-visit tutorial's page (phase416, shared since phase758; one page
 * since phase784): a dark page with a lit window over each control it is
 * about, and the words its caller lays over it. A tap anywhere closes it
 * (owner, 2026-12-07: 「点击不是next的空白区域应该也可以进行下一步」, then
 * 「c+d」 off `/demos/tutorial-v1`).
 *
 * Used by the feed's tutorial (`components/feed/FeedTutorial.tsx`) and the
 * Search tab's (`components/search/SearchTutorial.tsx`). Each knows where its
 * controls are and what to say beside them; this file draws the page.
 *
 * The page is one SVG path with a hole per window (`scrimPath`), so any
 * number can be lit at once; the controls under them are shown as the page
 * really draws them.
 *
 * The whole page takes touches while it is up, the windows included, so what
 * is underneath cannot be swiped or pressed by the tap that closes it.
 */
import { type ReactNode, useState } from "react";
import {
	type LayoutChangeEvent,
	StyleSheet,
	Text,
	type TextStyle,
	View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import {
	type Box,
	TUTORIAL_SCRIM,
	grow,
	scrimPath,
} from "../lib/feed/tutorial";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";

/** A box on the page, in the overlay's own coordinates. */
export type TutorialBox = Box;

/** Air between a control and the window's edge. */
export const WINDOW_PAD = 8;

/** A control's box, with the window's air around it. */
export function padded(box: TutorialBox): TutorialBox {
	return grow(box, WINDOW_PAD);
}

export function TutorialOverlay({
	holes,
	closeLabel,
	onDone,
	children,
}: {
	/** The lit windows. */
	holes: readonly TutorialBox[];
	/** What the page says to a screen reader: it is one button that closes. */
	closeLabel: string;
	onDone: () => void;
	/** The words, laid over the page by the caller; they take no touch. */
	children: ReactNode;
}) {
	const [page, setPage] = useState({ width: 0, height: 0 });
	const onLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout;
		setPage({ width, height });
	};

	return (
		<View
			style={styles.root}
			onLayout={onLayout}
			// Every touch on the page is the tutorial's while it is up, and the
			// first one let go closes it.
			onStartShouldSetResponder={() => true}
			onResponderRelease={onDone}
			accessible
			accessibilityRole="button"
			accessibilityLabel={closeLabel}
			onAccessibilityTap={onDone}
			accessibilityViewIsModal
		>
			{page.width > 0 && (
				<Svg
					width={page.width}
					height={page.height}
					style={StyleSheet.absoluteFill}
				>
					<Path
						d={scrimPath(page.width, page.height, holes)}
						fill={TUTORIAL_SCRIM}
						fillRule="evenodd"
					/>
				</Svg>
			)}
			{holes.map((h) => (
				<View
					key={`${h.x},${h.y}`}
					pointerEvents="none"
					style={[
						styles.ring,
						{ left: h.x, top: h.y, width: h.width, height: h.height },
					]}
				/>
			))}
			<View style={StyleSheet.absoluteFill} pointerEvents="none">
				{children}
			</View>
		</View>
	);
}

/** "Got it", over "or tap anywhere": the page's close, drawn (the page itself takes the tap). */
export function GotIt() {
	return (
		<View style={styles.gotItWrap}>
			<View style={styles.gotIt}>
				<Text style={styles.gotItText}>Got it</Text>
			</View>
			<Text style={styles.anywhere}>or tap anywhere</Text>
		</View>
	);
}

/** A line of the words beside a lit control. */
export const TUTORIAL_LABEL_LINE = 19;

/** The words beside a lit control. */
export const tutorialLabel: TextStyle = {
	...textStyles.body,
	fontSize: 15,
	lineHeight: TUTORIAL_LABEL_LINE,
	fontWeight: "600",
	color: "#FFFFFF",
	textShadowColor: "rgba(0,0,0,0.4)",
	textShadowRadius: 4,
};

const styles = StyleSheet.create({
	root: { ...StyleSheet.absoluteFill, zIndex: 200 },
	/** The window's edge: what makes the lit control read as pointed at. */
	ring: {
		position: "absolute",
		borderRadius: 18,
		borderWidth: 2,
		borderColor: "rgba(255,255,255,0.95)",
	},
	gotItWrap: { alignItems: "center" },
	gotIt: {
		height: 48,
		paddingHorizontal: 30,
		borderRadius: 24,
		justifyContent: "center",
		backgroundColor: "#FFFFFF",
	},
	gotItText: { ...textStyles.body, fontWeight: "700", color: colors.ink },
	anywhere: {
		...textStyles.body,
		fontSize: 14,
		color: "rgba(255,255,255,0.6)",
		marginTop: 12,
	},
});
