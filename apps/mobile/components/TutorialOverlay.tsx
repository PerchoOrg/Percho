/**
 * A first-visit walk-through's page (phase416, shared since phase758): a dark
 * page with a lit window over the control a step is about, its words beside
 * the window, Skip, the steps as dots, and Next.
 *
 * Used by the feed's tutorial (`components/feed/FeedTutorial.tsx`) and the
 * Search tab's (`components/search/SearchTutorial.tsx`). Each knows where its
 * controls are; this file only draws.
 *
 * The window is four dark views AROUND a hole rather than one view with a
 * hole in it: nothing here needs `react-native-svg` or a mask, and the control
 * under the window is shown as the page really draws it.
 *
 * The whole page takes touches while it is up, the window included, so what
 * is underneath cannot be swiped and the control in the window cannot be
 * pressed by a finger that was aiming at "Next". A tap anywhere but Skip is
 * "Next" (owner, 2026-12-07: 「点击不是next的空白区域应该也可以进行下一步」);
 * Skip and Next are pressables of their own, so they take their taps first.
 */
import { useState } from "react";
import {
	type LayoutChangeEvent,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { TUTORIAL_SCRIM } from "../lib/feed/tutorial";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";

/** A box on the page, in the overlay's own coordinates. */
export interface TutorialBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Air between a control and the window's edge. */
export const WINDOW_PAD = 8;
/** Caption → window. */
const CAPTION_GAP = 18;

/** A control's box, with the window's air around it. */
export function padded(box: TutorialBox): TutorialBox {
	return {
		x: box.x - WINDOW_PAD,
		y: box.y - WINDOW_PAD,
		width: box.width + WINDOW_PAD * 2,
		height: box.height + WINDOW_PAD * 2,
	};
}

export function TutorialOverlay({
	hole,
	title,
	body,
	arrows,
	captionAtFoot,
	dots,
	index,
	lastLabel,
	skipLabel,
	skipInFoot,
	onNext,
	onSkip,
}: {
	/** The lit window, or null for a step about the whole page. */
	hole: TutorialBox | null;
	title: string;
	body: string;
	/** ← → over the words: the feed's swipe step. */
	arrows?: boolean;
	/** The words at the foot of the page, over a tab in the bar. */
	captionAtFoot?: boolean;
	/** One key per step, for the dots. */
	dots: readonly string[];
	index: number;
	/** The last step's button. */
	lastLabel: string;
	/** What Skip says to a screen reader. */
	skipLabel: string;
	/**
	 * Skip beside Next rather than at the top left: for a page that runs up
	 * under the status bar and has a control of its own up there (Search).
	 */
	skipInFoot?: boolean;
	onNext: () => void;
	onSkip: () => void;
}) {
	const [page, setPage] = useState({ width: 0, height: 0 });
	const onLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout;
		setPage({ width, height });
	};
	const last = index >= dots.length - 1;
	// The caption goes on whichever side of the window has the room.
	const captionBelow =
		hole !== null && hole.y + hole.height / 2 < page.height / 2;

	return (
		<View
			style={styles.root}
			onLayout={onLayout}
			// Every touch on the page is the walk-through's while it is up,
			// and one let go off the buttons moves it on.
			onStartShouldSetResponder={() => true}
			onResponderRelease={onNext}
			accessibilityViewIsModal
		>
			{hole === null ? (
				<View style={[StyleSheet.absoluteFill, styles.scrim]} />
			) : (
				<>
					<View
						style={[
							styles.scrim,
							styles.piece,
							{ left: 0, right: 0, top: 0, height: Math.max(0, hole.y) },
						]}
					/>
					<View
						style={[
							styles.scrim,
							styles.piece,
							{ left: 0, right: 0, top: hole.y + hole.height, bottom: 0 },
						]}
					/>
					<View
						style={[
							styles.scrim,
							styles.piece,
							{
								left: 0,
								top: hole.y,
								width: Math.max(0, hole.x),
								height: hole.height,
							},
						]}
					/>
					<View
						style={[
							styles.scrim,
							styles.piece,
							{
								left: hole.x + hole.width,
								right: 0,
								top: hole.y,
								height: hole.height,
							},
						]}
					/>
					<View
						pointerEvents="none"
						style={[
							styles.ring,
							{
								left: hole.x,
								top: hole.y,
								width: hole.width,
								height: hole.height,
							},
						]}
					/>
				</>
			)}

			{!skipInFoot && (
				<Pressable
					onPress={onSkip}
					hitSlop={14}
					accessibilityRole="button"
					accessibilityLabel={skipLabel}
					style={styles.skip}
				>
					<Text style={styles.skipText}>Skip</Text>
				</Pressable>
			)}

			<View
				style={[
					styles.caption,
					captionAtFoot
						? // Just over the bar, so it stands over the tab that is lit.
							{ bottom: CAPTION_GAP }
						: hole === null
							? styles.captionMiddle
							: captionBelow
								? { top: hole.y + hole.height + CAPTION_GAP }
								: { bottom: page.height - hole.y + CAPTION_GAP },
				]}
			>
				{arrows && (
					<Text style={styles.arrows} accessibilityElementsHidden>
						←　　→
					</Text>
				)}
				<Text style={styles.title}>{title}</Text>
				<Text style={styles.body}>{body}</Text>
				<View style={styles.foot}>
					<View style={styles.dots}>
						{dots.map((key, i) => (
							<View
								key={key}
								style={[styles.dot, i === index && styles.dotOn]}
							/>
						))}
					</View>
					<View style={styles.buttons}>
						{skipInFoot && !last && (
							<Pressable
								onPress={onSkip}
								hitSlop={14}
								accessibilityRole="button"
								accessibilityLabel={skipLabel}
							>
								<Text style={styles.skipText}>Skip</Text>
							</Pressable>
						)}
						<Pressable
							onPress={onNext}
							accessibilityRole="button"
							style={({ pressed }) => [styles.next, pressed && styles.pressed]}
						>
							<Text style={styles.nextText}>{last ? lastLabel : "Next"}</Text>
						</Pressable>
					</View>
				</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { ...StyleSheet.absoluteFill, zIndex: 200 },
	scrim: { backgroundColor: TUTORIAL_SCRIM },
	piece: { position: "absolute" },
	/** The window's edge: what makes the lit control read as pointed at. */
	ring: {
		position: "absolute",
		borderRadius: 18,
		borderWidth: 2,
		borderColor: "rgba(255,255,255,0.95)",
	},
	skip: { position: "absolute", top: 10, left: 20 },
	skipText: { ...textStyles.body, color: "rgba(255,255,255,0.86)" },
	caption: { position: "absolute", left: 24, right: 24 },
	captionMiddle: { top: "34%" },
	arrows: {
		fontSize: 40,
		lineHeight: 48,
		color: "#FFFFFF",
		marginBottom: 14,
	},
	title: { ...textStyles.title2, color: "#FFFFFF" },
	body: {
		...textStyles.body,
		fontSize: 18,
		lineHeight: 25,
		color: "rgba(255,255,255,0.92)",
		marginTop: 8,
	},
	foot: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 22,
	},
	dots: { flexDirection: "row", gap: 6 },
	buttons: { flexDirection: "row", alignItems: "center", gap: 22 },
	dot: {
		width: 7,
		height: 7,
		borderRadius: 3.5,
		backgroundColor: "rgba(255,255,255,0.35)",
	},
	dotOn: { backgroundColor: "#FFFFFF" },
	next: {
		height: 44,
		paddingHorizontal: 22,
		borderRadius: 22,
		justifyContent: "center",
		backgroundColor: "#FFFFFF",
	},
	nextText: { ...textStyles.body, fontWeight: "600", color: colors.ink },
	pressed: { opacity: 0.7 },
});
