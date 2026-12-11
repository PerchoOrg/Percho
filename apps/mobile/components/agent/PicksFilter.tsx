/**
 * Community Picks by state (phase902; owner: 「closed也放到community picks部分
 * 加一个filter by state」): All, Active, Draft, Closed — the agent's own states
 * since phase921 (owner: 「agent自己管理就三种状态 active closed draft」). Draft
 * holds the one in Send picks and the lists made but not shared. A state with
 * nothing in it is not offered. Words only, no counts.
 */
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import { type PickFilter, picksIn } from "../../lib/agent/picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export type ListFilter = PickFilter;

const FILTERS: readonly { key: ListFilter; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "active", label: "Active" },
	{ key: "draft", label: "Draft" },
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
				? hasDraft || picksIn(picks, "draft").length > 0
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
