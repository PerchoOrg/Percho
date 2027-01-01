/**
 * What a typed search found, one card under another below the map (phase1500).
 * Owner, 2026-12-30, on `/demos/agent-first-screen-v2`: 「b - 竖着来」, of the
 * cards drawn across and drawn down; 「做」 on v3.
 *
 * The map over it draws the same places. A mark tapped there brings its card up
 * here; a card opens the place.
 */
import { type ReactNode, useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { type KindWord, colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { KindOutline } from "./KindOutline";

export interface PileItem {
	key: string;
	node: ReactNode;
	/** The place on the map it is the card of. */
	path?: string;
	/** What it is, which its outline has the colour of. */
	kind?: KindWord;
	/** Words on the page, not a card. */
	bare?: boolean;
}

export function SearchPile({
	title,
	answer,
	items,
	up,
	brought,
}: {
	title: string | null;
	/** The words that are answered: a new answer starts from its first card. */
	answer: string;
	items: readonly PileItem[];
	/** The place whose mark is ringed: its card has the ring too. */
	up: string | null;
	/** A mark was tapped: its card is brought into view. A new object each time. */
	brought: { path: string } | null;
}) {
	const list = useRef<ScrollView>(null);
	const tops = useRef(new Map<string, number>());

	// biome-ignore lint/correctness/useExhaustiveDependencies: run for each answer
	useEffect(() => {
		list.current?.scrollTo({ y: 0, animated: false });
	}, [answer]);

	useEffect(() => {
		const y = brought && tops.current.get(brought.path);
		if (y === null || y === undefined) return;
		list.current?.scrollTo({ y: Math.max(0, y - GAP), animated: true });
	}, [brought]);

	return (
		<View style={styles.pile}>
			{title ? (
				<Text style={styles.title} numberOfLines={2}>
					{title}
				</Text>
			) : (
				<View style={{ height: GAP + 4 }} />
			)}
			<ScrollView
				ref={list}
				style={styles.list}
				contentContainerStyle={styles.items}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
			>
				{items.map((i) => (
					<View
						key={i.key}
						style={i.bare ? null : styles.card}
						onLayout={(e) => {
							if (i.path) tops.current.set(i.path, e.nativeEvent.layout.y);
						}}
					>
						{i.node}
						{i.bare ? null : (
							<KindOutline kind={i.kind} up={!!i.path && i.path === up} />
						)}
					</View>
				))}
			</ScrollView>
		</View>
	);
}

/**
 * The card of a place with no video tour, and what can be done about it: the
 * place that was asked for, one of several that may have been meant, or the
 * words themselves. Closed until it is chosen where there are several.
 */
export function NoTourCard({
	name,
	line,
	onPress,
	children,
}: {
	name: string;
	line: string;
	onPress?: () => void;
	/** `TourActions`; none while the card is closed. */
	children?: ReactNode;
}) {
	return (
		<View style={styles.none}>
			<Pressable
				onPress={onPress}
				disabled={!onPress}
				style={styles.head}
				{...(onPress
					? {
							accessibilityRole: "button" as const,
							accessibilityState: { expanded: !!children },
						}
					: {})}
			>
				<View style={styles.words}>
					<Text style={styles.name} numberOfLines={2}>
						{name}
					</Text>
					<Text style={styles.line}>{line}</Text>
				</View>
				{onPress && !children ? <Text style={styles.more}>›</Text> : null}
			</Pressable>
			{children}
		</View>
	);
}

const GAP = 8;

const styles = StyleSheet.create({
	pile: {
		flex: 1,
		backgroundColor: colors.surface2,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	title: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.ink2,
		paddingHorizontal: 18,
		paddingTop: 11,
		paddingBottom: 7,
	},
	list: { flex: 1 },
	items: { gap: GAP, paddingHorizontal: 12, paddingBottom: 16 },
	card: {
		paddingHorizontal: 13,
		paddingVertical: 1,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
	},
	none: { gap: 10, paddingVertical: 12 },
	head: { flexDirection: "row", alignItems: "center", gap: 10 },
	words: { flex: 1 },
	name: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	more: { ...textStyles.title2, color: colors.ink3 },
});
