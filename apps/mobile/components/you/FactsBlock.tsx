/**
 * A small table of facts written for one buyer, above the communities of
 * their page (phase1063.13 on the web, here since phase1122): a title, column
 * heads when there are any, rows of a label and its values, and where the
 * figures are from. A table wider than the card scrolls sideways in it.
 */
import { ScrollView, StyleSheet, View } from "react-native";
import type { BuyerPickPage } from "../../lib/you/agent-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

type Block = NonNullable<
	Extract<BuyerPickPage, { closed: false }>["blocks"]
>[number];

const PAD = 14;
const LABEL = 112;
/** The narrowest a value's column is before the table scrolls. */
const CELL_MIN = 100;

export function FactsBlock({ block, width }: { block: Block; width: number }) {
	const cols = Math.max(...block.rows.map((r) => r.values.length));
	const cell = {
		width: Math.max(CELL_MIN, Math.floor((width - PAD * 2 - LABEL) / cols)),
	};
	return (
		<View style={styles.block}>
			<Text style={styles.title}>{block.title.en}</Text>
			<ScrollView
				horizontal
				alwaysBounceHorizontal={false}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={styles.table}
			>
				<View>
					{block.columns.length > 0 ? (
						<View style={styles.row}>
							<View style={styles.label} />
							{block.columns.map((c) => (
								<Text key={c.en} style={[styles.head, cell]}>
									{c.en}
								</Text>
							))}
						</View>
					) : null}
					{block.rows.map((row) => (
						<View key={row.label.en} style={[styles.row, styles.line]}>
							<Text style={[styles.label, styles.labelTxt]}>
								{row.label.en}
							</Text>
							{row.values.map((v, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of cells, two may read alike
								<Text key={i} style={[styles.value, cell]}>
									{v.en}
								</Text>
							))}
						</View>
					))}
				</View>
			</ScrollView>
			{block.source ? (
				<Text style={styles.source}>{block.source.en}</Text>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	block: {
		marginTop: 20,
		borderRadius: radii.tile + 4,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingVertical: PAD,
	},
	title: {
		...textStyles.headline,
		color: colors.ink,
		paddingHorizontal: PAD,
		marginBottom: 6,
	},
	table: { paddingHorizontal: PAD },
	row: { flexDirection: "row", paddingVertical: 6 },
	line: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	label: { width: LABEL, paddingRight: 10 },
	labelTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	head: {
		...textStyles.note,
		fontWeight: "600",
		color: colors.ink2,
		paddingRight: 10,
	},
	value: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.ink,
		paddingRight: 10,
	},
	source: {
		...textStyles.note,
		color: colors.ink3,
		paddingHorizontal: PAD,
		marginTop: 8,
	},
});
