/**
 * A place's Tools on its Explore page: one line a group, each link its
 * site's icon and the word beside it (phase691, 696). Until phase1083 it was
 * also a grid of icons four across, the third tab of the page after a film
 * (phase686); that tab is gone.
 *
 * A site with no icon — the read failed, or the link is not https — wears its
 * label's initial on the green.
 */
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { logoFor } from "../../lib/community/explore";
import { useRowTouch } from "../../lib/gesture/row-touch";
import { openLink } from "../../lib/open-link";
import { colors, fonts } from "../../theme/tokens";
import { Text } from "../Text";

function Logo({ url, label }: { url: string; label: string }) {
	const logo = logoFor(url);
	const [failed, setFailed] = useState(false);
	if (!logo || failed) {
		return (
			<View style={[styles.logo, styles.initial]}>
				<Text style={styles.initialText}>
					{label.trim().charAt(0).toUpperCase()}
				</Text>
			</View>
		);
	}
	return (
		<View style={styles.logo}>
			<Image
				resizeMethod="resize"
				source={{ uri: logo }}
				style={styles.logoImage}
				onError={() => setFailed(true)}
			/>
		</View>
	);
}

export function ResourceGrid({
	groups,
	rows,
}: {
	groups: readonly {
		group: string;
		links: readonly { label: string; url: string }[];
	}[];
	/**
	 * One line a group, its name at the left and its links — a small icon and
	 * the word beside it (phase696: 「图标再小一点 make this section very
	 * concise」) — scrolling sideways to the screen's edge `bleed` away
	 * (phase691; owner: 「dont make tools too long, just one category one line,
	 * and you can swipe to see more」).
	 */
	rows: { bleed: number };
}) {
	const rowTouch = useRowTouch();
	return (
		<View style={styles.lines}>
			{groups.map((g) => (
				<View key={g.group} style={styles.line}>
					<Text style={styles.lineLabel} numberOfLines={1}>
						{g.group}
					</Text>
					<ScrollView
						horizontal
						{...rowTouch}
						showsHorizontalScrollIndicator={false}
						style={{ marginRight: -rows.bleed }}
						contentContainerStyle={{ paddingRight: rows.bleed }}
					>
						{g.links.map((l) => (
							<Pressable
								key={l.url}
								style={({ pressed }) => [
									styles.lineTile,
									pressed && styles.pressed,
								]}
								onPress={() => void openLink(l.url)}
								accessibilityRole="link"
							>
								<Logo url={l.url} label={l.label} />
								<Text style={styles.lineText} numberOfLines={1}>
									{l.label}
								</Text>
							</Pressable>
						))}
					</ScrollView>
				</View>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	lines: { gap: 10 },
	line: { flexDirection: "row", alignItems: "center" },
	lineLabel: {
		width: 78,
		fontFamily: fonts.ui,
		fontSize: 13,
		color: colors.ink2,
	},
	lineTile: {
		flexDirection: "row",
		alignItems: "center",
		gap: 5,
		marginRight: 14,
	},
	lineText: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "500",
		color: colors.ink,
	},
	pressed: { opacity: 0.6 },
	logo: {
		width: 22,
		height: 22,
		borderRadius: 6,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.bg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	logoImage: { width: 16, height: 16, borderRadius: 3 },
	initial: { backgroundColor: colors.accent, borderWidth: 0 },
	initialText: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "700",
		color: colors.bg,
	},
});
