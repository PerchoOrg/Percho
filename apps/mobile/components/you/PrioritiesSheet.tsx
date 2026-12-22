/**
 * "What matters to you", to set (phase1083; owner, 2026-12-20, 「全部按照推荐
 * 的做」 on `/demos/app-subtraction-v1`).
 *
 * The five every place's page is laid out by — Safety, Schools, Convenience,
 * Potential, Cost (`@percho/shared/priorities`) — each on four steps. They were
 * five rows and twenty dots open on the You tab; the tab now has one row that
 * says what is set high (`lib/you/priority-summary.ts`) and opens this.
 *
 * The dots fill from the first up to the chosen step and the step is written
 * under the name (phase730).
 */
import { PRIORITIES, WEIGHT_LABELS } from "@percho/shared/priorities";
import {
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { usePriorityStore } from "../../state/priorities";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";

/** The sheet's head, the title and the five rows, with the foot's room. */
const NEEDS = 410;

export function PrioritiesSheet({
	visible,
	onClose,
}: {
	visible: boolean;
	onClose: () => void;
}) {
	const weights = usePriorityStore((s) => s.weights);
	const setWeight = usePriorityStore((s) => s.setWeight);
	// Half a short screen cuts the last row off; there the sheet is the tall one.
	const { height } = useWindowDimensions();
	return (
		<BottomSheet
			visible={visible}
			detent={height * 0.5 >= NEEDS ? "medium" : "large"}
			onClose={onClose}
		>
			<Text style={styles.title}>What matters to you</Text>
			<ScrollView contentContainerStyle={styles.list}>
				{PRIORITIES.map((p) => {
					const weight = weights[p.key];
					return (
						<View key={p.key} style={styles.row}>
							<View style={styles.text}>
								<Text style={styles.label}>{p.label}</Text>
								<Text style={[styles.word, weight > 0 && styles.wordOn]}>
									{WEIGHT_LABELS[weight]}
								</Text>
							</View>
							<View style={styles.steps}>
								{WEIGHT_LABELS.map((weightLabel, w) => (
									<Pressable
										// The step's own meaning is its identity — these four
										// are fixed values, not a list that can reorder.
										key={weightLabel}
										onPress={() => setWeight(p.key, w)}
										style={styles.hit}
										accessibilityRole="button"
										accessibilityState={{ selected: weight === w }}
										accessibilityLabel={`${p.label}: ${weightLabel}`}
									>
										<View
											style={[
												styles.step,
												w <= weight &&
													(weight === 0 ? styles.stepNone : styles.stepOn),
											]}
										/>
									</Pressable>
								))}
							</View>
						</View>
					);
				})}
			</ScrollView>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	title: {
		...textStyles.headline,
		color: colors.ink,
		paddingHorizontal: 20,
		paddingBottom: 6,
	},
	list: { paddingHorizontal: 20, paddingBottom: 40 },
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingVertical: 10,
	},
	text: { flexShrink: 1 },
	label: { ...textStyles.headline, color: colors.ink },
	/** The chosen step in words, under the name (phase730). */
	word: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink3,
		marginTop: 1,
	},
	wordOn: { color: colors.accent },
	steps: { flexDirection: "row", alignItems: "center" },
	/** Each step's tap target: wider than the dot, and touching its neighbours. */
	hit: {
		width: 32,
		height: 40,
		alignItems: "center",
		justifyContent: "center",
	},
	/**
	 * Dots fill from the first up to the chosen step (phase730; owner: 「第一个
	 * 不能选 互动很奇怪」). Until then the first never filled, so choosing "Not
	 * really" emptied the row and read as nothing chosen.
	 */
	step: {
		width: 20,
		height: 20,
		borderRadius: 10,
		backgroundColor: colors.surface,
		borderWidth: 1.5,
		borderColor: colors.seriesMuted,
	},
	stepOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	/** "Not really": the first dot alone, grey — chosen, and not a green claim. */
	stepNone: { backgroundColor: colors.ink3, borderColor: colors.ink3 },
});
