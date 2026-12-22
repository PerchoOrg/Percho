/**
 * The question cards' sheet (phase979, the owner's `Percho-V4.html`): My
 * picks — every question in that look, with what was said, to change or clear
 * here without waiting for the card to come round again.
 *
 * Its sister sheet, Up next (what an answer brings), opened from the line an
 * answer left on the card's foot; that line went in phase1075, and the sheet
 * with it.
 */
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { fonts, questionCard as q } from "../../theme/tokens";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { QuestionGlyph } from "../cards/QuestionGlyph";

export interface PickTopic {
	cardId: string;
	topic: string;
	/** The answers' words, in the card's order. */
	answers: readonly string[];
	/** The answer given, by index; null when none. */
	chosen: number | null;
	/** Passed over without an answer. */
	skipped: boolean;
}

export function PicksSheet({
	visible,
	topics,
	onPick,
	onClear,
	onClose,
}: {
	visible: boolean;
	topics: readonly PickTopic[];
	onPick: (cardId: string, index: number) => void;
	onClear: (cardId: string) => void;
	onClose: () => void;
}) {
	const [open, setOpen] = useState<string | null>(null);
	return (
		<BottomSheet
			visible={visible}
			detent="large"
			onClose={() => {
				setOpen(null);
				onClose();
			}}
		>
			<ScrollView contentContainerStyle={styles.body}>
				<Text style={styles.title}>My picks</Text>
				<Text style={styles.lead}>Choose a topic to change your answer.</Text>
				{topics.map((t) => {
					const said =
						t.chosen !== null
							? (t.answers[t.chosen] ?? "")
							: t.skipped
								? "Skipped"
								: "No pick yet";
					return (
						<View key={t.cardId}>
							<Pressable
								style={styles.row}
								onPress={() => setOpen(open === t.cardId ? null : t.cardId)}
								accessibilityRole="button"
								accessibilityLabel={`${t.topic}: ${said}`}
							>
								<View style={styles.rowWords}>
									<Text style={styles.rowTopic}>{t.topic}</Text>
									<Text style={styles.rowSaid}>{said}</Text>
								</View>
								<QuestionGlyph name="edit" size={18} color={q.green} />
							</Pressable>
							{open === t.cardId && (
								<View style={styles.options}>
									{t.answers.map((label, i) => {
										const on = t.chosen === i;
										return (
											<Pressable
												key={label}
												style={[styles.option, on && styles.optionOn]}
												onPress={() => onPick(t.cardId, i)}
												accessibilityRole="button"
												accessibilityState={{ selected: on }}
											>
												<Text
													style={[styles.optionText, on && styles.optionTextOn]}
												>
													{label}
												</Text>
												{on && (
													<QuestionGlyph
														name="check"
														size={16}
														color={q.brand}
													/>
												)}
											</Pressable>
										);
									})}
									{t.chosen !== null && (
										<Pressable
											onPress={() => onClear(t.cardId)}
											accessibilityRole="button"
											style={styles.clear}
										>
											<Text style={styles.clearText}>Clear this answer</Text>
										</Pressable>
									)}
								</View>
							)}
						</View>
					);
				})}
			</ScrollView>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	body: { paddingHorizontal: 22, paddingBottom: 32 },
	title: {
		fontFamily: fonts.ui,
		fontSize: 26,
		fontWeight: "700",
		letterSpacing: -1.1,
		color: q.ink,
	},
	lead: {
		fontFamily: fonts.ui,
		fontSize: 16,
		lineHeight: 22,
		color: q.soft,
		marginTop: 8,
		marginBottom: 16,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingVertical: 14,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: q.edge,
	},
	rowWords: { flexShrink: 1 },
	rowTopic: {
		fontFamily: fonts.ui,
		fontSize: 16,
		fontWeight: "700",
		color: q.ink,
	},
	rowSaid: {
		fontFamily: fonts.ui,
		fontSize: 14,
		color: q.soft,
		marginTop: 2,
	},
	options: { paddingBottom: 12, gap: 6 },
	option: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 44,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: q.edge,
	},
	optionOn: { backgroundColor: q.chosenFill, borderColor: q.brand },
	optionText: { fontFamily: fonts.ui, fontSize: 15, color: q.ink },
	optionTextOn: { color: q.chosenInk, fontWeight: "600" },
	clear: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
	clearText: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "600",
		color: q.skip,
	},
});
