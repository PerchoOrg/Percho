/**
 * The covers of a Community Picks list in a row, each with the client's answer
 * on its corner — a client's row, a list in a conversation.
 */
import type { ThreadMark } from "@percho/shared/messages";
import { Image, StyleSheet, Text, View } from "react-native";
import { coverWideUrl } from "../lib/api/base";
import { colors, redline } from "../theme/tokens";
import { textStyles } from "../theme/typography";

/** Covers drawn before "+n". */
const STRIP = 6;
const COVER = 36;

const GLYPH = { like: "♥", maybe: "?", pass: "✕" } as const;

/** The answer as a small round mark. */
export function AnswerMark({ answer }: { answer: "like" | "maybe" | "pass" }) {
	return (
		<View style={[styles.mark, styles[answer]]}>
			<Text style={styles.markTxt}>{GLYPH[answer]}</Text>
		</View>
	);
}

export function CoverMarks({ marks }: { marks: readonly ThreadMark[] }) {
	const more = marks.length - STRIP;
	return (
		<View style={styles.strip}>
			{marks.slice(0, STRIP).map((m) => (
				<View key={m.id} style={styles.box}>
					<View style={styles.cover}>
						{m.cover ? (
							<Image
								resizeMethod="resize"
								source={{ uri: coverWideUrl(m.cover) }}
								style={StyleSheet.absoluteFill}
							/>
						) : null}
					</View>
					{m.answer ? (
						<View style={styles.corner}>
							<AnswerMark answer={m.answer} />
						</View>
					) : null}
				</View>
			))}
			{more > 0 ? <Text style={styles.more}>+{more}</Text> : null}
		</View>
	);
}

const styles = StyleSheet.create({
	strip: { flexDirection: "row", alignItems: "center", gap: 6 },
	box: { width: COVER, height: COVER },
	cover: {
		width: COVER,
		height: COVER,
		borderRadius: 8,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	corner: { position: "absolute", top: -4, right: -4 },
	mark: {
		width: 17,
		height: 17,
		borderRadius: 9,
		borderWidth: 1.5,
		borderColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	like: { backgroundColor: redline.saved },
	/** From a buyer's own page (phase1063). */
	maybe: { backgroundColor: colors.accent },
	pass: { backgroundColor: colors.ink2 },
	markTxt: {
		color: colors.onCard,
		fontSize: 9,
		lineHeight: 11,
		fontWeight: "700",
	},
	more: { ...textStyles.footnote, color: colors.ink3, marginLeft: 2 },
});
