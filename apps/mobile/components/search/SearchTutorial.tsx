/**
 * The Search tab's first-visit tutorial (phase758; data in
 * `lib/search/tutorial.ts`). Shown once, over the list, the first time the
 * tab is open on it. One page since phase784 (owner: 「c+d」 off
 * `/demos/tutorial-v1`): the box, the slots and kinds, the first tile and the
 * Map button lit at once and numbered, a line for each in a box over the Map
 * button, and a tap anywhere closes it.
 *
 * Its controls are measured where they are drawn (`Finder`'s rows and first
 * tile, the search box, the Map button) rather than worked out from
 * constants: the slots row grows with what is chosen and the box sits under
 * the status bar. The tab bar dims with it (`TabBar`'s `spot`).
 */
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { union } from "../../lib/feed/tutorial";
import {
	type SearchTutorialTarget,
	searchPageItems,
} from "../../lib/search/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import {
	GotIt,
	type TutorialBox,
	TutorialOverlay,
	padded,
} from "../TutorialOverlay";

export type SearchTutorialBoxes = Partial<
	Record<SearchTutorialTarget, TutorialBox>
>;

/** No tab is lit: the whole bar dims. */
const NO_TABS: readonly string[] = [];
const BADGE = 26;

export function SearchTutorial({
	boxes,
	onDone,
}: {
	/** Each control's box, in the coordinates of the view this fills. */
	boxes: SearchTutorialBoxes;
	onDone: () => void;
}) {
	const [items] = useState(() =>
		searchPageItems(boxes).map((item) => {
			const lit = item.targets
				.map((t) => boxes[t])
				.filter((b): b is TutorialBox => b !== undefined);
			const [first, ...rest] = lit;
			return {
				...item,
				hole: first ? padded(rest.reduce(union, first)) : null,
			};
		}),
	);
	const [height, setHeight] = useState(0);
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot(NO_TABS);
		return () => setBarSpot(null);
	}, [setBarSpot]);

	const holes = items.flatMap((i) => (i.hole ? [i.hole] : []));
	// The lines sit over the Map button, at the foot of the list.
	const map = items.find((i) => i.targets.includes("switch"))?.hole;
	const done = () => {
		trackUsage({
			type: "tutorial_end",
			page: "search",
			step: 0,
			steps: 1,
			skipped: false,
		});
		onDone();
	};

	return (
		<TutorialOverlay
			holes={holes}
			closeLabel="How Search works. Tap to start searching."
			onDone={done}
		>
			<View
				style={StyleSheet.absoluteFill}
				onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
			>
				{items.map((i) =>
					i.hole ? (
						<View
							key={i.n}
							style={[
								styles.badge,
								{
									left: i.hole.x + i.hole.width - BADGE + 6,
									top: i.hole.y - BADGE / 2,
								},
							]}
						>
							<Text style={styles.badgeText}>{i.n}</Text>
						</View>
					) : null,
				)}
				{height > 0 && (
					<View
						style={[styles.legend, { bottom: map ? height - map.y + 14 : 24 }]}
					>
						{items.map((i) => (
							<View key={i.n} style={styles.line}>
								<View style={styles.lineBadge}>
									<Text style={styles.badgeText}>{i.n}</Text>
								</View>
								<Text style={styles.words}>{i.words}</Text>
							</View>
						))}
						<View style={styles.gotIt}>
							<GotIt />
						</View>
					</View>
				)}
			</View>
		</TutorialOverlay>
	);
}

const styles = StyleSheet.create({
	badge: {
		position: "absolute",
		width: BADGE,
		height: BADGE,
		borderRadius: BADGE / 2,
		backgroundColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	badgeText: {
		...textStyles.body,
		fontSize: 14,
		lineHeight: 18,
		fontWeight: "700",
		color: colors.ink,
	},
	/** Its own dark ground, so it reads over a lit tile on a short phone. */
	legend: {
		position: "absolute",
		left: 16,
		right: 16,
		borderRadius: 18,
		padding: 16,
		backgroundColor: "rgba(14,13,11,0.92)",
	},
	line: { flexDirection: "row", gap: 12, marginBottom: 12 },
	lineBadge: {
		width: BADGE,
		height: BADGE,
		borderRadius: BADGE / 2,
		backgroundColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	words: {
		...textStyles.body,
		flex: 1,
		fontSize: 17,
		lineHeight: 23,
		color: "#FFFFFF",
	},
	gotIt: { marginTop: 8 },
});
