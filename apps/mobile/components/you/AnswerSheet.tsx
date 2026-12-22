/**
 * One answered question, to turn or take back (phase741; owner, 2026-12-07,
 * on `/demos/community-filter-v3`: 「可以」).
 *
 * "You said" was a line to read: an answer given by mistake could only be
 * undone by resetting every preference. Here the question is shown again with
 * the door chosen marked; a tap on the other door turns the answer, and
 * Remove takes it back — the feed may then ask it again.
 *
 * An answer whose other door was never kept (a budget answered before the
 * second figure was stored) shows only its own door and Remove.
 */
import { Pressable, StyleSheet, View } from "react-native";
import type { AnsweredRow } from "../../lib/you/answered";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";

export function AnswerSheet({
	answer,
	onTurn,
	onRemove,
	onClose,
}: {
	/** The answer to show; null keeps the sheet closed. */
	answer: AnsweredRow | null;
	onTurn: (cardId: string) => void;
	onRemove: (cardId: string) => void;
	onClose: () => void;
}) {
	return (
		<BottomSheet visible={answer !== null} detent="medium" onClose={onClose}>
			{answer && (
				<View style={styles.body}>
					<Text style={styles.title}>{answer.prompt}</Text>
					<View style={styles.option} accessibilityState={{ selected: true }}>
						<Text style={[styles.optionTxt, styles.optionOn]}>
							{answer.label}
						</Text>
						<Text style={styles.check}>✓</Text>
					</View>
					{answer.other !== undefined && (
						<Pressable
							style={styles.option}
							onPress={() => onTurn(answer.cardId)}
							accessibilityRole="button"
							accessibilityLabel={`Change to ${answer.other}`}
						>
							<Text style={styles.optionTxt}>{answer.other}</Text>
						</Pressable>
					)}
					<Pressable
						style={styles.remove}
						onPress={() => onRemove(answer.cardId)}
						accessibilityRole="button"
					>
						<Text style={styles.removeTxt}>Remove this answer</Text>
					</Pressable>
					<Text style={styles.note}>
						Removed, the question may come up again between films.
					</Text>
				</View>
			)}
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	body: { paddingHorizontal: 20, paddingBottom: 24 },
	title: { ...textStyles.headline, color: colors.ink, paddingBottom: 12 },
	option: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 52,
		paddingHorizontal: 14,
		marginBottom: 8,
		borderRadius: 12,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	optionTxt: { ...textStyles.body, color: colors.ink, flexShrink: 1 },
	optionOn: { color: colors.accent, fontWeight: "600" },
	check: { ...textStyles.headline, color: colors.accent },
	remove: { minHeight: 48, justifyContent: "center", marginTop: 4 },
	removeTxt: { ...textStyles.body, color: colors.neg },
	note: { ...textStyles.footnote, color: colors.ink2 },
});
