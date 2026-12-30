/**
 * A first-visit walk-through's page (phase416, shared since phase758): a dark
 * page with a lit window over each control a step is about, its words beside
 * them, Skip, the steps as dots, and Next.
 *
 * Used by the Agent tab's (`components/agent/AgentTutorial.tsx`), which
 * knows where its controls are; this file only draws. The Search tab's went
 * in phase1083 and the feed's in phase1514 (`components/feed/SwipeHint.tsx`
 * took its place) — `arrows` and `doing` were the feed's, and have no caller.
 *
 * The page is one SVG path with a hole per window (`scrimPath`, phase785):
 * a step may light two controls far apart (Search's box and Map button). The
 * controls under the windows are shown as the page really draws them.
 *
 * The whole page takes touches while it is up, the window included, so what
 * is underneath cannot be swiped and the control in the window cannot be
 * pressed by a finger that was aiming at "Next". A tap anywhere but Skip is
 * "Next" (owner, 2026-12-07: 「点击不是next的空白区域应该也可以进行下一步」);
 * Skip and Next are pressables of their own, so they take their taps first.
 *
 * Since phase994 (owner, 2026-12-12, on the phone: 「guide里的文字错位了 …
 * skip统一放置 很多overlap」) the words sit on a solid panel, placed in the
 * largest stretch the windows leave free and never under the status bar
 * (`panelTop`, measured from the panel's own height), and Skip is always in
 * the panel beside Next — no longer at the page's top left on the feed.
 */
import { type ReactNode, useRef, useState } from "react";
import {
	type LayoutChangeEvent,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import {
	TUTORIAL_PANEL,
	TUTORIAL_SCRIM,
	panelTop,
	scrimPath,
} from "../lib/feed/tutorial";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Text } from "./Text";

/** A box on the page, in the overlay's own coordinates. */
export interface TutorialBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Air between a control and the window's edge. */
export const WINDOW_PAD = 8;
/** Panel → window, and panel → the page's edges. */
const CAPTION_GAP = 16;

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
	holes,
	title,
	body,
	arrows,
	dots,
	index,
	lastLabel,
	skipLabel,
	onNext,
	onSkip,
	doing,
}: {
	/** The lit windows; none for a step about the whole page. */
	holes: readonly TutorialBox[];
	title: string;
	body: string;
	/** ← → over the words: the feed's swipe step. */
	arrows?: boolean;
	/** One key per step, for the dots. */
	dots: readonly string[];
	index: number;
	/** The last step's button. */
	lastLabel: string;
	/** What Skip says to a screen reader. */
	skipLabel: string;
	onNext: () => void;
	onSkip: () => void;
	/**
	 * A step done by doing it (phase1326): touches go through the dark page to
	 * what is under it, there is no Next, and the caller moves on when it has
	 * been done. `top` is where the words stand, clear of the finger's way;
	 * `show` is drawn over the page, to show how.
	 */
	doing?: { top: number; arrow: string; show: ReactNode };
}) {
	const insets = useSafeAreaInsets();
	const root = useRef<View>(null);
	const [page, setPage] = useState({ width: 0, height: 0 });
	/** How far down the window this page starts: the status bar may be over it. */
	const [pageTop, setPageTop] = useState(0);
	const [panelHeight, setPanelHeight] = useState(0);
	const onLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout;
		setPage({ width, height });
		root.current?.measureInWindow((_x, y) => setPageTop(y));
	};
	const last = index >= dots.length - 1;
	const top =
		doing !== undefined
			? doing.top
			: page.height > 0 && panelHeight > 0
				? panelTop({
						holes,
						panelHeight,
						topLimit: Math.max(CAPTION_GAP, insets.top - pageTop + 8),
						bottomLimit: page.height - CAPTION_GAP,
						gap: CAPTION_GAP,
					})
				: null;

	return (
		<View
			ref={root}
			style={styles.root}
			onLayout={onLayout}
			// Every touch on the page is the walk-through's while it is up,
			// and one let go off the buttons moves it on — but for a step that is
			// done on what is under it.
			{...(doing
				? { pointerEvents: "box-none" as const }
				: {
						onStartShouldSetResponder: () => true,
						onResponderRelease: onNext,
						accessibilityViewIsModal: true,
					})}
		>
			{page.width > 0 && (
				<Svg
					width={page.width}
					height={page.height}
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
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

			<View
				style={[
					styles.panel,
					// Drawn once its height is known, then where it fits.
					top === null ? styles.unplaced : { top },
				]}
				onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}
			>
				{(arrows || doing) && (
					<Text style={styles.arrows} accessibilityElementsHidden>
						{doing ? doing.arrow : "←　　→"}
					</Text>
				)}
				<Text style={styles.title}>{title}</Text>
				<Text style={styles.body}>{body}</Text>
				<View style={styles.foot}>
					<View style={styles.dots}>
						{(dots.length > 1 ? dots : []).map((key, i) => (
							<View
								key={key}
								style={[styles.dot, i === index && styles.dotOn]}
							/>
						))}
					</View>
					<View style={styles.buttons}>
						{(!last || doing) && (
							<Pressable
								onPress={onSkip}
								hitSlop={14}
								accessibilityRole="button"
								accessibilityLabel={skipLabel}
							>
								<Text style={styles.skipText}>Skip</Text>
							</Pressable>
						)}
						{!doing && (
							<Pressable
								onPress={onNext}
								accessibilityRole="button"
								style={({ pressed }) => [
									styles.next,
									pressed && styles.pressed,
								]}
							>
								<Text style={styles.nextText}>{last ? lastLabel : "Next"}</Text>
							</Pressable>
						)}
					</View>
				</View>
			</View>
			{doing?.show}
		</View>
	);
}

const styles = StyleSheet.create({
	root: { ...StyleSheet.absoluteFill, zIndex: 200 },
	/** The window's edge: what makes the lit control read as pointed at. */
	ring: {
		position: "absolute",
		borderRadius: 18,
		borderWidth: 2,
		borderColor: "rgba(255,255,255,0.95)",
	},
	skipText: { ...textStyles.body, color: "rgba(255,255,255,0.86)" },
	/** The words on a solid panel, so nothing under the dark page shows through them. */
	panel: {
		position: "absolute",
		left: 16,
		right: 16,
		padding: 18,
		borderRadius: 18,
		backgroundColor: TUTORIAL_PANEL,
	},
	unplaced: { top: 0, opacity: 0 },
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
		marginTop: 16,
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
