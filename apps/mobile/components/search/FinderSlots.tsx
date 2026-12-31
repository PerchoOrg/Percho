import {
	type FinderPlace,
	budgetWords,
	groupsOn,
	kindsWords,
	searchMoreCount,
	searchWhereWords,
} from "@percho/shared/finder";
/**
 * Search's conditions in one row — Where, Price, Home type, More — each the
 * button of its own sheet (`SearchSheet`), and Clear once something is set.
 *
 * Outlined, and filled green when set (phase745; owner took "2" on
 * `/demos/search-switch-v1`, the row Zillow and Redfin have). Where is places
 * and the drive to work, the price a range (phase1095).
 *
 * Over the list and, since phase1600, over the map, in the same place under
 * the search box (owner, 2026-12-31: 「地图视角没有filtering」): the map drew
 * what the conditions left, and they could be set on the list alone.
 */
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { WherePlaces } from "../../lib/search/where-places";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { androidLift } from "../android-edge";
import { SearchSheet, type SearchSheetName } from "./SearchSheet";

export function FinderSlots({
	places,
	where,
	onMap = false,
	onDone,
}: {
	/** Every place the conditions choose among. */
	places: readonly FinderPlace[];
	where: WherePlaces;
	/** Over the map: each button is a white one of its own. */
	onMap?: boolean;
	/** A sheet was put away. */
	onDone?: () => void;
}) {
	const filters = useFinderStore((s) => s.filters);
	const setFilters = useFinderStore((s) => s.setFilters);
	const clear = useFinderStore((s) => s.clear);
	const [sheet, setSheet] = useState<SearchSheetName | null>(null);
	// A place of work alone narrows nothing, but it is something to clear.
	const narrowed = groupsOn(filters).length > 0 || filters.commute !== null;
	const more = searchMoreCount(filters);

	const slot = (name: SearchSheetName, words: string, set: boolean) => (
		<Pressable
			style={[styles.slot, onMap && styles.lifted, set && styles.slotOn]}
			onPress={() => setSheet(name)}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[styles.slotTxt, set && styles.slotTxtOn]} numberOfLines={1}>
				{words}
			</Text>
			<Text style={[styles.caret, set && styles.slotTxtOn]}>▾</Text>
		</Pressable>
	);

	return (
		<View>
			{/* A row that scrolls: a slot grows with what is chosen in it. */}
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={styles.slots}
			>
				{slot(
					"where",
					searchWhereWords(filters),
					filters.where.length > 0 || filters.commute !== null,
				)}
				{slot(
					"price",
					budgetWords(filters.budget, "Price", "–"),
					filters.budget !== null,
				)}
				{slot(
					"kinds",
					kindsWords(filters.kinds, "Home type"),
					filters.kinds.length > 0,
				)}
				{slot("more", more > 0 ? `More · ${more}` : "More", more > 0)}
				{narrowed && (
					<Pressable
						style={onMap && [styles.slot, styles.lifted]}
						onPress={clear}
						hitSlop={onMap ? 0 : 10}
						accessibilityRole="button"
					>
						<Text style={styles.clear}>Clear</Text>
					</Pressable>
				)}
			</ScrollView>

			<SearchSheet
				sheet={sheet}
				places={places}
				where={where}
				filters={filters}
				onChange={setFilters}
				onClose={() => {
					setSheet(null);
					onDone?.();
				}}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	slots: {
		paddingHorizontal: 16,
		paddingTop: 6,
		paddingBottom: 10,
		gap: 6,
		alignItems: "center",
	},
	slot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		height: 36,
		paddingHorizontal: 10,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: colors.border,
	},
	/** On the map: the search box's own lift. */
	lifted: {
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.08,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 2 },
		...androidLift(4),
	},
	slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	slotTxt: { ...textStyles.footnote, fontWeight: "500", color: colors.ink },
	slotTxtOn: { color: colors.surface, fontWeight: "600" },
	caret: { fontSize: 11, color: colors.ink2 },
	clear: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		paddingHorizontal: 4,
	},
});
