/**
 * The page under the search box while it is in use (phase1653; drawn on
 * `/demos/search-live-v2`): with nothing typed, the parts of Atlanta and the
 * cities with the most communities, a tap each; typed, what the words name — a
 * part, a city, a high school, a school district, a metro area, a community.
 * Several can be chosen; what is stays at the top, and the button at the foot
 * says how many communities that leaves.
 */
import { whereLabel } from "@percho/shared/finder";
import { whereToggled } from "@percho/shared/finder-homes";
import { type ReactNode, useMemo } from "react";
import {
	KeyboardAvoidingView,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import {
	type Among,
	type Asked,
	leavesNone,
	showWords,
} from "../../lib/search/among";
import {
	type WhereChip,
	type WhereRow,
	whereChips,
} from "../../lib/search/where-places";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { TickButton } from "../agent/picks/flow-ui";
import { SheetFoot } from "./SheetFoot";
import { Pill, Pills } from "./options";

export function PlacePage({
	typed,
	rows,
	among,
	filters,
	onChange,
	onCommunity,
	pick,
	onDone,
	first,
	nothing = "Nothing by that name yet.",
	after,
	under,
	bottom,
}: {
	typed: string;
	/** What the words name (`whereNamed`). */
	rows: readonly WhereRow[];
	among: Among;
	filters: Asked;
	/** A place was chosen or taken out: the words that found it are done with. */
	onChange: (where: string[]) => void;
	/** A row with no key of its own; where every row has one, there is none. */
	onCommunity?: (row: WhereRow) => void;
	/** Where communities are picked: the circle beside each (phase1676). */
	pick?: {
		isOn: (id: string) => boolean;
		/** As many are picked as can be. */
		full: boolean;
		onPick: (id: string) => void;
	};
	onDone: () => void;
	/** A group over the parts of Atlanta, with nothing typed. */
	first?: { title: string; chips: readonly WhereChip[] };
	/** What is said when the words name no place; null when something else answers them. */
	nothing?: string | null;
	/** The last row under what is typed. */
	after?: ReactNode;
	/** Under the places, with nothing typed. */
	under?: ReactNode;
	bottom?: number;
}) {
	const { where } = filters;
	const chips = useMemo(
		() => whereChips(among.places.filter((p) => !p.level)),
		[among.places],
	);
	const toggle = (key: string) =>
		onChange(whereToggled(among.places, where, key));
	const seen = new Set(
		[...(first?.chips ?? []), ...chips.parts, ...chips.cities].map(
			(c) => c.key,
		),
	);
	const others = where
		.filter((key) => !seen.has(key))
		.map((key) => ({ key, label: whereLabel(key) }));
	const pills = (list: readonly WhereChip[]) => (
		<Pills>
			{list.map(({ key, label }) => (
				<Pill
					key={key}
					label={label}
					on={where.includes(key)}
					none={leavesNone(among, filters, { where: [key] })}
					onPress={() => toggle(key)}
				/>
			))}
		</Pills>
	);
	return (
		<KeyboardAvoidingView style={styles.fill} behavior="padding">
			<ScrollView
				style={styles.fill}
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
			>
				{typed.trim() ? (
					<>
						{rows.map((row) => {
							const words = (
								<>
									<Text style={styles.name} numberOfLines={1}>
										{row.name}
									</Text>
									<Text style={styles.sub} numberOfLines={1}>
										{row.sub}
									</Text>
								</>
							);
							if (pick && !row.key) {
								const on = pick.isOn(row.id);
								return (
									<View key={row.id} style={styles.row}>
										<Pressable
											style={({ pressed }) => [
												styles.opens,
												pressed && styles.pressed,
											]}
											onPress={() => onCommunity?.(row)}
											accessibilityRole="button"
										>
											{words}
										</Pressable>
										<TickButton
											on={on}
											blocked={pick.full && !on}
											label={row.name}
											onPress={() => pick.onPick(row.id)}
										/>
									</View>
								);
							}
							const on = row.key !== undefined && where.includes(row.key);
							return (
								<Pressable
									key={row.id}
									style={styles.row}
									onPress={() =>
										row.key ? toggle(row.key) : onCommunity?.(row)
									}
									accessibilityRole="button"
									accessibilityState={{ selected: on }}
								>
									<View style={styles.words}>{words}</View>
									{on && <Text style={styles.tick}>✓</Text>}
								</Pressable>
							);
						})}
						{rows.length === 0 && nothing && (
							<Text style={styles.none}>{nothing}</Text>
						)}
						{after}
					</>
				) : (
					<>
						{others.length > 0 && (
							<View style={styles.others}>{pills(others)}</View>
						)}
						{first && first.chips.length > 0 && (
							<>
								<Text style={styles.group}>{first.title}</Text>
								{pills(first.chips)}
							</>
						)}
						<Text style={styles.group}>Parts of Atlanta</Text>
						{pills(chips.parts)}
						<Text style={styles.group}>Cities</Text>
						{pills(chips.cities)}
						{under}
					</>
				)}
			</ScrollView>
			<SheetFoot
				clear="Clear"
				onClear={() => onChange([])}
				canClear={where.length > 0}
				show={showWords(among, filters)}
				onShow={onDone}
				{...(bottom !== undefined ? { bottom } : {})}
			/>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1, backgroundColor: colors.surface },
	body: { paddingHorizontal: 20, paddingBottom: 20 },
	others: { paddingTop: 12 },
	group: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		paddingTop: 18,
		paddingBottom: 10,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 58,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	words: { flex: 1, minWidth: 0 },
	opens: {
		flex: 1,
		minWidth: 0,
		alignSelf: "stretch",
		justifyContent: "center",
	},
	pressed: { opacity: 0.6 },
	name: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	sub: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	tick: { fontSize: 18, fontWeight: "700", color: colors.accent },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		paddingTop: 18,
		paddingBottom: 10,
	},
});
