/**
 * What everybody on a link said of one place: who liked it, who may, who not,
 * each by name, and under them what was written (owner, 2026-12-31: 「看到谁谁谁
 * 点赞，谁谁谁点赞，以及谁谁谁说了什么话」). The same on the client's page
 * (`app/picks/[code].tsx`), as the web page has it, and on the agent's
 * (`app/agent/picks/[id].tsx`). Somebody who has not said their name is
 * counted, not named.
 */
import {
	PASS_REASONS,
	PASS_REASON_WORDS,
	type PlaceSaid,
} from "@percho/shared/picks";
import { Text as NativeText, StyleSheet, View } from "react-native";
import { colors, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

const GIVEN = {
	like: { glyph: "♥", color: redline.saved, said: "Like" },
	maybe: { glyph: "?", color: colors.accent, said: "Maybe" },
	pass: { glyph: "✕", color: colors.ink, said: "Not for us" },
} as const;

/** A reason is its word on the agent's side already, its key on the client's. */
const reasonWords = (reason: string): string => {
	const key = PASS_REASONS.find((r) => r === reason);
	return key ? PASS_REASON_WORDS[key] : reason;
};

export function Everybody({
	said,
	notes = said.notes,
}: {
	said: PlaceSaid;
	/** On the client's page, the others' alone: their own is in its own box. */
	notes?: PlaceSaid["notes"];
}) {
	return (
		<View style={s.all}>
			{(["like", "maybe", "pass"] as const).map((a) =>
				said[a].count > 0 ? (
					<View key={a} style={s.row} accessible>
						<Text
							style={[s.count, { color: GIVEN[a].color }]}
							accessibilityLabel={GIVEN[a].said}
						>
							{GIVEN[a].glyph}
						</Text>
						<NativeText style={[s.count, { color: GIVEN[a].color }]}>
							{said[a].count}
						</NativeText>
						<NativeText style={s.names}>{said[a].names.join(", ")}</NativeText>
					</View>
				) : null,
			)}
			{notes.map((n, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: two people may go by one name, and write the same
				<View key={i} style={s.note}>
					<View style={s.by}>
						{n.name ? (
							<NativeText style={s.name}>{n.name}</NativeText>
						) : (
							<Text style={s.name}>Someone</Text>
						)}
						{n.reason ? (
							<Text style={s.reason}>{reasonWords(n.reason)}</Text>
						) : null}
					</View>
					{n.note ? <NativeText style={s.words}>{n.note}</NativeText> : null}
				</View>
			))}
		</View>
	);
}

const s = StyleSheet.create({
	all: { gap: 8 },
	row: { flexDirection: "row", gap: 5 },
	count: { ...textStyles.headline, fontSize: 15, lineHeight: 21 },
	names: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 21,
		color: colors.ink,
		flex: 1,
		marginLeft: 5,
	},
	note: {
		backgroundColor: colors.surface2,
		borderRadius: 9,
		paddingHorizontal: 11,
		paddingVertical: 8,
	},
	by: { flexDirection: "row", flexWrap: "wrap", columnGap: 8 },
	name: {
		...textStyles.footnote,
		fontSize: 13.5,
		fontWeight: "700",
		color: colors.ink,
	},
	reason: { ...textStyles.footnote, fontSize: 13.5, color: colors.ink2 },
	words: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 21,
		color: colors.ink,
		marginTop: 1,
	},
});
