/**
 * The question cards' two sheets (phase979, the owner's `Percho-V4.html`):
 *
 *   · Up next — what an answer brings: the places the feed deals next, as
 *     the deck holds them once the answer has re-dealt it;
 *   · My picks — every question in that look, with what was said, to change
 *     or clear here without waiting for the card to come round again.
 */
import { useState } from "react";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { fonts, questionCard as q } from "../../theme/tokens";
import { BottomSheet } from "../BottomSheet";
import { QuestionGlyph } from "../cards/QuestionGlyph";

export interface UpNext {
	/** "Lakes and trails". */
	title: string;
	/** A door's own line on what it does, or none. */
	note?: string | undefined;
	/** A door's picture, shown over the list. */
	photo?: string | undefined;
	/** The next places dealt: name and where. */
	places: readonly { name: string; where: string }[];
}

export function UpNextSheet({
	next,
	onClose,
}: {
	next: UpNext | null;
	onClose: () => void;
}) {
	return (
		<BottomSheet visible={next !== null} detent="large" onClose={onClose}>
			{next && (
				<ScrollView contentContainerStyle={styles.body}>
					<Text style={styles.title}>Up next</Text>
					<Text style={styles.lead}>
						<Text style={styles.leadStrong}>{next.title}</Text>
						{next.note !== undefined
							? `. ${next.note}`
							: ". Coming up in your feed:"}
					</Text>
					{next.photo !== undefined && (
						<View style={styles.strip}>
							<Image
								source={{ uri: next.photo }}
								style={StyleSheet.absoluteFill}
								resizeMode="cover"
							/>
						</View>
					)}
					{next.places.map((p) => (
						<View key={`${p.name}|${p.where}`} style={styles.place}>
							<Text style={styles.placeName} numberOfLines={1}>
								{p.name}
							</Text>
							<Text style={styles.placeWhere} numberOfLines={1}>
								{p.where}
							</Text>
						</View>
					))}
				</ScrollView>
			)}
		</BottomSheet>
	);
}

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
	leadStrong: { fontWeight: "700", color: q.ink },
	strip: {
		height: 180,
		borderRadius: 16,
		overflow: "hidden",
		backgroundColor: q.photoFill,
		marginBottom: 8,
	},
	place: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		gap: 12,
		paddingVertical: 14,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: q.edge,
	},
	placeName: {
		flexShrink: 1,
		fontFamily: fonts.ui,
		fontSize: 16,
		color: q.ink,
	},
	placeWhere: { fontFamily: fonts.ui, fontSize: 14, color: q.soft },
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
