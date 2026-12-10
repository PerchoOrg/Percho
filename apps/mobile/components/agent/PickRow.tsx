/**
 * One client's Community Picks list as a row (phase888, moved here in
 * phase890 for the Agent tab and its See all page): their initials, name,
 * how many communities and when it was opened, what they answered, and the
 * new homes waiting to be sent.
 */
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import { answeredLine, initials, pickLine } from "../../lib/agent/picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function PickRow({
	pick,
	first,
}: { pick: PickListItem; first?: boolean }) {
	const answered = answeredLine(pick);
	return (
		<Pressable
			style={[styles.row, first && styles.first]}
			onPress={() =>
				router.push({ pathname: "/agent/picks/[id]", params: { id: pick.id } })
			}
			accessibilityRole="button"
		>
			<View style={styles.avatar}>
				<Text style={styles.initials}>{initials(pick.clientName)}</Text>
			</View>
			<View style={styles.text}>
				<Text style={styles.name} numberOfLines={1}>
					{pick.clientName}
				</Text>
				<Text style={styles.sub} numberOfLines={1}>
					{pickLine(pick)}
				</Text>
				{answered ? <Text style={styles.answered}>{answered}</Text> : null}
			</View>
			{pick.newHomes > 0 && !pick.closed ? (
				<View style={styles.new}>
					<Text style={styles.newTxt}>{pick.newHomes} new</Text>
				</View>
			) : null}
			<Text style={styles.chevron}>›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	first: { borderTopWidth: 0 },
	avatar: {
		width: 44,
		height: 44,
		borderRadius: 22,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.headline, color: colors.accent },
	text: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	sub: { ...textStyles.footnote, color: colors.ink2 },
	answered: { ...textStyles.footnote, color: colors.neg },
	new: {
		backgroundColor: colors.accent,
		borderRadius: radii.pill,
		paddingHorizontal: 8,
		paddingVertical: 2,
	},
	newTxt: { ...textStyles.caption, color: colors.onCard },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
});
