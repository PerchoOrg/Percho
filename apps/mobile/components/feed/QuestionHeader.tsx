/**
 * The block above a question card (phase979): the owner's header from his
 * `Percho-V4.html` — the mark, "Tune your feed", My picks — over the question
 * itself, at the block's size: a 38-point row and the question in the rest of
 * the block's 106, two lines at 29 (his 34 does not fit; `/demos/question-cards-v7`
 * showed it at this size, 「可以」).
 *
 * Its own file because the place block's rules are not its rules: a place
 * line is one line that shrinks, and the block carries no wordmark and no
 * button of its own (`theme/place-block.test.ts`). The question is set on the
 * two lines the bank gives it, and does not shrink — iOS clips a shrunk line
 * that has a `lineHeight`.
 *
 * A question the bank gives one line (phase1514, "What brings you here?";
 * owner 2026-12-29: 「放在同一行不行吗」) is set larger on that line and a
 * little lower, so the block is as full as with two (`/demos/content-first-v1`).
 */
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { feedHeader, fonts, questionCard } from "../../theme/tokens";
import { Text } from "../Text";
import { PerchoMark, QuestionGlyph } from "../cards/QuestionGlyph";

const ROW = 38;
const MARK = 28;
const NAME = 17.5;
const PICKS = 14.2;
const TITLE = 29;
const TITLE_LINE = 32;
const ONE_LINE = 32;
const ONE_LINE_HEIGHT = 38;

export function QuestionHeader({
	title,
	withTitle,
	k,
	edge,
	onOpenPicks,
}: {
	/** The question, its line break kept. */
	title: string;
	/** False where the block has room for its first row only. */
	withTitle: boolean;
	/** The block's scale (`headerScale`). */
	k: number;
	/** The block's side margin, so My picks' target reaches the edge. */
	edge: number;
	onOpenPicks?: () => void;
}) {
	const styles = useMemo(() => sheet(k), [k]);
	const oneLine = !title.includes("\n");
	return (
		<>
			<View style={styles.row}>
				<View style={styles.id} accessible accessibilityRole="header">
					<PerchoMark width={MARK * k} />
					<Text style={styles.name} numberOfLines={1}>
						Tune your feed
					</Text>
				</View>
				{onOpenPicks !== undefined && (
					<Pressable
						onPress={onOpenPicks}
						accessibilityRole="button"
						accessibilityLabel="My picks"
						hitSlop={{ top: 6, bottom: 6, left: 8, right: edge }}
						style={({ pressed }) => [styles.picks, pressed && styles.pressed]}
					>
						<QuestionGlyph
							name="settings"
							size={18 * k}
							color={questionCard.green}
							strokeWidth={1.85}
						/>
						<Text style={styles.picksLabel}>My picks</Text>
					</Pressable>
				)}
			</View>
			{withTitle && (
				<Text
					style={[styles.title, oneLine && styles.oneLine]}
					numberOfLines={2}
					accessibilityRole="header"
				>
					{title}
				</Text>
			)}
		</>
	);
}

function sheet(k: number) {
	return StyleSheet.create({
		row: {
			height: ROW * k,
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "space-between",
		},
		id: { flexDirection: "row", alignItems: "center", gap: 8 * k },
		name: {
			fontFamily: fonts.ui,
			fontSize: NAME * k,
			fontWeight: "700",
			letterSpacing: -0.6,
			color: questionCard.green,
		},
		picks: {
			flexDirection: "row",
			alignItems: "center",
			gap: 6 * k,
			height: ROW * k,
			paddingLeft: 8 * k,
			borderRadius: 10 * k,
		},
		pressed: { backgroundColor: feedHeader.mapPressed },
		picksLabel: {
			fontFamily: fonts.ui,
			fontSize: PICKS * k,
			fontWeight: "700",
			letterSpacing: -0.2,
			color: questionCard.green,
		},
		title: {
			marginTop: 2 * k,
			fontFamily: fonts.ui,
			fontSize: TITLE * k,
			lineHeight: TITLE_LINE * k,
			fontWeight: "700",
			letterSpacing: -1.2,
			color: questionCard.ink,
		},
		oneLine: {
			marginTop: 10 * k,
			fontSize: ONE_LINE * k,
			lineHeight: ONE_LINE_HEIGHT * k,
			letterSpacing: -1.4,
		},
	});
}
