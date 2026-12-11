/**
 * Community Picks by state (phase902; owner: 「closed也放到community picks部分
 * 加一个filter by state」): All, Draft (phase904, while one waits), New homes,
 * Opened, Not opened, Closed — a state with nothing in it is not offered.
 * Words only, no counts.
 */
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import { type PickFilter, picksIn } from "../../lib/agent/picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** A list's state, or the draft's. */
export type ListFilter = PickFilter | "draft";

const FILTERS: readonly { key: ListFilter; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "draft", label: "Draft" },
	{ key: "act", label: "New homes" },
	{ key: "open", label: "Opened" },
	{ key: "wait", label: "Not opened" },
	{ key: "closed", label: "Closed" },
];

export function PicksFilter({
	picks,
	hasDraft = false,
	value,
	onChange,
}: {
	picks: readonly PickListItem[];
	hasDraft?: boolean;
	value: ListFilter;
	onChange: (f: ListFilter) => void;
}) {
	const shown = FILTERS.filter((f) =>
		f.key === "all"
			? true
			: f.key === "draft"
				? hasDraft
				: picksIn(picks, f.key).length > 0,
	);
	if (shown.length <= 2) return null;
	return (
		<ScrollView
			horizontal
			showsHorizontalScrollIndicator={false}
			style={styles.scroll}
			contentContainerStyle={styles.row}
		>
			{shown.map((f) => {
				const on = f.key === value;
				return (
					<Pressable
						key={f.key}
						style={[styles.chip, on && styles.on]}
						onPress={() => onChange(f.key)}
						accessibilityRole="button"
						accessibilityState={{ selected: on }}
					>
						<Text style={[styles.txt, on && styles.txtOn]}>{f.label}</Text>
					</Pressable>
				);
			})}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	scroll: { marginHorizontal: -20, marginBottom: 10 },
	row: { paddingHorizontal: 20, gap: 8 },
	chip: {
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingHorizontal: 13,
		height: 32,
		justifyContent: "center",
	},
	on: { backgroundColor: colors.accent, borderColor: colors.accent },
	txt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	txtOn: { color: colors.onCard },
});
