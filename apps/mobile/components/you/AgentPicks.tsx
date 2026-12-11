/**
 * Community Picks — headed with the agent's own word for them since
 * phase940 (owner: 「you的第一个小标题应该也要 community picks」; "FROM YOUR
 * AGENT" until then). The Community Picks an agent sent this buyer (phase912;
 * owner: 「buyer login后应该能看到share给他的community picks」, then 「a + b」).
 * Found by the account's email (`lib/you/agent-picks.ts`); nothing shows
 * until there is one. A row opens the list in the app (`app/picks/[code].tsx`,
 * phase919; owner: 「要in app 查看 不要跳转到网页最好」) — the hearts and notes
 * there reach the agent as the web page's do — and the rows read again when
 * the tab is shown.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { PICKS } from "../../lib/agent/words";
import {
	type BuyerPick,
	buyerPickLine,
	listMyPicks,
} from "../../lib/you/agent-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function AgentPicks({ signedIn }: { signedIn: boolean }) {
	const [picks, setPicks] = useState<BuyerPick[]>([]);

	const load = useCallback(() => {
		if (!signedIn) {
			setPicks([]);
			return;
		}
		void listMyPicks().then((r) => {
			if (r.ok) setPicks(r.data.picks);
		});
	}, [signedIn]);
	useFocusEffect(load);

	if (picks.length === 0) return null;
	return (
		<>
			<Text style={styles.head}>{PICKS.one}</Text>
			<View style={styles.card}>
				{picks.map((p, i) => (
					<Pressable
						key={p.code}
						style={[styles.row, i === 0 && styles.rowFirst]}
						onPress={() =>
							router.push({
								pathname: "/picks/[code]",
								params: { code: p.code },
							})
						}
						accessibilityRole="button"
					>
						{p.covers[0] ? (
							<Image source={{ uri: p.covers[0] }} style={styles.cover} />
						) : (
							<View style={styles.cover} />
						)}
						<View style={styles.text}>
							<Text style={styles.title} numberOfLines={2}>
								{p.title}
							</Text>
							<Text style={styles.sub} numberOfLines={1}>
								{buyerPickLine(p)}
							</Text>
						</View>
						<Text style={styles.chevron}>›</Text>
					</Pressable>
				))}
			</View>
		</>
	);
}

const styles = StyleSheet.create({
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 22,
		marginBottom: 10,
	},
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	cover: {
		width: 56,
		height: 56,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	title: { ...textStyles.headline, color: colors.ink },
	sub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
});
