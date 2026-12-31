/**
 * The answers Search's sheets are made of (`SearchSheet`, `WhereSheet`): cells,
 * a line cut into parts, a question over them, and a field to type in.
 *
 * An option is its words — no counts printed — and one that would leave
 * nothing is greyed and cannot be chosen; chosen, it fills green.
 */
import { Children, type ReactNode, useState } from "react";
import {
	PixelRatio,
	Platform,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { cellWidth } from "../../lib/search/cell-width";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, TextInput } from "../Text";

export interface Option {
	key: string;
	label: string;
	on: boolean;
	/** How many places it would leave; none, and it cannot be chosen. */
	left: number;
	onPress: () => void;
}

/** A question whose answers are one line, cut into parts. */
export function Bar({ options }: { options: Option[] }) {
	return (
		<View style={styles.bar}>
			{options.map((o, i) => {
				const none = o.left === 0 && !o.on;
				return (
					<Pressable
						key={o.key}
						style={[styles.part, i > 0 && styles.partLine, o.on && styles.on]}
						onPress={o.onPress}
						disabled={none}
						accessibilityRole="button"
						accessibilityState={{ selected: o.on, disabled: none }}
						accessibilityLabel={o.label}
					>
						<Text
							style={[
								styles.optionTxt,
								o.on && styles.onTxt,
								none && styles.noneTxt,
							]}
							numberOfLines={1}
						>
							{o.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

/** Answers as cells, `columns` to a row, the last row from the left. */
export function Cells({
	columns,
	children,
}: {
	columns: 1 | 2 | 3 | 4;
	children: ReactNode;
}) {
	const [width, setWidth] = useState(0);
	// Android's points are not whole pixels, and the exact share of the row
	// comes back a hair too wide there: the last cell of each row wrapped.
	const cell =
		width <= 0
			? undefined
			: Platform.OS === "android"
				? cellWidth(width, columns, CELL_GAP, PixelRatio.get())
				: (width - CELL_GAP * (columns - 1)) / columns;
	return (
		<View
			style={styles.cellsRow}
			onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
		>
			{Children.map(children, (child) => (
				<View
					style={
						cell === undefined
							? { width: CELL_WIDTH[columns] }
							: { width: cell }
					}
				>
					{child}
				</View>
			))}
		</View>
	);
}

/** Before the row is measured: near enough, a frame at most. */
const CELL_WIDTH: Record<1 | 2 | 3 | 4, `${number}%`> = {
	1: "100%",
	2: "48%",
	3: "31%",
	4: "23%",
};
const CELL_GAP = 8;

export function Cell({ o, small }: { o: Option; small?: boolean }) {
	const none = o.left === 0 && !o.on;
	return (
		<Pressable
			style={[styles.cell, o.on && styles.on]}
			onPress={o.onPress}
			disabled={none}
			accessibilityRole="button"
			accessibilityState={{ selected: o.on, disabled: none }}
			accessibilityLabel={o.label}
		>
			<Text
				style={[
					styles.optionTxt,
					small && styles.cellSmallTxt,
					o.on && styles.onTxt,
					none && styles.noneTxt,
				]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.85}
			>
				{o.label}
			</Text>
		</Pressable>
	);
}

export function Group({ title }: { title: string }) {
	return <Text style={styles.group}>{title}</Text>;
}

export function Question({
	label,
	children,
}: { label: string; children: ReactNode }) {
	return (
		<View style={styles.question}>
			<Text style={styles.questionTxt}>{label}</Text>
			{children}
		</View>
	);
}

/** The field at the top of a list too long to look through. */
export function TypeField({
	value,
	onChange,
	placeholder,
}: {
	value: string;
	onChange: (typed: string) => void;
	placeholder: string;
}) {
	return (
		<View style={styles.field}>
			<TextInput
				value={value}
				onChangeText={onChange}
				placeholder={placeholder}
				placeholderTextColor={colors.ink3}
				style={styles.fieldTxt}
				autoCorrect={false}
				autoCapitalize="words"
				returnKeyType="done"
				clearButtonMode="while-editing"
			/>
		</View>
	);
}

/** Where a page opens from, and where one goes on: "›". */
export const rowStyles = StyleSheet.create({
	head: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 58,
	},
	words: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	sub: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	/** What is chosen behind it. */
	set: { color: colors.accent, fontWeight: "600" },
	chevron: { ...textStyles.title2, fontWeight: "400", color: colors.ink3 },
	/** Nothing to list. */
	none: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingVertical: 10,
	},
});

const styles = StyleSheet.create({
	group: {
		...textStyles.sectionHead,
		color: colors.ink,
		paddingTop: 18,
		paddingBottom: 2,
	},
	question: { paddingVertical: 6 },
	questionTxt: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingBottom: 6,
	},
	bar: {
		flexDirection: "row",
		height: 42,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: "hidden",
	},
	part: { flex: 1, alignItems: "center", justifyContent: "center" },
	partLine: { borderLeftWidth: 1, borderLeftColor: colors.border },
	cellsRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: CELL_GAP,
	},
	cell: {
		height: 44,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 6,
	},
	on: { backgroundColor: colors.accent, borderColor: colors.accent },
	optionTxt: { ...textStyles.footnote, color: colors.ink },
	cellSmallTxt: { fontSize: 14 },
	onTxt: { color: colors.surface, fontWeight: "600" },
	noneTxt: { color: colors.border },

	field: {
		height: 46,
		borderRadius: 12,
		backgroundColor: colors.surface2,
		justifyContent: "center",
		paddingHorizontal: 12,
		marginBottom: 6,
	},
	fieldTxt: { ...textStyles.body, color: colors.ink },
});
